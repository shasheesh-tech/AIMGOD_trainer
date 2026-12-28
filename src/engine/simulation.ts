import {
  DifficultyPreset,
  ModeMetrics,
  ReplayShotEvent,
  ReplayTargetSpan,
  SessionConfig,
  SessionReplayData,
  SessionResult,
} from '../types';
import { ANALYTICS_CONFIG, getActiveScoringVersionForMode } from '../config/analyticsConfig';
import { getScenarioDefinition, getScenarioModifiers } from './scenarios/registry';
import type { ScenarioDefinition } from './scenarios/types';
import { evaluateRankedEligibility, resolveConfiguredDiameterMm } from './ranked';
import { SeededRng } from './scenarios/prng';
import { TelemetryRecorder } from './scenarios/telemetry';
import { TelemetryCaptureSession, type CapturedTelemetryPayload } from './telemetry/capture';
import { computeSessionMetrics } from './metrics/computeMetrics';
import { computeSessionRating, getSpeedBonusWindowMs } from './rating/thresholds';
import { EngineTarget, TargetPool } from './TargetPool';

export type { EngineTarget };

export interface DyingTarget {
  id: string;
  position: [number, number, number];
  hitTime: number;
  radiusScale: number;
  variant?: 'standard' | 'decoy';
}

export interface SimulationHudSnapshot {
  score: number;
  hits: number;
  misses: number;
  accuracy: number;
  avgReactionMs: number;
  /** Mode-specific live HUD label & value */
  modeStatLabel?: string;
  modeStatValue?: string;
  /** Sequential Switching next target number */
  nextSequence?: number;
  /** Active hit streak / multiplier for Streak Mode & Speed Switch */
  streak?: number;
  multiplier?: number;
}

export interface SimulationCallbacks {
  onTargetsChanged: (targets: EngineTarget[]) => void;
  onTargetKilled: (dying: DyingTarget) => void;
  onFeedback: (type: 'hit' | 'miss' | 'wrong', timeMs: number) => void;
}

const ARENA_X_MAX = 3.9;
const ARENA_Y_MIN = -2.15;
const ARENA_Y_MAX = 1.85;
const DANGER_ZONE_RADIUS = 0.55;
const GRAVITY_ARC = 4.4;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Reusable, data-driven, pause-safe 3D simulation engine supporting all 37
 * AimGODLabX scenarios across 5 training categories with seeded determinism,
 * pooled targets, Go/No-Go decoys, and structured AI-Coach telemetry hooks.
 */
export class AimSimulation {
  private config: SessionConfig;
  private scenario: ScenarioDefinition;
  private preset: DifficultyPreset;
  private modifiers: ReturnType<typeof getScenarioModifiers>;
  private effectiveRadius: number;
  private callbacks: SimulationCallbacks;
  private rng: SeededRng;
  private pool: TargetPool;
  private telemetry: TelemetryRecorder;
  private capture: TelemetryCaptureSession;
  private ndcProjector?: (pos: [number, number, number]) => [number, number];
  private viewportSize = { width: 1440, height: 900 };

  public targets: EngineTarget[] = [];
  public positions = new Map<string, [number, number, number]>();
  public hpRatios = new Map<string, number>();

  /** Pause-safe active simulation clock (ms). Advances strictly in tick(). */
  public activeTimeMs = 0;

  public score = 0;
  public hits = 0;
  public misses = 0;
  public reactionTimes: number[] = [];
  public hitIntervals: number[] = [];
  public wrongSelections = 0;
  public decoyHits = 0;
  public targetsEscaped = 0;
  public missedOpportunities = 0;
  public trackingAlignedSec = 0;
  public trackingTotalSec = 0;
  public activeTargetPresentSec = 0;
  public trackingDamageDealt = 0;
  public trackingDamagePotential = 0;
  public peakDifficulty = 1;
  public currentStreak = 0;
  public peakStreak = 0;
  public maxComboMultiplier = 1;

  private targetIdCounter = 0;
  private lastHitTimeMs: number | null = null;
  private lastKillPos: [number, number, number] | null = null;
  private prevTargetNdc: [number, number] | null = null;
  private activeAnchorNdc: [number, number] | null = null;

  // Mode-specific internal cursors
  private spidershotAtCenter = true;
  private wideFlickSide: -1 | 1 = -1;
  private gridCells: [number, number, number][] = [];
  private lastKilledCellIndex: number | null = null;
  private lastGridStepDist: number | null = null;
  private switchGridCells: [number, number, number][] = [];
  private lastKilledSwitchCell: number | null = null;
  private nextSequenceNum = 1;
  private reactionWaitTimer = 0;
  private adaptiveReflexWindowMs = 950;
  private survivalSpawnTimer = 0;
  private elapsedSec = 0;
  private trackingScoreAccum = 0;

  constructor(
    config: SessionConfig,
    baseRadius: number,
    callbacks: SimulationCallbacks
  ) {
    this.config = config;
    this.scenario = getScenarioDefinition(config.mode);
    this.preset = config.difficulty ?? 'standard';
    this.modifiers = getScenarioModifiers(this.scenario, this.preset);
    this.effectiveRadius =
      baseRadius * this.scenario.radiusScale * this.modifiers.sizeMult;
    this.callbacks = callbacks;
    this.rng = new SeededRng(config.seed);
    this.pool = new TargetPool(28);
    this.telemetry = new TelemetryRecorder();
    this.capture = this.createCaptureSession();
  }

  private createCaptureSession(): TelemetryCaptureSession {
    const rawMm = resolveConfiguredDiameterMm(this.config);
    const effectiveDiameterMm = Math.round(
      rawMm * this.scenario.radiusScale * this.modifiers.sizeMult
    );
    const viewport =
      typeof window !== 'undefined'
        ? { width: window.innerWidth, height: window.innerHeight }
        : this.viewportSize;
    this.viewportSize = viewport;

    return new TelemetryCaptureSession({
      mode: this.config.mode,
      category: this.scenario.category,
      difficulty: this.preset,
      durationSec: this.config.duration,
      targetShape: this.config.targetShape,
      targetDiameterMm: rawMm,
      effectiveDiameterMm,
      weapon: this.config.weapon,
      arenaTheme: this.config.arenaTheme,
      crosshair: this.config.crosshair,
      viewport,
    });
  }

  private fallbackProjectNdc(pos: [number, number, number]): [number, number] {
    if (this.ndcProjector) return this.ndcProjector(pos);
    const camZ = 7.5;
    const dist = Math.max(0.5, camZ - pos[2]);
    const tanHalfFov = Math.tan((50 * Math.PI) / 360);
    const aspect =
      this.viewportSize.height > 0
        ? this.viewportSize.width / this.viewportSize.height
        : 16 / 9;
    const ndcY = pos[1] / (dist * tanHalfFov);
    const ndcX = pos[0] / (dist * tanHalfFov * aspect);
    return [Number(ndcX.toFixed(4)), Number(ndcY.toFixed(4))];
  }

  private estimateRadiusNdc(zWorld: number, radiusScale = 1): number {
    const camZ = 7.5;
    const dist = Math.max(0.5, camZ - zWorld);
    const tanHalfFov = Math.tan((50 * Math.PI) / 360);
    return Number(((this.effectiveRadius * radiusScale) / (dist * tanHalfFov)).toFixed(4));
  }

  public setNdcProjector(fn?: (pos: [number, number, number]) => [number, number]): void {
    this.ndcProjector = fn;
  }

  public setPointerType(pointerType: string): void {
    this.capture.setPointerType(pointerType);
  }

  public markPauseStart(wallMs: number, reason: 'manual' | 'blur' | 'visibility'): void {
    this.capture.markPauseStart(wallMs, reason);
  }

  public markPauseEnd(wallMs: number): void {
    this.capture.markPauseEnd(wallMs);
  }

  public markInterrupted(): void {
    this.capture.markInterrupted();
  }

  public sampleCursorFrame(ndcX: number, ndcY: number, dtSec: number): void {
    this.capture.recordFrameDelta(dtSec);
    this.capture.sampleCursor(this.activeTimeMs, ndcX, ndcY);
  }

  public getEffectiveRadius(): number {
    return this.effectiveRadius;
  }

  public getScenario(): ScenarioDefinition {
    return this.scenario;
  }

  public getSeedUsed(): number {
    return this.rng.initialSeed;
  }

  private nextId(prefix = 'tgt'): string {
    this.targetIdCounter++;
    return `${prefix}_${this.targetIdCounter}`;
  }

  private randRange(min: number, max: number): number {
    return this.rng.range(min, max);
  }

  public setViewportSize(width: number, height: number): void {
    if (width > 0 && height > 0) {
      this.viewportSize = { width, height };
    }
  }

  private effectiveSpeedMult(): number {
    return this.modifiers.speedMult * (this.config.customSpeedMult ?? 1);
  }

  private targetCount(): number {
    if (this.config.customTargetCount !== undefined) {
      return Math.max(1, Math.round(this.config.customTargetCount));
    }
    return Math.max(1, this.scenario.baseCount + this.modifiers.countDelta);
  }

  public init(_nowMs?: number): void {
    this.rng = new SeededRng(this.config.seed);
    this.pool.releaseAll();
    this.telemetry.reset(this.rng.initialSeed);
    this.capture = this.createCaptureSession();

    this.targets = [];
    this.positions.clear();
    this.hpRatios.clear();
    this.activeTimeMs = 0;
    this.score = 0;
    this.hits = 0;
    this.misses = 0;
    this.reactionTimes = [];
    this.hitIntervals = [];
    this.wrongSelections = 0;
    this.decoyHits = 0;
    this.targetsEscaped = 0;
    this.missedOpportunities = 0;
    this.trackingAlignedSec = 0;
    this.trackingTotalSec = 0;
    this.activeTargetPresentSec = 0;
    this.trackingDamageDealt = 0;
    this.trackingDamagePotential = 0;
    this.peakDifficulty = 1;
    this.currentStreak = 0;
    this.peakStreak = 0;
    this.maxComboMultiplier = 1;
    this.targetIdCounter = 0;
    this.lastHitTimeMs = null;
    this.lastKillPos = null;
    this.prevTargetNdc = null;
    this.activeAnchorNdc = null;
    this.spidershotAtCenter = true;
    this.wideFlickSide = -1;
    this.lastKilledCellIndex = null;
    this.lastGridStepDist = null;
    this.lastKilledSwitchCell = null;
    this.nextSequenceNum = 1;
    this.reactionWaitTimer = 0;
    this.adaptiveReflexWindowMs = this.resolveInitialTtlMs() ?? 950;
    this.survivalSpawnTimer = 0;
    this.elapsedSec = 0;
    this.trackingScoreAccum = 0;

    const mode = this.config.mode;
    const count = this.targetCount();

    if (this.scenario.spawnPattern === 'grid_cells') {
      this.initGridCells(3, 3, 1.38, 0.98);
      for (let i = 0; i < count; i++) this.spawnGridTarget();
    } else if (this.scenario.spawnPattern === 'switch_grid_4x4') {
      this.initSwitchGridCells(4, 4, 1.48, 0.84);
      for (let i = 0; i < count; i++) this.spawnSwitchGridTarget(i === 0);
    } else if (this.scenario.isSequentialWave) {
      this.spawnSequentialWave();
    } else if (this.scenario.isPriorityWave) {
      this.spawnPriorityWave();
    } else if (this.scenario.isTracking && this.scenario.baseCount === 1) {
      this.spawnTrackingTarget();
    } else if (this.scenario.respawn.type === 'random_delay') {
      // Reaction / Decision / Peripheral / Flash / Bot Peek begin clear with initial delay
      if (mode === 'reactionshot') {
        this.reactionWaitTimer = this.randRange(0.65, 1.55);
      } else if (mode === 'reflexshot') {
        this.reactionWaitTimer = 0.25;
      } else if (mode === 'popup_reaction') {
        this.reactionWaitTimer = 0.2;
      } else {
        const minS = (this.scenario.respawn.minDelayMs ?? 300) / 1000;
        const maxS = (this.scenario.respawn.maxDelayMs ?? 850) / 1000;
        this.reactionWaitTimer = this.randRange(minS, maxS);
      }
    } else if (
      this.scenario.behavior === 'approach_center' ||
      this.scenario.behavior === 'fall' ||
      this.scenario.behavior === 'incoming'
    ) {
      this.spawnSurvivalTarget();
      this.survivalSpawnTimer = 0.75;
    } else if (this.scenario.spawnPattern === 'spidershot_alternate') {
      this.spawnSpidershotTarget();
    } else if (this.scenario.spawnPattern === 'wide_opposite_edges') {
      this.spawnWideFlickTarget();
    } else {
      for (let i = 0; i < count; i++) {
        this.spawnScenarioTarget();
      }
    }

    this.syncPositions();
    this.callbacks.onTargetsChanged([...this.targets]);
  }

  /** Called right when pre-match countdown transitions to live play. */
  public resetInitialSpawnTimers(): void {
    this.activeTimeMs = 0;
    for (const t of this.targets) {
      t.spawnTime = 0;
      if (t.ttlMs !== undefined) {
        t.expiresAt = t.ttlMs;
      }
    }
  }

  private resolveInitialTtlMs(): number | undefined {
    if (this.scenario.lifetimeMs === undefined) return undefined;
    return Math.max(320, Math.round(this.scenario.lifetimeMs * this.modifiers.ttlMult));
  }

  private initGridCells(cols: number, rows: number, stepX: number, stepY: number): void {
    this.gridCells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * stepX;
        const y = ((rows - 1) / 2 - r) * stepY - 0.15;
        this.gridCells.push([Number(x.toFixed(3)), Number(y.toFixed(3)), 0]);
      }
    }
  }

  private initSwitchGridCells(cols: number, rows: number, stepX: number, stepY: number): void {
    this.switchGridCells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * stepX;
        const y = ((rows - 1) / 2 - r) * stepY - 0.1;
        this.switchGridCells.push([Number(x.toFixed(3)), Number(y.toFixed(3)), 0]);
      }
    }
  }

  /**
   * Checks whether a candidate 3D wall position overlaps the lower-right first-person
   * weapon + TacticalArmsRig viewmodel silhouette across viewport aspect ratios.
   */
  public isBlockedByWeaponSilhouette(pos: [number, number, number]): boolean {
    const [ndcX, ndcY] = this.fallbackProjectNdc(pos);
    const radNdc = this.estimateRadiusNdc(pos[2]);
    // Lower-right weapon & forearm zone (conservative envelope covering USP-S, PP-19, AWP & DMR)
    const inWeaponZone = ndcX + radNdc > -0.06 && ndcY - radNdc < 0.02;
    // Also protect top & bottom HUD rails on small/short viewports
    const inHudBar = ndcY + radNdc > 0.78 || ndcY - radNdc < -0.82;
    return inWeaponZone || inHudBar;
  }

  private minGap(): number {
    const mult = this.scenario.spawnBounds.minGapMult ?? 4.5;
    return Math.max(0.55, this.effectiveRadius * mult);
  }

  private randomFreePosition(
    avoid: [number, number, number][],
    xBound: number,
    yMin: number,
    yMax: number,
    z = 0,
    customGap?: number,
    avoidSilhouette = false
  ): [number, number, number] {
    const gap = customGap ?? this.minGap();
    for (let i = 0; i < 80; i++) {
      const x = Number(this.randRange(-xBound, xBound).toFixed(3));
      const y = Number(this.randRange(yMin, yMax).toFixed(3));
      const candidate: [number, number, number] = [x, y, z];
      if (avoidSilhouette && this.isBlockedByWeaponSilhouette(candidate)) continue;
      const collides = avoid.some(([ax, ay]) => Math.hypot(ax - x, ay - y) < gap);
      if (!collides) return candidate;
    }
    if (avoidSilhouette) {
      // Deterministic safe left/upper fallback outside the lower-right weapon silhouette
      for (let i = 0; i < 60; i++) {
        const x = Number(this.randRange(-xBound, Math.min(-0.4, xBound)).toFixed(3));
        const y = Number(this.randRange(Math.max(0.05, yMin), yMax).toFixed(3));
        const candidate: [number, number, number] = [x, y, z];
        if (!this.isBlockedByWeaponSilhouette(candidate)) return candidate;
      }
      return [-Math.min(1.6, xBound * 0.5), Math.min(0.65, yMax * 0.5), z];
    }
    return [
      Number(this.randRange(-xBound, xBound).toFixed(3)),
      Number(this.randRange(yMin, yMax).toFixed(3)),
      z,
    ];
  }

  private createTarget(
    pos: [number, number, number],
    overrides: Partial<EngineTarget> = {}
  ): EngineTarget {
    const t = this.pool.acquire(this.nextId(), pos, this.activeTimeMs, {
      phaseSeed: this.rng.next() * Math.PI * 2,
      ...overrides,
    });
    const ndc = this.fallbackProjectNdc(t.position);
    const radNdc = this.estimateRadiusNdc(t.position[2], t.radiusScale);
    this.telemetry.recordSpawn(
      this.activeTimeMs,
      t.id,
      t.position,
      t.variant ?? 'standard'
    );
    this.capture.recordTargetSpawn(
      t.id,
      this.activeTimeMs,
      t.position,
      ndc,
      this.effectiveRadius * t.radiusScale,
      radNdc,
      t.variant ?? 'standard'
    );
    return t;
  }

  private pickWeightedCell(candidates: { idx: number; weight: number }[]): number {
    const total = candidates.reduce((acc, c) => acc + c.weight, 0);
    if (total <= 0) return candidates[0].idx;
    let roll = this.rng.next() * total;
    for (const c of candidates) {
      roll -= c.weight;
      if (roll <= 0) return c.idx;
    }
    return candidates[candidates.length - 1].idx;
  }

  private spawnGridTarget(): void {
    const used = new Set(this.targets.map((t) => t.cellIndex));
    const strictlyFree = this.gridCells
      .map((_, idx) => idx)
      .filter((idx) => !used.has(idx) && idx !== this.lastKilledCellIndex);
    const free =
      strictlyFree.length > 0
        ? strictlyFree
        : this.gridCells.map((_, idx) => idx).filter((idx) => !used.has(idx));
    if (free.length === 0) return;

    const isGridshot = this.config.mode === 'gridshot';
    const GRID_COLS = 3;
    const prevCell = this.lastKilledCellIndex;
    const prevR = prevCell !== null ? Math.floor(prevCell / GRID_COLS) : -1;
    const prevC = prevCell !== null ? prevCell % GRID_COLS : -1;

    const weighted = free.map((idx) => {
      const r = Math.floor(idx / GRID_COLS);
      const c = idx % GRID_COLS;
      const isCenterCell = r === 1 && c === 1;
      const isCorner = (r === 0 || r === 2) && (c === 0 || c === 2);

      // Keep all 9 centered 3x3 cells playable; slight center warmth & zero immediate repeats
      let w = isGridshot
        ? isCenterCell
          ? 1.35
          : isCorner
            ? 0.88
            : 1.05
        : isCenterCell
          ? 1.15
          : 1.0;

      // Vary successive transition distances cleanly across the 3x3 grid
      if (prevCell !== null) {
        const dist = Math.hypot(r - prevR, c - prevC);
        if (this.lastGridStepDist !== null && this.lastGridStepDist <= 1.45) {
          w *= dist >= 2.0 ? 2.2 : 0.4;
        } else if (this.lastGridStepDist !== null && this.lastGridStepDist >= 2.0) {
          w *= dist <= 1.5 ? 1.8 : 0.55;
        }
      }

      return { idx, weight: w };
    });

    const cellIndex = this.pickWeightedCell(weighted);
    this.targets.push(this.createTarget(this.gridCells[cellIndex], { cellIndex }));
  }

  private spawnSwitchGridTarget(isInitialAnchor = false): void {
    const used = new Set(this.targets.map((t) => t.cellIndex));
    const isMoving = this.scenario.behavior === 'bounce_2d';
    const gap = Math.max(0.5, this.effectiveRadius * 3.1);

    const free = this.switchGridCells
      .map((pos, idx) => ({ pos, idx }))
      .filter(({ pos, idx }) => {
        if (used.has(idx) || idx === this.lastKilledSwitchCell) return false;
        if (isMoving) {
          return !this.targets.some(
            (t) => Math.hypot(t.position[0] - pos[0], t.position[1] - pos[1]) < gap
          );
        }
        return true;
      });

    const fallbackFree =
      free.length > 0
        ? free
        : this.switchGridCells
            .map((pos, idx) => ({ pos, idx }))
            .filter(({ idx }) => !used.has(idx));
    if (fallbackFree.length === 0) return;

    const refPos =
      this.lastKillPos ?? (this.targets.length > 0 ? this.targets[this.targets.length - 1].position : null);

    let cellIndex: number;
    if (!refPos || isInitialAnchor) {
      // Anchor near central cells initially
      const weighted = fallbackFree.map(({ idx }) => {
        const r = Math.floor(idx / 4);
        const c = idx % 4;
        const inner = r >= 1 && r <= 2 && c >= 1 && c <= 2;
        return { idx, weight: inner ? 2.2 : 0.85 };
      });
      cellIndex = this.pickWeightedCell(weighted);
    } else {
      const withDist = fallbackFree.map(({ pos, idx }) => ({
        idx,
        dist: Math.hypot(pos[0] - refPos[0], pos[1] - refPos[1]),
      }));
      const nearby = withDist.filter((d) => d.dist <= 2.75);
      const far = withDist.filter((d) => d.dist > 2.75);

      const pickNearby = nearby.length > 0 && (far.length === 0 || this.rng.chance(0.72));
      const pool = pickNearby ? nearby : far.length > 0 ? far : withDist;
      const weighted = pool.map((p) => ({
        idx: p.idx,
        weight: pickNearby ? 1 / (p.dist + 0.55) : 0.6 + p.dist * 0.25,
      }));
      cellIndex = this.pickWeightedCell(weighted);
    }

    let velocity: [number, number, number] = [0, 0, 0];
    let speed = 0;
    let motionPattern: EngineTarget['motionPattern'];
    if (isMoving) {
      speed =
        this.randRange(this.scenario.speedRange[0], this.scenario.speedRange[1]) *
        this.effectiveSpeedMult();
      const ang = this.rng.next() * Math.PI * 2;
      velocity = [Math.cos(ang) * speed, Math.sin(ang) * speed * 0.72, 0];
      motionPattern = 'drift';
    }

    this.targets.push(
      this.createTarget(this.switchGridCells[cellIndex], {
        cellIndex,
        velocity,
        baseSpeed: speed,
        motionPattern,
      })
    );
  }

  private spawnSpidershotTarget(): void {
    let pos: [number, number, number] | undefined;
    if (this.spidershotAtCenter) {
      pos = [0, -0.1, 0];
    } else {
      for (let i = 0; i < 40; i++) {
        const x = this.randRange(-4.5, 4.5);
        const y = this.randRange(-2.15, 1.85);
        if (Math.hypot(x, y + 0.1) >= 2.2) {
          pos = [Number(x.toFixed(3)), Number(y.toFixed(3)), 0];
          break;
        }
      }
      pos ??= [3.4, 1.4, 0];
    }
    this.spidershotAtCenter = !this.spidershotAtCenter;
    this.targets.push(this.createTarget(pos));
  }

  private spawnWideFlickTarget(): void {
    const side = this.wideFlickSide;
    this.wideFlickSide = side === -1 ? 1 : -1;
    const x = side * this.randRange(3.4, this.scenario.spawnBounds.xBound);
    const y = this.randRange(
      this.scenario.spawnBounds.yMin,
      this.scenario.spawnBounds.yMax
    );
    const speed =
      this.randRange(this.scenario.speedRange[0], this.scenario.speedRange[1]) *
      this.modifiers.speedMult;
    const vx = speed > 0 ? -side * speed * 0.45 : 0;
    const vy = speed > 0 ? (this.rng.chance(0.5) ? 1 : -1) * speed : 0;

    this.targets.push(
      this.createTarget([Number(x.toFixed(3)), Number(y.toFixed(3)), 0], {
        velocity: [vx, vy, 0],
        motionPattern: speed > 0 ? 'drift' : undefined,
        baseSpeed: speed,
      })
    );
  }

  private spawnPeripheralTarget(ttlMs?: number): void {
    const edgeBand = this.rng.int(0, 3);
    const b = this.scenario.spawnBounds;
    let x = 0;
    let y = 0;
    if (edgeBand === 0) {
      x = this.randRange(-b.xBound, -3.25);
      y = this.randRange(b.yMin, b.yMax);
    } else if (edgeBand === 1) {
      x = this.randRange(3.25, b.xBound);
      y = this.randRange(b.yMin, b.yMax);
    } else if (edgeBand === 2) {
      x = this.randRange(-b.xBound, b.xBound);
      y = this.randRange(1.42, b.yMax);
    } else {
      x = this.randRange(-b.xBound, b.xBound);
      y = this.randRange(b.yMin, -1.55);
    }
    this.targets.push(
      this.createTarget([Number(x.toFixed(3)), Number(y.toFixed(3)), b.z], {
        expiresAt: ttlMs !== undefined ? this.activeTimeMs + ttlMs : undefined,
        ttlMs,
      })
    );
  }

  private spawnBotPeekTarget(): void {
    // Two cover pillars stand at x = ±2.55; bot emerges horizontally out toward x = ±1.45
    const side: -1 | 1 = this.rng.chance(0.5) ? -1 : 1;
    const homeX = side * 2.55;
    const exposeX = side * this.randRange(1.3, 1.75);
    const y = this.randRange(
      this.scenario.spawnBounds.yMin,
      this.scenario.spawnBounds.yMax
    );
    const peekSpeed =
      this.randRange(this.scenario.speedRange[0], this.scenario.speedRange[1]) *
      this.modifiers.speedMult;
    const holdSec = clamp(0.88 / Math.max(0.75, this.modifiers.speedMult), 0.45, 1.25);

    this.targets.push(
      this.createTarget([homeX, Number(y.toFixed(3)), 0], {
        motionPattern: 'peek',
        peekHomeX: homeX,
        peekExposeX: exposeX,
        peekPhase: 'emerge',
        peekTimer: holdSec,
        baseSpeed: peekSpeed,
      })
    );
  }

  private spawnScenarioTarget(extraAvoid: [number, number, number][] = []): void {
    const b = this.scenario.spawnBounds;
    const avoid = [...this.targets.map((t) => t.position), ...extraAvoid];
    const isSnapTiles = this.config.mode === 'snap_tiles';
    const pos = this.randomFreePosition(
      avoid,
      b.xBound,
      b.yMin,
      b.yMax,
      b.z,
      undefined,
      isSnapTiles
    );

    let ttlMs = this.resolveInitialTtlMs();
    if (ttlMs !== undefined && this.scenario.ttlDecay?.decayPerSecMs) {
      ttlMs = Math.max(
        this.scenario.ttlDecay.minTtlMs,
        Math.round(ttlMs - this.elapsedSec * this.scenario.ttlDecay.decayPerSecMs)
      );
    }

    const hpBase =
      this.scenario.hp !== undefined
        ? Math.round(this.scenario.hp * this.modifiers.hpMult)
        : undefined;

    const isMoving =
      this.scenario.behavior === 'bounce_2d' ||
      this.scenario.behavior === 'linear_strafe';
    let velocity: [number, number, number] = [0, 0, 0];
    let speed = 0;
    let motionPattern: EngineTarget['motionPattern'];

    if (isMoving) {
      speed =
        this.randRange(this.scenario.speedRange[0], this.scenario.speedRange[1]) *
        this.effectiveSpeedMult();
      const ang = this.rng.next() * Math.PI * 2;
      velocity = [Math.cos(ang) * speed, Math.sin(ang) * speed * 0.72, 0];
      motionPattern = 'drift';
    }

    const t = this.createTarget(pos, {
      velocity,
      baseSpeed: speed,
      motionPattern,
      hp: hpBase,
      maxHp: hpBase,
      expiresAt: ttlMs !== undefined ? this.activeTimeMs + ttlMs : undefined,
      ttlMs,
    });
    this.targets.push(t);
  }

  private spawnTrackingTarget(): void {
    const mode = this.config.mode;
    const rawSpeed = this.randRange(
      this.scenario.speedRange[0],
      this.scenario.speedRange[1]
    );
    const speed = rawSpeed * this.effectiveSpeedMult();
    const dir = this.rng.chance(0.5) ? -1 : 1;
    const b = this.scenario.spawnBounds;
    const yStart =
      this.scenario.behavior === 'linear_strafe'
        ? this.randRange(b.yMin, b.yMax)
        : this.scenario.behavior === 'air_arc'
          ? -1.2
          : 0;

    let pattern: EngineTarget['motionPattern'] = 'strafe';
    if (this.scenario.behavior === 'lissajous') pattern = 'lissajous';
    else if (this.scenario.behavior === 'reactive_juke') pattern = 'juke';
    else if (this.scenario.behavior === 'orbit_ellipse') pattern = 'orbit';
    else if (this.scenario.behavior === 'air_arc') pattern = 'air_arc';

    const hp =
      this.scenario.hp !== undefined
        ? Math.round(this.scenario.hp * this.modifiers.hpMult)
        : undefined;

    const phaseSeed = this.rng.next() * Math.PI * 2;
    const effSpeedMult = this.effectiveSpeedMult();
    const initVy = pattern === 'air_arc' ? this.randRange(2.85, 3.75) * effSpeedMult : 0;

    // Preserved legacy strafeshot uses wider initial offset vs center_track;
    // analytic curves (lissajous / orbit) spawn directly on their phase point to prevent frame-1 jumps.
    let spawnX =
      mode === 'strafeshot' || mode === 'motionshot' || mode === 'reactive_tracking'
        ? this.randRange(-1.2, 1.2)
        : this.randRange(-0.9, 0.9);
    let spawnY = yStart;

    if (pattern === 'lissajous') {
      const paceScalar = mode === 'smooth_precision_track' ? 0.56 : mode === 'motionshot' ? 0.72 : 1.0;
      const s = this.elapsedSec * 1.12 * paceScalar * effSpeedMult + phaseSeed;
      const speedMod = 0.88 + 0.24 * Math.sin(this.elapsedSec * 0.65 + phaseSeed);
      const xAmp = mode === 'smooth_precision_track' ? 3.1 : 3.45;
      const yAmp = mode === 'smooth_precision_track' ? 1.35 : 1.65;
      spawnX = clamp(Math.sin(s * 1.05) * xAmp * speedMod, -ARENA_X_MAX, ARENA_X_MAX);
      spawnY = clamp(Math.sin(s * 1.65 + 0.8) * yAmp, ARENA_Y_MIN, ARENA_Y_MAX);
    } else if (pattern === 'orbit') {
      const angRate = (0.82 + 0.14 * Math.sin(this.elapsedSec * 0.45)) * effSpeedMult;
      const theta = this.elapsedSec * angRate + phaseSeed;
      const rx = 2.95 + 0.3 * Math.cos(this.elapsedSec * 0.4);
      const ry = 1.42 + 0.16 * Math.sin(this.elapsedSec * 0.5);
      spawnX = clamp(Math.cos(theta) * rx, -ARENA_X_MAX, ARENA_X_MAX);
      spawnY = clamp(Math.sin(theta) * ry - 0.1, ARENA_Y_MIN, ARENA_Y_MAX);
    }

    this.targets.push(
      this.createTarget([spawnX, spawnY, 0], {
        phaseSeed,
        velocity: [dir * speed, initVy, 0],
        targetVel: [dir * speed, initVy, 0],
        baseSpeed: speed,
        motionPattern: pattern,
        jukeTimer: this.randRange(0.6, 1.1),
        hp,
        maxHp: hp,
      })
    );
  }

  private spawnSequentialWave(): void {
    this.nextSequenceNum = 1;
    const total = this.targetCount();
    const b = this.scenario.spawnBounds;
    for (let seq = 1; seq <= total; seq++) {
      const avoid = this.targets.map((t) => t.position);
      const pos = this.randomFreePosition(
        avoid,
        b.xBound,
        b.yMin,
        b.yMax,
        b.z,
        this.minGap()
      );
      this.targets.push(
        this.createTarget(pos, {
          sequenceNumber: seq,
          isDimmed: seq !== 1,
          isPriority: seq === 1,
        })
      );
    }
  }

  private spawnPriorityWave(): void {
    const total = this.targetCount();
    const b = this.scenario.spawnBounds;
    for (let i = 0; i < total; i++) {
      const avoid = this.targets.map((t) => t.position);
      const pos = this.randomFreePosition(
        avoid,
        b.xBound,
        b.yMin,
        b.yMax,
        b.z,
        this.minGap()
      );
      const isPriority = i === 0;
      this.targets.push(
        this.createTarget(pos, {
          isPriority,
          isDimmed: !isPriority,
        })
      );
    }
  }

  private spawnDecisionWave(ttlMs?: number): void {
    const avoid = this.lastKillPos ? [this.lastKillPos] : [];
    const b = this.scenario.spawnBounds;
    const count = this.targetCount();
    const decoyChance = this.scenario.decoyChance ?? 0.42;

    // Guarantee at least one valid cyan 'standard' target if spawning pairs
    const validIndex = this.rng.int(0, count - 1);
    for (let i = 0; i < count; i++) {
      const curAvoid = [...avoid, ...this.targets.map((t) => t.position)];
      const pos = this.randomFreePosition(curAvoid, b.xBound, b.yMin, b.yMax, b.z, 1.35);
      const variant: 'standard' | 'decoy' =
        i !== validIndex && this.rng.chance(decoyChance) ? 'decoy' : 'standard';
      this.targets.push(
        this.createTarget(pos, {
          variant,
          expiresAt: ttlMs !== undefined ? this.activeTimeMs + ttlMs : undefined,
          ttlMs,
        })
      );
    }
  }

  private spawnReactionSingle(ttlMs?: number, isPopup = false): void {
    const avoid = this.lastKillPos ? [this.lastKillPos] : [];
    const b = this.scenario.spawnBounds;
    const pos = this.randomFreePosition(avoid, b.xBound, b.yMin, b.yMax, b.z, 1.5);
    this.targets.push(
      this.createTarget(pos, {
        expiresAt: ttlMs !== undefined ? this.activeTimeMs + ttlMs : undefined,
        ttlMs,
        popupOffsetY: isPopup ? -0.35 : undefined,
      })
    );
  }

  private spawnSurvivalTarget(): void {
    const behavior = this.scenario.behavior;
    const speedMult = this.modifiers.speedMult;
    const diff = (1 + Math.min(1.6, this.elapsedSec / 22)) * speedMult;
    this.peakDifficulty = Math.max(this.peakDifficulty, Number(diff.toFixed(2)));

    if (behavior === 'approach_center') {
      const side = this.rng.int(0, 3);
      let x = 0;
      let y = 0;
      if (side === 0) {
        x = this.randRange(-4.2, 4.2);
        y = 2.05;
      } else if (side === 1) {
        x = this.randRange(-4.2, 4.2);
        y = -2.3;
      } else if (side === 2) {
        x = -4.4;
        y = this.randRange(-2.1, 1.9);
      } else {
        x = 4.4;
        y = this.randRange(-2.1, 1.9);
      }
      const dx = 0 - x;
      const dy = -0.1 - y;
      const dist = Math.max(0.01, Math.hypot(dx, dy));
      const speed = this.randRange(0.9, 1.35) * diff;
      this.targets.push(
        this.createTarget([x, y, 0], {
          velocity: [(dx / dist) * speed, (dy / dist) * speed, 0],
          motionPattern: 'approach_center',
          baseSpeed: speed,
        })
      );
    } else if (behavior === 'fall') {
      const avoid = this.targets.map((t) => t.position);
      const pos = this.randomFreePosition(avoid, 3.7, 1.9, 2.25);
      const fallSpeed = this.randRange(1.05, 1.75) * diff;
      const driftX = this.randRange(-0.45, 0.45) * speedMult;
      this.targets.push(
        this.createTarget(pos, {
          velocity: [driftX, -fallSpeed, 0],
          motionPattern: 'fall',
          baseSpeed: fallSpeed,
        })
      );
    } else if (behavior === 'incoming') {
      const zStart = this.randRange(-12.5, -10.0);
      const xStart = this.randRange(-5.5, 5.5);
      const yStart = this.randRange(-3.0, 2.5);
      const xEnd = this.randRange(-1.8, 1.8);
      const yEnd = this.randRange(-1.1, 0.9);
      const zEnd = 3.2;
      const dx = xEnd - xStart;
      const dy = yEnd - yStart;
      const dz = zEnd - zStart;
      const len = Math.max(0.01, Math.hypot(dx, dy, dz));
      const speed = this.randRange(3.1, 4.4) * diff;
      this.targets.push(
        this.createTarget([xStart, yStart, zStart], {
          velocity: [(dx / len) * speed, (dy / len) * speed, (dz / len) * speed],
          motionPattern: 'incoming',
          baseSpeed: speed,
        })
      );
    }
  }

  private syncPositions(): void {
    const aliveIds = new Set<string>();
    for (const t of this.targets) {
      aliveIds.add(t.id);
      this.positions.set(t.id, t.position);
      if (t.hp !== undefined && t.maxHp && t.maxHp > 0) {
        this.hpRatios.set(t.id, clamp(t.hp / t.maxHp, 0, 1));
      } else {
        this.hpRatios.delete(t.id);
      }
    }
    for (const key of this.positions.keys()) {
      if (!aliveIds.has(key)) this.positions.delete(key);
    }
    for (const key of this.hpRatios.keys()) {
      if (!aliveIds.has(key)) this.hpRatios.delete(key);
    }
  }

  /**
   * Frame-rate-independent simulation update (called from useFrame ONLY while playing).
   * Internally advances pause-safe `activeTimeMs`.
   */
  public tick(dtRaw: number, _elapsedSec?: number, _nowMs?: number): void {
    const dt = Math.min(0.05, Math.max(0, dtRaw));
    this.activeTimeMs += dt * 1000;
    this.elapsedSec = this.activeTimeMs / 1000;
    const nowMs = this.activeTimeMs;
    const mode = this.config.mode;
    let structureChanged = false;

    if (
      this.scenario.category === 'reaction' &&
      this.targets.some((t) => t.variant !== 'decoy')
    ) {
      this.activeTargetPresentSec += dt;
    }

    // 1. Reaction / Reflex / Pop-up / Decision / Peripheral / Flash / Bot Peek expiration & delays
    if (this.scenario.respawn.type === 'random_delay' || mode === 'shrinking_time') {
      for (let i = this.targets.length - 1; i >= 0; i--) {
        const t = this.targets[i];
        if (t.expiresAt !== undefined && nowMs >= t.expiresAt) {
          const [expired] = this.targets.splice(i, 1);
          this.pool.release(expired);
          this.capture.recordTargetEnd(
            t.id,
            nowMs,
            mode === 'shrinking_time' ? 'escaped' : 'expired'
          );
          // Decoys are expected to expire without shooting! Only penalize missed valid targets.
          if (t.variant !== 'decoy') {
            this.telemetry.recordExpiry(nowMs, t.id);
            if (mode === 'shrinking_time') {
              this.capture.recordSurvivalEvent({ tMs: nowMs, kind: 'escape' });
              this.targetsEscaped++;
              this.misses++;
              this.currentStreak = 0;
              this.score = Math.max(0, this.score - (this.scenario.scoring.escapePenalty ?? 40));
            } else {
              this.missedOpportunities++;
              this.misses++;
              this.currentStreak = 0;
            }
            this.callbacks.onFeedback('miss', nowMs);
          }

          if (mode === 'shrinking_time') {
            this.spawnScenarioTarget();
          } else if (this.targets.length === 0) {
            const minS = (this.scenario.respawn.minDelayMs ?? 250) / 1000;
            const maxS = (this.scenario.respawn.maxDelayMs ?? 800) / 1000;
            this.reactionWaitTimer = this.randRange(minS, maxS);
          }
          structureChanged = true;
        }
      }

      if (mode === 'shrinking_time') {
        const wanted = this.targetCount();
        while (this.targets.length < wanted) {
          this.spawnScenarioTarget();
          structureChanged = true;
        }
      } else if (this.targets.length === 0) {
        this.reactionWaitTimer -= dt;
        if (this.reactionWaitTimer <= 0) {
          if (mode === 'reactionshot') {
            this.spawnReactionSingle();
          } else if (mode === 'reflexshot') {
            this.spawnReactionSingle(this.adaptiveReflexWindowMs);
          } else if (mode === 'popup_reaction') {
            this.spawnReactionSingle(this.resolveInitialTtlMs() ?? 1150, true);
          } else if (mode === 'decision_shot') {
            this.spawnDecisionWave(this.resolveInitialTtlMs());
          } else if (mode === 'peripheral_detection') {
            this.spawnPeripheralTarget(this.resolveInitialTtlMs());
          } else if (mode === 'flash_target') {
            this.spawnReactionSingle(this.resolveInitialTtlMs());
          } else if (mode === 'bot_peek') {
            this.spawnBotPeekTarget();
          }
          structureChanged = true;
        }
      }
    }

    // 2. Survival wave spawning
    if (
      this.scenario.behavior === 'approach_center' ||
      this.scenario.behavior === 'fall' ||
      this.scenario.behavior === 'incoming'
    ) {
      const diff = (1 + Math.min(1.6, this.elapsedSec / 22)) * this.modifiers.speedMult;
      this.peakDifficulty = Math.max(this.peakDifficulty, Number(diff.toFixed(2)));
      const maxSimultaneous = this.targetCount();
      this.survivalSpawnTimer -= dt;
      if (this.survivalSpawnTimer <= 0 && this.targets.length < maxSimultaneous) {
        this.spawnSurvivalTarget();
        const baseInterval = (this.scenario.respawn.delayMs ?? 950) / 1000;
        this.survivalSpawnTimer =
          Math.max(0.32, baseInterval / diff) * this.randRange(0.8, 1.15);
        structureChanged = true;
      }
    }

    // 3. Target motion & boundary / escape checks
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      const pat = t.motionPattern;
      if (!pat) continue;

      if (pat === 'strafe') {
        const effSpeedMult = this.effectiveSpeedMult();
        t.jukeTimer -= dt;
        if (t.jukeTimer <= 0) {
          const minS = Math.max(1.5, this.scenario.speedRange[0]);
          const maxS = Math.max(minS + 0.4, this.scenario.speedRange[1]);
          const speed = this.randRange(minS, maxS) * effSpeedMult;
          const dir = (t.targetVel[0] || t.velocity[0]) >= 0 ? -1 : 1;
          t.targetVel[0] = dir * speed;
          t.jukeTimer = this.randRange(0.75, 1.55);
        }
        // Smooth deceleration/acceleration ramp across reversals (~120ms settle)
        const strafeEase = Math.min(1, dt * 8.5);
        t.velocity[0] += (t.targetVel[0] - t.velocity[0]) * strafeEase;
        t.position[0] += t.velocity[0] * dt;
        if (t.position[0] > ARENA_X_MAX) {
          t.position[0] = ARENA_X_MAX;
          t.velocity[0] = -Math.abs(t.velocity[0]);
          t.targetVel[0] = -Math.abs(t.targetVel[0]);
        } else if (t.position[0] < -ARENA_X_MAX) {
          t.position[0] = -ARENA_X_MAX;
          t.velocity[0] = Math.abs(t.velocity[0]);
          t.targetVel[0] = Math.abs(t.targetVel[0]);
        }
      } else if (pat === 'lissajous') {
        const effSpeedMult = this.effectiveSpeedMult();
        const paceScalar =
          mode === 'smooth_precision_track'
            ? 0.56
            : mode === 'motionshot'
              ? 0.72
              : 1.0;
        const rateScale = paceScalar * effSpeedMult;
        const s = this.elapsedSec * 1.12 * rateScale + t.phaseSeed;
        const speedMod = 0.88 + 0.24 * Math.sin(this.elapsedSec * 0.65 + t.phaseSeed);
        const xAmp = mode === 'smooth_precision_track' ? 3.1 : 3.45;
        const yAmp = mode === 'smooth_precision_track' ? 1.35 : 1.65;
        t.position[0] = Math.sin(s * 1.05) * xAmp * speedMod;
        t.position[1] = Math.sin(s * 1.65 + 0.8) * yAmp;
        t.position[0] = clamp(t.position[0], -ARENA_X_MAX, ARENA_X_MAX);
        t.position[1] = clamp(t.position[1], ARENA_Y_MIN, ARENA_Y_MAX);
      } else if (pat === 'orbit') {
        const effSpeedMult = this.effectiveSpeedMult();
        const angRate = (0.82 + 0.14 * Math.sin(this.elapsedSec * 0.45)) * effSpeedMult;
        t.phaseSeed += angRate * dt;
        const theta = t.phaseSeed;
        const rx = 2.95 + 0.3 * Math.cos(this.elapsedSec * 0.4);
        const ry = 1.42 + 0.16 * Math.sin(this.elapsedSec * 0.5);
        t.position[0] = clamp(Math.cos(theta) * rx, -ARENA_X_MAX, ARENA_X_MAX);
        t.position[1] = clamp(Math.sin(theta) * ry - 0.1, ARENA_Y_MIN, ARENA_Y_MAX);
      } else if (pat === 'air_arc') {
        const effSpeedMult = this.effectiveSpeedMult();
        t.velocity[1] -= GRAVITY_ARC * effSpeedMult * dt;
        t.position[0] += t.velocity[0] * dt;
        t.position[1] += t.velocity[1] * dt;
        if (t.position[0] > ARENA_X_MAX - 0.2 || t.position[0] < -(ARENA_X_MAX - 0.2)) {
          t.velocity[0] *= -1;
          t.position[0] = clamp(t.position[0], -(ARENA_X_MAX - 0.2), ARENA_X_MAX - 0.2);
        }
        if (t.position[1] <= -1.85) {
          t.position[1] = -1.85;
          t.velocity[1] = this.randRange(2.85, 3.75) * effSpeedMult;
          const minHoriz = Math.max(1.1, this.scenario.speedRange[0]);
          const maxHoriz = Math.max(minHoriz + 0.4, this.scenario.speedRange[1]);
          const horizSign = t.position[0] > 2.2 ? -1 : t.position[0] < -2.2 ? 1 : this.rng.chance(0.5) ? -1 : 1;
          t.velocity[0] = horizSign * this.randRange(minHoriz, maxHoriz) * effSpeedMult;
        } else if (t.position[1] > ARENA_Y_MAX) {
          t.position[1] = ARENA_Y_MAX;
          t.velocity[1] = -Math.abs(t.velocity[1]) * 0.7;
        }
      } else if (pat === 'juke') {
        const effSpeedMult = this.effectiveSpeedMult();
        t.jukeTimer -= dt;
        if (t.jukeTimer <= 0) {
          const minS = Math.max(1.55, this.scenario.speedRange[0]);
          const maxS = Math.max(minS + 0.4, this.scenario.speedRange[1]);
          const burstSpeed = this.randRange(minS, maxS) * effSpeedMult;
          const ang = this.rng.next() * Math.PI * 2;
          t.targetVel = [
            Math.cos(ang) * burstSpeed,
            Math.sin(ang) * burstSpeed * 0.55,
            0,
          ];
          t.jukeTimer = this.randRange(0.55, 1.05);
        }
        const lerpAlpha = Math.min(1, dt * 4.6);
        t.velocity[0] += (t.targetVel[0] - t.velocity[0]) * lerpAlpha;
        t.velocity[1] += (t.targetVel[1] - t.velocity[1]) * lerpAlpha;

        t.position[0] += t.velocity[0] * dt;
        t.position[1] += t.velocity[1] * dt;

        if (t.position[0] > ARENA_X_MAX) {
          t.position[0] = ARENA_X_MAX;
          t.velocity[0] = -Math.abs(t.velocity[0]);
          t.targetVel[0] = -Math.abs(t.targetVel[0]);
        } else if (t.position[0] < -ARENA_X_MAX) {
          t.position[0] = -ARENA_X_MAX;
          t.velocity[0] = Math.abs(t.velocity[0]);
          t.targetVel[0] = Math.abs(t.targetVel[0]);
        }
        if (t.position[1] > ARENA_Y_MAX) {
          t.position[1] = ARENA_Y_MAX;
          t.velocity[1] = -Math.abs(t.velocity[1]);
          t.targetVel[1] = -Math.abs(t.targetVel[1]);
        } else if (t.position[1] < ARENA_Y_MIN) {
          t.position[1] = ARENA_Y_MIN;
          t.velocity[1] = Math.abs(t.velocity[1]);
          t.targetVel[1] = Math.abs(t.targetVel[1]);
        }
      } else if (pat === 'drift') {
        const b = this.scenario.spawnBounds;
        t.position[0] += t.velocity[0] * dt;
        t.position[1] += t.velocity[1] * dt;
        if (t.position[0] > b.xBound) {
          t.position[0] = b.xBound;
          t.velocity[0] = -Math.abs(t.velocity[0]);
        } else if (t.position[0] < -b.xBound) {
          t.position[0] = -b.xBound;
          t.velocity[0] = Math.abs(t.velocity[0]);
        }
        if (t.position[1] > b.yMax) {
          t.position[1] = b.yMax;
          t.velocity[1] = -Math.abs(t.velocity[1]);
        } else if (t.position[1] < b.yMin) {
          t.position[1] = b.yMin;
          t.velocity[1] = Math.abs(t.velocity[1]);
        }
      } else if (pat === 'peek') {
        const homeX = t.peekHomeX ?? -2.55;
        const exposeX = t.peekExposeX ?? -1.5;
        const spd = t.baseSpeed || 3.2;
        if (t.peekPhase === 'emerge') {
          const dir = Math.sign(exposeX - t.position[0]);
          t.position[0] += dir * spd * dt;
          if ((dir >= 0 && t.position[0] >= exposeX) || (dir < 0 && t.position[0] <= exposeX)) {
            t.position[0] = exposeX;
            t.peekPhase = 'hold';
          }
        } else if (t.peekPhase === 'hold') {
          t.peekTimer = (t.peekTimer ?? 0.7) - dt;
          if (t.peekTimer <= 0) {
            t.peekPhase = 'retreat';
          }
        } else if (t.peekPhase === 'retreat') {
          const dir = Math.sign(homeX - t.position[0]);
          t.position[0] += dir * spd * 1.15 * dt;
          if ((dir >= 0 && t.position[0] >= homeX) || (dir < 0 && t.position[0] <= homeX)) {
            const [retreated] = this.targets.splice(i, 1);
            this.pool.release(retreated);
            this.capture.recordTargetEnd(t.id, nowMs, 'expired');
            this.capture.recordSurvivalEvent({ tMs: nowMs, kind: 'escape' });
            this.telemetry.recordExpiry(nowMs, t.id);
            this.missedOpportunities++;
            this.misses++;
            this.currentStreak = 0;
            this.score = Math.max(0, this.score - (this.scenario.scoring.escapePenalty ?? 35));
            this.callbacks.onFeedback('miss', nowMs);
            const minS = (this.scenario.respawn.minDelayMs ?? 320) / 1000;
            const maxS = (this.scenario.respawn.maxDelayMs ?? 880) / 1000;
            this.reactionWaitTimer = this.randRange(minS, maxS);
            structureChanged = true;
          }
        }
      } else if (pat === 'approach_center') {
        t.position[0] += t.velocity[0] * dt;
        t.position[1] += t.velocity[1] * dt;
        if (Math.hypot(t.position[0], t.position[1] + 0.1) <= DANGER_ZONE_RADIUS) {
          const [escaped] = this.targets.splice(i, 1);
          this.pool.release(escaped);
          this.capture.recordTargetEnd(t.id, nowMs, 'escaped');
          this.capture.recordSurvivalEvent({ tMs: nowMs, kind: 'escape' });
          this.telemetry.recordExpiry(nowMs, t.id);
          this.targetsEscaped++;
          this.misses++;
          this.currentStreak = 0;
          this.score = Math.max(0, this.score - (this.scenario.scoring.escapePenalty ?? 50));
          this.callbacks.onFeedback('miss', nowMs);
          structureChanged = true;
        }
      } else if (pat === 'fall') {
        t.position[0] += t.velocity[0] * dt;
        t.position[1] += t.velocity[1] * dt;
        if (t.position[0] > ARENA_X_MAX || t.position[0] < -ARENA_X_MAX) {
          t.velocity[0] *= -1;
          t.position[0] = clamp(t.position[0], -ARENA_X_MAX, ARENA_X_MAX);
        }
        if (t.position[1] < -2.45) {
          const [fallen] = this.targets.splice(i, 1);
          this.pool.release(fallen);
          this.capture.recordTargetEnd(t.id, nowMs, 'escaped');
          this.capture.recordSurvivalEvent({ tMs: nowMs, kind: 'escape' });
          this.telemetry.recordExpiry(nowMs, t.id);
          this.targetsEscaped++;
          this.misses++;
          this.currentStreak = 0;
          this.score = Math.max(0, this.score - (this.scenario.scoring.escapePenalty ?? 40));
          this.callbacks.onFeedback('miss', nowMs);
          structureChanged = true;
        }
      } else if (pat === 'incoming') {
        t.position[0] += t.velocity[0] * dt;
        t.position[1] += t.velocity[1] * dt;
        t.position[2] += t.velocity[2] * dt;
        if (t.position[2] >= 3.2) {
          const [passed] = this.targets.splice(i, 1);
          this.pool.release(passed);
          this.capture.recordTargetEnd(t.id, nowMs, 'escaped');
          this.capture.recordSurvivalEvent({ tMs: nowMs, kind: 'escape' });
          this.telemetry.recordExpiry(nowMs, t.id);
          this.targetsEscaped++;
          this.misses++;
          this.currentStreak = 0;
          this.score = Math.max(0, this.score - (this.scenario.scoring.escapePenalty ?? 60));
          this.callbacks.onFeedback('miss', nowMs);
          structureChanged = true;
        }
      }
      // Sample surviving moving target paths into telemetry (~10 Hz internal throttle)
      if (this.targets[i] === t) {
        const moveNdc = this.fallbackProjectNdc(t.position);
        this.capture.sampleTargetPosition(t.id, nowMs, moveNdc[0], moveNdc[1]);
      }
    }

    this.syncPositions();
    if (structureChanged) {
      this.callbacks.onTargetsChanged([...this.targets]);
    }
  }

  /**
   * Continuous tracking update (called every frame in Tracking & track-to-switch modes).
   */
  public handleTrackingFrame(
    alignedTargetId: string | null,
    dtRaw: number,
    _nowMs?: number,
    distanceFromTarget: number | null = null,
    pointerNdc?: [number, number]
  ): void {
    const dt = Math.min(0.05, Math.max(0, dtRaw));
    if (!this.scenario.isTracking) return;

    const nowMs = this.activeTimeMs;
    this.trackingTotalSec += dt;
    this.telemetry.recordTrackingSample(Boolean(alignedTargetId), distanceFromTarget);

    // Record compact ~30 Hz tracking telemetry sample for velocity lead/lag & smoothness
    const primaryTarget =
      (alignedTargetId ? this.targets.find((t) => t.id === alignedTargetId) : undefined) ??
      this.targets[0];
    if (primaryTarget) {
      const tNdc = this.fallbackProjectNdc(primaryTarget.position);
      const pNdc = pointerNdc ?? tNdc;
      const errVec: [number, number] = [pNdc[0] - tNdc[0], pNdc[1] - tNdc[1]];
      const velEnd: [number, number, number] = [
        primaryTarget.position[0] + primaryTarget.velocity[0],
        primaryTarget.position[1] + primaryTarget.velocity[1],
        primaryTarget.position[2] + primaryTarget.velocity[2],
      ];
      const velEndNdc = this.fallbackProjectNdc(velEnd);
      const velNdc: [number, number] = [velEndNdc[0] - tNdc[0], velEndNdc[1] - tNdc[1]];
      this.capture.sampleTracking({
        tMs: nowMs,
        aligned: Boolean(alignedTargetId),
        errorNdc: distanceFromTarget ?? Math.hypot(errVec[0], errVec[1]),
        errVec,
        targetVelNdc: velNdc,
        targetNdc: tNdc,
      });
    }
    let structureChanged = false;

    for (const t of this.targets) {
      const aligned = alignedTargetId === t.id;
      t.isTrackingAligned = aligned;

      // Track HP regeneration & potential drain for damage-efficiency metric
      if (t.hp !== undefined && t.maxHp) {
        if (!aligned && this.scenario.hpRegenPerSec) {
          const prevHp = t.hp;
          t.hp = Math.min(t.maxHp, t.hp + dt * this.scenario.hpRegenPerSec);
          this.trackingDamageDealt = Math.max(0, this.trackingDamageDealt - (t.hp - prevHp) * 0.5);
        }
      }
    }

    const drainRateRef = this.scenario.hpDrainPerSec ?? 55;
    if (this.scenario.hp) {
      this.trackingDamagePotential += dt * drainRateRef;
    }

    if (alignedTargetId) {
      this.trackingAlignedSec += dt;
      const ptsPerSec = this.scenario.scoring.timeOnTargetPtsPerSec ?? 140;
      this.trackingScoreAccum += dt * ptsPerSec;
      const pts = Math.floor(this.trackingScoreAccum);
      if (pts > 0) {
        this.score += pts;
        this.trackingScoreAccum -= pts;
      }

      const target = this.targets.find((t) => t.id === alignedTargetId);
      if (target && target.hp !== undefined) {
        const drainRate = this.scenario.hpDrainPerSec ?? 55;
        const dmg = Math.min(target.hp, dt * drainRate);
        this.trackingDamageDealt += dmg;
        target.hp -= dt * drainRate;
        if (target.hp <= 0) {
          this.hits++;
          this.score += this.scenario.scoring.killBonus ?? 100;
          this.capture.recordTargetEnd(target.id, nowMs, 'hit');
          this.telemetry.recordHit(
            nowMs,
            target.id,
            Math.max(1, Math.round(nowMs - target.spawnTime)),
            target.position,
            0,
            0,
            1
          );
          this.callbacks.onTargetKilled({
            id: `${target.id}_hit`,
            position: [...target.position],
            hitTime: nowMs,
            radiusScale: target.radiusScale,
          });
          const tgtPosCopy: [number, number, number] = [...target.position];
          this.targets = this.targets.filter((t) => t.id !== target.id);
          this.pool.release(target);
          if (this.config.mode === 'track_then_switch') {
            this.spawnScenarioTarget([tgtPosCopy]);
          } else {
            this.spawnTrackingTarget();
          }
          this.callbacks.onFeedback('hit', nowMs);
          structureChanged = true;
        }
      }
    }

    this.syncPositions();
    if (structureChanged) {
      this.callbacks.onTargetsChanged([...this.targets]);
    }
  }

  private computeFlickTelemetry(pointerNdc?: [number, number], targetNdc?: [number, number]): {
    errorUnits: number;
    overflickDot: number;
  } {
    if (!pointerNdc || !targetNdc) return { errorUnits: 0, overflickDot: 0 };
    const ex = pointerNdc[0] - targetNdc[0];
    const ey = pointerNdc[1] - targetNdc[1];
    const errorUnits = Math.hypot(ex, ey);
    let overflickDot = 0;
    if (this.prevTargetNdc) {
      const mx = targetNdc[0] - this.prevTargetNdc[0];
      const my = targetNdc[1] - this.prevTargetNdc[1];
      const mLen = Math.hypot(mx, my);
      if (mLen > 0.01) {
        overflickDot = (ex * mx + ey * my) / mLen;
      }
    }
    return { errorUnits, overflickDot };
  }

  /**
   * Handles a click hit on an active target mesh.
   */
  public handleHit(
    hitId: string,
    _nowMs?: number,
    pointerNdc?: [number, number],
    targetNdc?: [number, number]
  ): void {
    if (this.scenario.isTracking) return;

    const nowMs = this.activeTimeMs;
    const mode = this.config.mode;
    const idx = this.targets.findIndex((t) => t.id === hitId);
    if (idx === -1) return;
    const hitTarget = this.targets[idx];

    // Go / No-Go decoy penalty check (decision_shot)
    if (hitTarget.variant === 'decoy') {
      this.decoyHits++;
      this.wrongSelections++;
      this.misses++;
      this.currentStreak = 0;
      this.score = Math.max(0, this.score - (this.scenario.scoring.decoyPenalty || 120));
      this.telemetry.recordDecoyHit(nowMs, hitTarget.id);
      const decoyNdc = targetNdc ?? this.fallbackProjectNdc(hitTarget.position);
      const shotNdc = pointerNdc ?? decoyNdc;
      const radNdc = Math.max(0.005, this.estimateRadiusNdc(hitTarget.position[2], hitTarget.radiusScale));
      this.capture.recordShot({
        tMs: nowMs,
        ndcX: shotNdc[0],
        ndcY: shotNdc[1],
        targetId: hitTarget.id,
        targetCenterNdc: decoyNdc,
        hit: false,
        wrongSelection: true,
        decoyHit: true,
        offsetNormByRadius: Number((Math.hypot(shotNdc[0] - decoyNdc[0], shotNdc[1] - decoyNdc[1]) / radNdc).toFixed(3)),
        distToNearestTargetNdc: 0,
        prevAnchorNdc: this.prevTargetNdc,
      });
      this.capture.recordTargetEnd(hitTarget.id, nowMs, 'decoy_hit');
      this.callbacks.onTargetKilled({
        id: `${hitTarget.id}_decoy`,
        position: [...hitTarget.position],
        hitTime: nowMs,
        radiusScale: hitTarget.radiusScale,
        variant: 'decoy',
      });
      this.targets.splice(idx, 1);
      this.pool.release(hitTarget);
      this.callbacks.onFeedback('wrong', nowMs);
      if (this.targets.length === 0) {
        const minS = (this.scenario.respawn.minDelayMs ?? 280) / 1000;
        const maxS = (this.scenario.respawn.maxDelayMs ?? 750) / 1000;
        this.reactionWaitTimer = this.randRange(minS, maxS);
      }
      this.syncPositions();
      this.callbacks.onTargetsChanged([...this.targets]);
      return;
    }

    // Switching discipline checks (Sequential & Priority)
    if (mode === 'sequential_switching' && hitTarget.sequenceNumber !== this.nextSequenceNum) {
      this.wrongSelections++;
      this.misses++;
      this.currentStreak = 0;
      this.score = Math.max(0, this.score - this.scenario.scoring.wrongPenalty);
      this.telemetry.recordWrongSelection(nowMs, hitTarget.id);
      this.callbacks.onFeedback('wrong', nowMs);
      return;
    }
    if (mode === 'priority_switching' && !hitTarget.isPriority) {
      this.wrongSelections++;
      this.misses++;
      this.currentStreak = 0;
      this.score = Math.max(0, this.score - this.scenario.scoring.wrongPenalty);
      this.telemetry.recordWrongSelection(nowMs, hitTarget.id);
      this.callbacks.onFeedback('wrong', nowMs);
      return;
    }

    // Valid hit
    const reactionMs = Math.max(1, Math.round(nowMs - hitTarget.spawnTime));
    this.reactionTimes.push(reactionMs);

    const prevHitTimeMs = this.lastHitTimeMs ?? 0;
    const decisionStartMs = Math.max(hitTarget.spawnTime, prevHitTimeMs);
    const decisionIntervalMs = Math.max(1, Math.round(nowMs - decisionStartMs));

    let hitIntervalMs: number | null = null;
    if (this.lastHitTimeMs !== null) {
      hitIntervalMs = Math.round(nowMs - this.lastHitTimeMs);
      this.hitIntervals.push(hitIntervalMs);
    }
    this.lastHitTimeMs = nowMs;
    this.lastKillPos = [...hitTarget.position];

    this.currentStreak++;
    if (this.currentStreak > this.peakStreak) this.peakStreak = this.currentStreak;

    const streakStep = this.scenario.scoring.streakStep;
    const maxMult = this.scenario.scoring.maxMultiplier ?? 1;
    const multiplier =
      streakStep && streakStep > 0
        ? Math.min(maxMult, 1 + Math.floor((this.currentStreak - 1) / streakStep))
        : 1;
    if (multiplier > this.maxComboMultiplier) this.maxComboMultiplier = multiplier;

    const resolvedTargetNdc = targetNdc ?? this.fallbackProjectNdc(hitTarget.position);
    const resolvedPointerNdc = pointerNdc ?? resolvedTargetNdc;
    const radNdc = Math.max(0.005, this.estimateRadiusNdc(hitTarget.position[2], hitTarget.radiusScale));
    const centerDist = Math.hypot(
      resolvedPointerNdc[0] - resolvedTargetNdc[0],
      resolvedPointerNdc[1] - resolvedTargetNdc[1]
    );
    const offsetNormByRadius = Number(Math.min(1.5, centerDist / radNdc).toFixed(3));
    const pressureRatio =
      this.scenario.category === 'survival'
        ? Math.min(1, this.targets.length / Math.max(1, this.targetCount()))
        : undefined;

    this.capture.recordShot({
      tMs: nowMs,
      ndcX: resolvedPointerNdc[0],
      ndcY: resolvedPointerNdc[1],
      targetId: hitTarget.id,
      targetCenterNdc: resolvedTargetNdc,
      hit: true,
      wrongSelection: false,
      decoyHit: false,
      offsetNormByRadius,
      distToNearestTargetNdc: Number(centerDist.toFixed(4)),
      prevAnchorNdc: this.prevTargetNdc,
      pressureRatio,
    });
    this.capture.recordTargetEnd(hitTarget.id, nowMs, 'hit');
    if (this.scenario.category === 'survival') {
      this.capture.recordSurvivalEvent({ tMs: nowMs, kind: 'hit' });
    }

    const { errorUnits, overflickDot } = this.computeFlickTelemetry(resolvedPointerNdc, resolvedTargetNdc);
    this.prevTargetNdc = resolvedTargetNdc;
    this.activeAnchorNdc = resolvedTargetNdc;
    this.telemetry.recordHit(
      nowMs,
      hitTarget.id,
      reactionMs,
      hitTarget.position,
      errorUnits,
      overflickDot,
      multiplier
    );

    const { fastMs, slowMs } = getSpeedBonusWindowMs(this.config.mode);
    const speedFrac =
      slowMs > fastMs
        ? Math.min(1, Math.max(0, (slowMs - decisionIntervalMs) / (slowMs - fastMs)))
        : 0;
    const speedBonus = Math.round(this.scenario.scoring.speedBonusMax * speedFrac);
    let comboPts = 0;
    if (
      this.scenario.scoring.comboWindowMs &&
      this.scenario.scoring.comboBonus &&
      hitIntervalMs !== null &&
      hitIntervalMs <= this.scenario.scoring.comboWindowMs
    ) {
      comboPts = this.scenario.scoring.comboBonus;
    }

    this.score += Math.round((this.scenario.scoring.baseHitPoints + speedBonus) * multiplier) + comboPts;
    this.hits++;

    this.callbacks.onTargetKilled({
      id: `${hitTarget.id}_hit`,
      position: [...hitTarget.position],
      hitTime: nowMs,
      radiusScale: hitTarget.radiusScale,
      variant: hitTarget.variant,
    });

    // Track killed grid cell transitions for distance variety & no-repeat rules on centered 3x3 grid
    if (this.scenario.spawnPattern === 'grid_cells' && hitTarget.cellIndex !== undefined) {
      const GRID_COLS = 3;
      if (this.lastKilledCellIndex !== null) {
        const r1 = Math.floor(this.lastKilledCellIndex / GRID_COLS);
        const c1 = this.lastKilledCellIndex % GRID_COLS;
        const r2 = Math.floor(hitTarget.cellIndex / GRID_COLS);
        const c2 = hitTarget.cellIndex % GRID_COLS;
        this.lastGridStepDist = Math.hypot(r2 - r1, c2 - c1);
      }
      this.lastKilledCellIndex = hitTarget.cellIndex;
    } else if (this.scenario.spawnPattern === 'switch_grid_4x4' && hitTarget.cellIndex !== undefined) {
      this.lastKilledSwitchCell = hitTarget.cellIndex;
    }

    // Remove hit target cleanly and release its slot for zero-allocation mesh reuse
    const hitPosCopy: [number, number, number] = [...hitTarget.position];
    this.targets.splice(idx, 1);
    this.pool.release(hitTarget);

    // Spawn replacement according to scenario rules
    if (this.scenario.spawnPattern === 'grid_cells') {
      this.spawnGridTarget();
    } else if (this.scenario.spawnPattern === 'switch_grid_4x4') {
      this.spawnSwitchGridTarget(false);
    } else if (this.scenario.spawnPattern === 'spidershot_alternate') {
      this.spawnSpidershotTarget();
    } else if (this.scenario.spawnPattern === 'wide_opposite_edges') {
      this.spawnWideFlickTarget();
    } else if (this.scenario.isSequentialWave) {
      this.nextSequenceNum++;
      if (this.targets.length === 0) {
        this.spawnSequentialWave();
      } else {
        for (const t of this.targets) {
          const isNext = t.sequenceNumber === this.nextSequenceNum;
          t.isPriority = isNext;
          t.isDimmed = !isNext;
          if (isNext) t.spawnTime = nowMs;
        }
      }
    } else if (this.scenario.isPriorityWave) {
      const b = this.scenario.spawnBounds;
      const avoid = [...this.targets.map((t) => t.position), hitPosCopy];
      const pos = this.randomFreePosition(avoid, b.xBound, b.yMin, b.yMax, b.z, this.minGap());
      this.targets.push(this.createTarget(pos, { isPriority: false, isDimmed: true }));
      const nextIdx = Math.floor(this.rng.next() * Math.max(1, this.targets.length - 1));
      this.targets.forEach((t, i) => {
        t.isPriority = i === nextIdx;
        t.isDimmed = i !== nextIdx;
        if (t.isPriority) t.spawnTime = nowMs;
      });
    } else if (this.scenario.respawn.type === 'random_delay') {
      // Clear any leftover decoys in decision_shot once valid target is shot
      if (mode === 'decision_shot') {
        for (const leftover of this.targets) {
          this.pool.release(leftover);
        }
        this.targets = [];
      }
      if (mode === 'reflexshot') {
        const minTtl = this.scenario.ttlDecay?.minTtlMs ?? 520;
        const step = this.scenario.ttlDecay?.stepPerHitMs ?? 30;
        this.adaptiveReflexWindowMs = Math.max(minTtl, this.adaptiveReflexWindowMs - step);
      }
      const minS = (this.scenario.respawn.minDelayMs ?? 280) / 1000;
      const maxS = (this.scenario.respawn.maxDelayMs ?? 850) / 1000;
      this.reactionWaitTimer = this.randRange(minS, maxS);
    } else if (
      this.scenario.behavior === 'approach_center' ||
      this.scenario.behavior === 'fall' ||
      this.scenario.behavior === 'incoming'
    ) {
      if (this.targets.length === 0) {
        this.spawnSurvivalTarget();
      }
    } else {
      this.spawnScenarioTarget([hitPosCopy]);
    }

    this.syncPositions();
    this.callbacks.onTargetsChanged([...this.targets]);
    this.callbacks.onFeedback('hit', nowMs);
  }

  public handleMiss(
    _nowMs?: number,
    pointerNdc?: [number, number],
    nearestTargetNdc?: [number, number]
  ): void {
    if (this.scenario.isTracking) return;

    const nowMs = this.activeTimeMs;
    this.misses++;
    this.currentStreak = 0;

    const resolvedPointer = pointerNdc ?? [0, 0];
    const nearest = nearestTargetNdc ?? this.activeAnchorNdc ?? undefined;
    const distNearest = nearest
      ? Number(Math.hypot(resolvedPointer[0] - nearest[0], resolvedPointer[1] - nearest[1]).toFixed(4))
      : null;
    const pressureRatio =
      this.scenario.category === 'survival'
        ? Math.min(1, this.targets.length / Math.max(1, this.targetCount()))
        : undefined;

    this.capture.recordShot({
      tMs: nowMs,
      ndcX: resolvedPointer[0],
      ndcY: resolvedPointer[1],
      targetId: null,
      targetCenterNdc: nearest ?? null,
      hit: false,
      wrongSelection: false,
      decoyHit: false,
      offsetNormByRadius: null,
      distToNearestTargetNdc: distNearest,
      prevAnchorNdc: this.prevTargetNdc,
      pressureRatio,
    });

    const { errorUnits, overflickDot } = this.computeFlickTelemetry(
      pointerNdc,
      nearest
    );
    this.telemetry.recordMiss(nowMs, errorUnits, overflickDot);

    if (this.scenario.scoring.missPenalty > 0) {
      this.score = Math.max(0, this.score - this.scenario.scoring.missPenalty);
    }
    this.callbacks.onFeedback('miss', nowMs);
  }

  public getHudSnapshot(): SimulationHudSnapshot {
    const mode = this.config.mode;
    const def = this.scenario;

    const avgReactionMs =
      this.reactionTimes.length > 0
        ? Math.round(
            this.reactionTimes.reduce((a, b) => a + b, 0) / this.reactionTimes.length
          )
        : 0;

    if (def.isTracking) {
      const trackAcc =
        this.trackingTotalSec > 0
          ? (this.trackingAlignedSec / this.trackingTotalSec) * 100
          : 100;
      return {
        score: Math.round(this.score),
        hits: this.hits,
        misses: this.misses,
        accuracy: Number(trackAcc.toFixed(1)),
        avgReactionMs: 0,
        modeStatLabel: 'ON TARGET',
        modeStatValue: `${this.trackingAlignedSec.toFixed(1)}s`,
      };
    }

    const totalClicks = this.hits + this.misses;
    const accuracy = totalClicks > 0 ? (this.hits / totalClicks) * 100 : 100;

    const streakStep = def.scoring.streakStep;
    const multiplier =
      streakStep && streakStep > 0
        ? Math.min(def.scoring.maxMultiplier ?? 1, 1 + Math.floor(this.currentStreak / streakStep))
        : undefined;

    let modeStatLabel: string | undefined;
    let modeStatValue: string | undefined;

    if (mode === 'streak_mode') {
      modeStatLabel = 'STREAK / MULT';
      modeStatValue = `${this.currentStreak} • ${multiplier ?? 1}×`;
    } else if (mode === 'decision_shot') {
      modeStatLabel = 'DECOYS HIT';
      modeStatValue = String(this.decoyHits);
    } else if (def.category === 'switching') {
      modeStatLabel = mode === 'sequential_switching' ? 'NEXT / WRONG' : 'WRONG';
      modeStatValue =
        mode === 'sequential_switching'
          ? `#${this.nextSequenceNum} / ${this.wrongSelections}`
          : String(this.wrongSelections);
    } else if (def.category === 'survival') {
      modeStatLabel = 'ESCAPED';
      modeStatValue = String(this.targetsEscaped);
    } else if (def.category === 'reaction') {
      const fastest =
        this.reactionTimes.length > 0 ? Math.min(...this.reactionTimes) : 0;
      modeStatLabel = 'FASTEST';
      modeStatValue = fastest > 0 ? `${fastest}ms` : '---';
    } else if (this.hitIntervals.length > 0) {
      const avgSwitch = Math.round(
        this.hitIntervals.reduce((a, b) => a + b, 0) / this.hitIntervals.length
      );
      modeStatLabel = 'SPLIT';
      modeStatValue = `${avgSwitch}ms`;
    }

    return {
      score: Math.round(this.score),
      hits: this.hits,
      misses: this.misses,
      accuracy,
      avgReactionMs,
      modeStatLabel,
      modeStatValue,
      nextSequence: mode === 'sequential_switching' ? this.nextSequenceNum : undefined,
      streak: this.currentStreak,
      multiplier,
    };
  }

  public getTelemetryEvents() {
    return this.telemetry.getEvents();
  }

  public getLastCapturedPayload(): CapturedTelemetryPayload | null {
    return this.lastCapturedPayload;
  }

  private lastCapturedPayload: CapturedTelemetryPayload | null = null;

  public buildResult(): SessionResult {
    const def = this.scenario;
    const totalShots = this.hits + this.misses;
    const avgReaction =
      this.reactionTimes.length > 0
        ? Math.round(
            this.reactionTimes.reduce((a, b) => a + b, 0) / this.reactionTimes.length
          )
        : 0;
    const avgSplit =
      this.hitIntervals.length > 0
        ? Math.round(
            this.hitIntervals.reduce((a, b) => a + b, 0) / this.hitIntervals.length
          )
        : 0;

    let accuracy =
      totalShots > 0 ? Number(((this.hits / totalShots) * 100).toFixed(1)) : 0;
    if (def.isTracking) {
      accuracy =
        this.trackingTotalSec > 0
          ? Number(((this.trackingAlignedSec / this.trackingTotalSec) * 100).toFixed(1))
          : 0;
    }

    const telemetrySummary = this.telemetry.buildSummary();
    const captured = this.capture.finalize(this.activeTimeMs, Date.now());
    this.lastCapturedPayload = captured;

    const computedMetrics = computeSessionMetrics({
      score: Math.round(this.score),
      hits: this.hits,
      misses: this.misses,
      durationSec: this.config.duration,
      isTracking: def.isTracking,
      category: def.category,
      wrongSelections: this.wrongSelections,
      decoyHits: this.decoyHits,
      targetsEscaped: this.targetsEscaped,
      bestStreak: this.peakStreak,
      trackingAccuracyPct: accuracy,
      telemetry: captured,
    });

    const rawScore = Math.round(this.score);
    const damageEfficiencyPct =
      def.hp && this.trackingDamagePotential > 0
        ? Number(
            clamp((this.trackingDamageDealt / this.trackingDamagePotential) * 100, 0, 100).toFixed(1)
          )
        : undefined;
    const activeExposureSec =
      def.category === 'reaction' && this.activeTargetPresentSec > 0
        ? Number(this.activeTargetPresentSec.toFixed(2))
        : undefined;

    const rankedReport = evaluateRankedEligibility(this.config, captured.interrupted);
    const ratingInfo = computeSessionRating({
      mode: this.config.mode,
      hits: this.hits,
      misses: this.misses,
      durationSec: this.config.duration,
      accuracyPct: accuracy,
      targetDiameterMm: captured.configSnapshot.targetDiameterMm,
      difficulty: this.preset,
      onTargetPct: computedMetrics.onTargetPct ?? (def.isTracking ? accuracy : null),
      meanErrorNdc: computedMetrics.meanErrorNdc,
      damageEfficiencyPct: damageEfficiencyPct ?? null,
      activeTargetPresentSec: activeExposureSec ?? null,
      avgReactionTimeMs: avgReaction,
      missedOpportunities: this.missedOpportunities,
      targetsEscaped: this.targetsEscaped,
      decoyHits: this.decoyHits,
    });

    const shotPoints = captured.shots.slice(0, 350).map((s) => {
      const tgt = s.targetId ? captured.targets.find((t) => t.id === s.targetId) : undefined;
      const ttkMs =
        tgt && tgt.endTimeMs !== null ? Math.round(tgt.endTimeMs - tgt.spawnTimeMs) : undefined;
      let overflick: number | undefined;
      if (s.prevAnchorNdc && s.targetCenterNdc) {
        const mx = s.targetCenterNdc[0] - s.prevAnchorNdc[0];
        const my = s.targetCenterNdc[1] - s.prevAnchorNdc[1];
        const len = Math.hypot(mx, my);
        if (len > 0.04) {
          overflick = Number(
            (((s.ndcX - s.targetCenterNdc[0]) * mx + (s.ndcY - s.targetCenterNdc[1]) * my) / len).toFixed(3)
          );
        }
      }
      return {
        x: Number(s.ndcX.toFixed(3)),
        y: Number(s.ndcY.toFixed(3)),
        hit: s.hit,
        offsetPct: s.offsetNormByRadius !== null ? Math.round(s.offsetNormByRadius * 100) : undefined,
        ttkMs,
        overflick,
      };
    });

    const trackingTrace =
      def.isTracking && captured.trackingSamples.length > 0
        ? captured.trackingSamples
            .filter((_, idx) => idx % Math.max(1, Math.floor(captured.trackingSamples.length / 90)) === 0)
            .map((ts) => ({
              tSec: Number((ts.tMs / 1000).toFixed(1)),
              aligned: ts.aligned,
              errorNdc: Number(ts.errorNdc.toFixed(3)),
            }))
        : undefined;

    const survivalEvents =
      def.category === 'survival' && captured.survivalEvents.length > 0
        ? captured.survivalEvents.slice(0, 120).map((se) => ({
            tSec: Number((se.tMs / 1000).toFixed(1)),
            kind: se.kind,
          }))
        : undefined;

    // Compact 2D Replay Timeline (~15-25KB bounded JSON, works in localStorage & Supabase extra_metrics)
    const rawCursor = captured.cursorPacked;
    const rawCount = Math.floor(rawCursor.length / 3);
    const maxReplayCursor = 1200;
    const stride = rawCount > maxReplayCursor ? Math.ceil(rawCount / maxReplayCursor) : 1;
    const replayCursor: number[] = [];
    let accDt = 0;
    for (let i = 0; i < rawCount; i += 1) {
      const dt = rawCursor[i * 3];
      accDt += dt;
      if (i % stride === 0 || i === rawCount - 1) {
        replayCursor.push(
          accDt,
          Math.round((rawCursor[i * 3 + 1] / 10000) * 1000),
          Math.round((rawCursor[i * 3 + 2] / 10000) * 1000)
        );
        accDt = 0;
      }
    }

    const replayTargets: ReplayTargetSpan[] = captured.targets.slice(0, 220).map((t) => {
      const pCount = t.pathNdc.length;
      const pStride = pCount > 45 ? Math.ceil(pCount / 45) : 1;
      const sampledPath: [number, number, number][] = [];
      for (let i = 0; i < pCount; i += 1) {
        if (i % pStride === 0 || i === pCount - 1) {
          const [pt, px, py] = t.pathNdc[i];
          sampledPath.push([Math.round(pt), Number(px.toFixed(3)), Number(py.toFixed(3))]);
        }
      }
      return {
        id: t.id,
        sMs: Math.round(t.spawnTimeMs),
        eMs: Math.round(t.endTimeMs ?? captured.activeDurationMs),
        rNdc: Number(t.radiusNdc.toFixed(4)),
        ...(t.variant === 'decoy' ? { decoy: true } : {}),
        out: t.outcome,
        path: sampledPath,
      };
    });

    const replayShots: ReplayShotEvent[] = captured.shots.slice(0, 400).map((s) => {
      let overflick: number | undefined;
      if (s.prevAnchorNdc && s.targetCenterNdc) {
        const mx = s.targetCenterNdc[0] - s.prevAnchorNdc[0];
        const my = s.targetCenterNdc[1] - s.prevAnchorNdc[1];
        const len = Math.hypot(mx, my);
        if (len > 0.04) {
          overflick = Number(
            (((s.ndcX - s.targetCenterNdc[0]) * mx + (s.ndcY - s.targetCenterNdc[1]) * my) / len).toFixed(3)
          );
        }
      }
      return {
        tMs: Math.round(s.tMs),
        x: Number(s.ndcX.toFixed(3)),
        y: Number(s.ndcY.toFixed(3)),
        hit: s.hit,
        ...(s.decoyHit ? { decoy: true } : {}),
        ...(s.wrongSelection ? { wrong: true } : {}),
        ...(overflick !== undefined ? { overflick } : {}),
        ...(s.prevAnchorNdc
          ? {
              prevX: Number(s.prevAnchorNdc[0].toFixed(3)),
              prevY: Number(s.prevAnchorNdc[1].toFixed(3)),
            }
          : {}),
      };
    });

    const replayData: SessionReplayData = {
      durationMs: Math.max(1000, Math.round(captured.activeDurationMs)),
      cursor: replayCursor,
      targets: replayTargets,
      shots: replayShots,
    };

    const modeMetrics: ModeMetrics = {
      peakStreak: telemetrySummary.peakStreak,
      maxComboMultiplier: telemetrySummary.maxComboMultiplier,
      meanErrorUnits: telemetrySummary.meanErrorUnits,
      overflickRatio: telemetrySummary.overflickRatio,
    };

    if (def.category === 'flick' && avgSplit > 0) {
      modeMetrics.avgTimeBetweenHitsMs = avgSplit;
    } else if (def.category === 'tracking') {
      modeMetrics.trackingAccuracy = accuracy;
      modeMetrics.trackingTimeSec = Number(this.trackingAlignedSec.toFixed(1));
      modeMetrics.trackingDeviation = telemetrySummary.trackingMeanDeviation;
      modeMetrics.trackingBreaks = telemetrySummary.trackingBreaks;
      if (damageEfficiencyPct !== undefined) {
        modeMetrics.damageEfficiencyPct = damageEfficiencyPct;
      }
    } else if (def.category === 'switching') {
      if (avgSplit > 0) modeMetrics.avgTimeBetweenHitsMs = avgSplit;
      if (def.isTracking) {
        modeMetrics.trackingAccuracy =
          this.trackingTotalSec > 0
            ? Number(((this.trackingAlignedSec / this.trackingTotalSec) * 100).toFixed(1))
            : 0;
        modeMetrics.trackingTimeSec = Number(this.trackingAlignedSec.toFixed(1));
      }
      modeMetrics.wrongSelections = this.wrongSelections;
    } else if (def.category === 'reaction') {
      modeMetrics.fastestReactionMs =
        this.reactionTimes.length > 0 ? Math.min(...this.reactionTimes) : 0;
      modeMetrics.missedOpportunities = this.missedOpportunities;
      if (activeExposureSec !== undefined) {
        modeMetrics.activeTargetPresentSec = activeExposureSec;
      }
      if (this.decoyHits > 0) modeMetrics.decoyHits = this.decoyHits;
    } else if (def.category === 'survival') {
      modeMetrics.targetsEliminated = this.hits;
      modeMetrics.targetsEscaped = this.targetsEscaped;
      modeMetrics.peakDifficulty = this.peakDifficulty;
      modeMetrics.missedOpportunities = this.missedOpportunities;
    }

    return {
      id: 'drill_' + Date.now().toString(36),
      createdAt: new Date().toISOString(),
      config: this.config,
      category: def.category,
      difficulty: this.preset,
      seed: this.rng.initialSeed,
      isBenchmark: Boolean(this.config.isBenchmark),
      isRankedEligible: rankedReport.eligible,
      rankedReasons: rankedReport.reasons.length > 0 ? rankedReport.reasons : undefined,
      interrupted: captured.interrupted,
      scoringVersion: getActiveScoringVersionForMode(this.config.mode),
      score: rawScore,
      modeRating: ratingInfo.rating,
      modeTier: ratingInfo.tier,
      metricsVersion: ANALYTICS_CONFIG.METRICS_VERSION,
      accuracy,
      hits: this.hits,
      misses: this.misses,
      totalShots,
      avgReactionTimeMs: avgReaction,
      modeMetrics,
      telemetrySummary,
      computedMetrics,
      telemetryMeta: captured.meta,
      telemetrySnapshot: {
        shotPoints,
        trackingTrace,
        survivalEvents,
        replay: replayData,
      },
    };
  }
}
