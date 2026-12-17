import { ANALYTICS_CONFIG } from '../../config/analyticsConfig';
import type {
  CapturedTelemetrySummaryMeta,
  DifficultyPreset,
  SessionConfig,
  TrainingCategory,
} from '../../types';

export type TargetOutcome = 'hit' | 'expired' | 'escaped' | 'decoy_hit' | 'active_end';

export interface CapturedTargetRecord {
  id: string;
  spawnTimeMs: number;
  endTimeMs: number | null;
  spawnPos: [number, number, number];
  spawnNdc: [number, number];
  radiusWorld: number;
  radiusNdc: number;
  variant: 'standard' | 'decoy';
  outcome: TargetOutcome;
  /** Downsampled ~10Hz trajectory [tMs, ndcX, ndcY] for moving targets */
  pathNdc: [number, number, number][];
  lastPathSampleMs: number;
  /** Active clock ms when crosshair first entered this target's radius */
  firstAcquisitionMs: number | null;
}

export interface CapturedShotRecord {
  tMs: number;
  ndcX: number;
  ndcY: number;
  targetId: string | null;
  targetCenterNdc: [number, number] | null;
  hit: boolean;
  wrongSelection: boolean;
  decoyHit: boolean;
  /** Distance from target center divided by targetRadiusNdc (0 = bullseye, 1.0 = edge) */
  offsetNormByRadius: number | null;
  distToNearestTargetNdc: number | null;
  /** Previous target NDC at time of this flick, used to classify overshoot vs undershoot */
  prevAnchorNdc: [number, number] | null;
  /** Survival pressure ratio [0..1] when shot occurred */
  pressureRatio?: number;
}

export interface CapturedTrackingSample {
  tMs: number;
  aligned: boolean;
  errorNdc: number;
  errVec: [number, number];
  targetVelNdc: [number, number];
  targetNdc: [number, number];
}

export interface CapturedSurvivalEvent {
  tMs: number;
  kind: 'escape' | 'hit';
  remainingThreatRatio?: number;
}

export interface PauseIntervalRecord {
  startWallMs: number;
  endWallMs: number | null;
  reason: 'manual' | 'blur' | 'visibility';
}

export interface CapturedConfigSnapshot {
  mode: SessionConfig['mode'];
  category: TrainingCategory;
  difficulty: DifficultyPreset;
  durationSec: number;
  targetShape: SessionConfig['targetShape'];
  targetDiameterMm: number;
  effectiveDiameterMm: number;
  weapon: SessionConfig['weapon'];
  arenaTheme: SessionConfig['arenaTheme'];
  crosshair: SessionConfig['crosshair'];
  metricsVersion: string;
  appVersion: string;
  viewport: { width: number; height: number };
  refreshRateHz: number | null;
  pointerType: string;
}

export interface CapturedTelemetryPayload {
  configSnapshot: CapturedConfigSnapshot;
  meta: CapturedTelemetrySummaryMeta;
  /** Packed cursor tuples: [dtMsFromPrev, Math.round(ndcX*10000), Math.round(ndcY*10000)] */
  cursorPacked: number[];
  targets: CapturedTargetRecord[];
  shots: CapturedShotRecord[];
  trackingSamples: CapturedTrackingSample[];
  survivalEvents: CapturedSurvivalEvent[];
  pauseIntervals: PauseIntervalRecord[];
  activeDurationMs: number;
  interrupted: boolean;
}

/**
 * In-memory, zero-network, bounded-allocation telemetry recorder (~60-120 Hz).
 * Designed to preserve desktop/laptop FPS while delivering raw precision data
 * once at session end to the Pure Metrics Engine.
 */
export class TelemetryCaptureSession {
  private configSnapshot: CapturedConfigSnapshot;
  private cursorPacked: number[] = [];
  private lastCursorSampleMs = -999;
  private targets = new Map<string, CapturedTargetRecord>();
  private targetOrder: CapturedTargetRecord[] = [];
  private shots: CapturedShotRecord[] = [];
  private trackingSamples: CapturedTrackingSample[] = [];
  private lastTrackingSampleMs = -999;
  private survivalEvents: CapturedSurvivalEvent[] = [];
  private pauseIntervals: PauseIntervalRecord[] = [];
  private currentPause: PauseIntervalRecord | null = null;
  private interrupted = false;

  // Lightweight rAF refresh-rate estimator
  private rafSamples: number[] = [];
  private pointerType = 'mouse';

  constructor(snapshot: Omit<CapturedConfigSnapshot, 'metricsVersion' | 'appVersion' | 'refreshRateHz' | 'pointerType'>) {
    this.configSnapshot = {
      ...snapshot,
      metricsVersion: ANALYTICS_CONFIG.METRICS_VERSION,
      appVersion: ANALYTICS_CONFIG.APP_VERSION,
      refreshRateHz: null,
      pointerType: 'mouse',
    };
  }

  public setPointerType(pointerType: string): void {
    if (pointerType) {
      this.pointerType = pointerType;
      this.configSnapshot.pointerType = pointerType;
    }
  }

  public recordFrameDelta(dtSec: number): void {
    if (dtSec > 0.002 && dtSec < 0.05 && this.rafSamples.length < 180) {
      this.rafSamples.push(dtSec);
    }
  }

  public markPauseStart(wallMs: number, reason: PauseIntervalRecord['reason']): void {
    if (this.currentPause) return;
    if (reason === 'visibility') {
      this.interrupted = true;
    }
    this.currentPause = { startWallMs: wallMs, endWallMs: null, reason };
  }

  public markPauseEnd(wallMs: number): void {
    if (!this.currentPause) return;
    this.currentPause.endWallMs = wallMs;
    this.pauseIntervals.push(this.currentPause);
    this.currentPause = null;
  }

  public markInterrupted(): void {
    this.interrupted = true;
  }

  /** Called inside R3F useFrame only while active & unpaused. Zero DOM mutations. */
  public sampleCursor(activeTimeMs: number, ndcX: number, ndcY: number): void {
    if (activeTimeMs - this.lastCursorSampleMs < ANALYTICS_CONFIG.TELEMETRY_MIN_SAMPLE_MS) {
      return;
    }
    const dt =
      this.cursorPacked.length === 0
        ? Math.max(0, Math.round(activeTimeMs))
        : Math.max(1, Math.round(activeTimeMs - this.lastCursorSampleMs));
    this.lastCursorSampleMs = activeTimeMs;

    const qx = Math.max(-20000, Math.min(20000, Math.round(ndcX * 10000)));
    const qy = Math.max(-20000, Math.min(20000, Math.round(ndcY * 10000)));
    this.cursorPacked.push(dt, qx, qy);

    // Cap buffer at TELEMETRY_MAX_CURSOR_SAMPLES tuples (3 ints per sample)
    const maxInts = ANALYTICS_CONFIG.TELEMETRY_MAX_CURSOR_SAMPLES * 3;
    if (this.cursorPacked.length > maxInts) {
      // Decimate oldest half by 2x to retain full timeline within bounded memory
      const half = Math.floor(this.cursorPacked.length / 6) * 3;
      const compacted: number[] = [];
      for (let i = 0; i < half; i += 6) {
        const dt1 = this.cursorPacked[i];
        const dt2 = i + 3 < half ? this.cursorPacked[i + 3] : 0;
        const idx = i + 3 < half ? i + 3 : i;
        compacted.push(dt1 + dt2, this.cursorPacked[idx + 1], this.cursorPacked[idx + 2]);
      }
      this.cursorPacked = compacted.concat(this.cursorPacked.slice(half));
    }

    // Check acquisition on active targets (first time pointer enters radiusNdc)
    for (const tgt of this.targets.values()) {
      if (tgt.endTimeMs !== null || tgt.variant === 'decoy') continue;
      if (tgt.firstAcquisitionMs === null) {
        const curPos =
          tgt.pathNdc.length > 0
            ? tgt.pathNdc[tgt.pathNdc.length - 1]
            : [tgt.spawnTimeMs, tgt.spawnNdc[0], tgt.spawnNdc[1]];
        const dist = Math.hypot(ndcX - curPos[1], ndcY - curPos[2]);
        if (dist <= tgt.radiusNdc) {
          tgt.firstAcquisitionMs = activeTimeMs;
        }
      }
    }
  }

  public recordTargetSpawn(
    id: string,
    activeTimeMs: number,
    spawnPos: [number, number, number],
    spawnNdc: [number, number],
    radiusWorld: number,
    radiusNdc: number,
    variant: 'standard' | 'decoy'
  ): void {
    const rec: CapturedTargetRecord = {
      id,
      spawnTimeMs: activeTimeMs,
      endTimeMs: null,
      spawnPos: [...spawnPos],
      spawnNdc: [...spawnNdc],
      radiusWorld,
      radiusNdc,
      variant,
      outcome: 'active_end',
      pathNdc: [[Math.round(activeTimeMs), Number(spawnNdc[0].toFixed(4)), Number(spawnNdc[1].toFixed(4))]],
      lastPathSampleMs: activeTimeMs,
      firstAcquisitionMs: null,
    };
    this.targets.set(id, rec);
    this.targetOrder.push(rec);
  }

  public sampleTargetPosition(id: string, activeTimeMs: number, ndcX: number, ndcY: number): void {
    const rec = this.targets.get(id);
    if (!rec || rec.endTimeMs !== null) return;
    if (activeTimeMs - rec.lastPathSampleMs < ANALYTICS_CONFIG.TELEMETRY_PATH_SAMPLE_MS) return;
    rec.lastPathSampleMs = activeTimeMs;
    if (rec.pathNdc.length < 300) {
      rec.pathNdc.push([
        Math.round(activeTimeMs),
        Number(ndcX.toFixed(4)),
        Number(ndcY.toFixed(4)),
      ]);
    }
  }

  public recordTargetEnd(id: string, activeTimeMs: number, outcome: TargetOutcome): void {
    const rec = this.targets.get(id);
    if (!rec) return;
    rec.endTimeMs = activeTimeMs;
    rec.outcome = outcome;
  }

  public recordShot(shot: CapturedShotRecord): void {
    if (this.shots.length < 6000) {
      this.shots.push(shot);
    }
    if (shot.targetId) {
      const tgt = this.targets.get(shot.targetId);
      if (tgt && tgt.firstAcquisitionMs === null && shot.hit) {
        tgt.firstAcquisitionMs = shot.tMs;
      }
    }
  }

  public sampleTracking(sample: CapturedTrackingSample): void {
    if (sample.tMs - this.lastTrackingSampleMs < ANALYTICS_CONFIG.TELEMETRY_TRACKING_SAMPLE_MS) {
      return;
    }
    this.lastTrackingSampleMs = sample.tMs;
    if (this.trackingSamples.length < 6000) {
      this.trackingSamples.push(sample);
    }
  }

  public recordSurvivalEvent(ev: CapturedSurvivalEvent): void {
    if (this.survivalEvents.length < 1500) {
      this.survivalEvents.push(ev);
    }
  }

  public finalize(activeDurationMs: number, wallNowMs: number): CapturedTelemetryPayload {
    if (this.currentPause) {
      this.markPauseEnd(wallNowMs);
    }

    for (const tgt of this.targetOrder) {
      if (tgt.endTimeMs === null) {
        tgt.endTimeMs = activeDurationMs;
        tgt.outcome = 'active_end';
      }
    }

    let refreshRateHz: number | null = null;
    if (this.rafSamples.length >= 10) {
      const sorted = [...this.rafSamples].sort((a, b) => a - b);
      const medDt = sorted[Math.floor(sorted.length / 2)];
      if (medDt > 0) {
        refreshRateHz = Math.round(1 / medDt);
      }
    }
    this.configSnapshot.refreshRateHz = refreshRateHz;

    const totalPausedMs = this.pauseIntervals.reduce(
      (acc, p) => acc + Math.max(0, (p.endWallMs ?? p.startWallMs) - p.startWallMs),
      0
    );

    const cursorSampleCount = Math.floor(this.cursorPacked.length / 3);

    return {
      configSnapshot: { ...this.configSnapshot },
      meta: {
        telemetryVersion: ANALYTICS_CONFIG.METRICS_VERSION,
        metricsVersion: ANALYTICS_CONFIG.METRICS_VERSION,
        interrupted: this.interrupted,
        pauseCount: this.pauseIntervals.length,
        totalPausedMs: Math.round(totalPausedMs),
        cursorSampleCount,
        refreshRateHz,
        viewport: { ...this.configSnapshot.viewport },
        pointerType: this.pointerType,
      },
      cursorPacked: this.cursorPacked,
      targets: this.targetOrder,
      shots: this.shots,
      trackingSamples: this.trackingSamples,
      survivalEvents: this.survivalEvents,
      pauseIntervals: this.pauseIntervals,
      activeDurationMs,
      interrupted: this.interrupted,
    };
  }
}
