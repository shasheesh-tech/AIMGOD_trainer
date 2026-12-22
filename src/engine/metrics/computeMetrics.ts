import { ANALYTICS_CONFIG } from '../../config/analyticsConfig';
import type {
  ComputedMetricsSummary,
  PaceBucket5s,
  QuadrantMissCounts,
  TrainingCategory,
} from '../../types';
import type { CapturedTelemetryPayload } from '../telemetry/capture';

export interface MetricsComputeInput {
  score: number;
  hits: number;
  misses: number;
  durationSec: number;
  isTracking: boolean;
  category: TrainingCategory;
  wrongSelections: number;
  decoyHits: number;
  targetsEscaped: number;
  bestStreak: number;
  trackingAccuracyPct?: number;
  telemetry: CapturedTelemetryPayload;
}

interface UnpackedCursorPoint {
  tMs: number;
  x: number;
  y: number;
}

function median(vals: number[]): number | null {
  if (vals.length === 0) return null;
  const sorted = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function iqr(vals: number[]): number | null {
  if (vals.length < 4) return null;
  const sorted = [...vals].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length * 0.25)];
  const q3 = sorted[Math.floor(sorted.length * 0.75)];
  return q3 - q1;
}

function mean(vals: number[]): number | null {
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function stdDev(vals: number[]): number | null {
  if (vals.length < 2) return null;
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const variance =
    vals.reduce((acc, v) => acc + (v - avg) * (v - avg), 0) / vals.length;
  return Math.sqrt(variance);
}

function unpackCursor(packed: number[]): UnpackedCursorPoint[] {
  const pts: UnpackedCursorPoint[] = [];
  let t = 0;
  for (let i = 0; i + 2 < packed.length; i += 3) {
    t += packed[i];
    pts.push({
      tMs: t,
      x: packed[i + 1] / 10000,
      y: packed[i + 2] / 10000,
    });
  }
  return pts;
}

function findCursorAtOrAfter(
  pts: UnpackedCursorPoint[],
  tMs: number,
  startIdx = 0
): number {
  let lo = startIdx;
  let hi = pts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].tMs < tMs) lo = mid + 1;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Pure, deterministic, side-effect-free Metrics Engine (`METRICS_VERSION = '3.0.0'`).
 * Returns `null` for any derived metric whose sample size falls below minimum thresholds.
 */
export function computeSessionMetrics(
  input: MetricsComputeInput
): ComputedMetricsSummary {
  const { telemetry } = input;
  const activeSec = Math.max(
    1,
    telemetry.activeDurationMs > 0
      ? telemetry.activeDurationMs / 1000
      : input.durationSec
  );

  const cursorPts = unpackCursor(telemetry.cursorPacked);
  const shots = telemetry.shots;
  const hitShots = shots.filter((s) => s.hit && !s.decoyHit && !s.wrongSelection);
  const missShots = shots.filter((s) => !s.hit);
  const totalShots = Math.max(input.hits + input.misses, shots.length);

  // Universal rates
  const hitsPerSec = Number((input.hits / activeSec).toFixed(2));
  const killsPerMin = Number(((input.hits / activeSec) * 60).toFixed(1));
  const scorePerMin = Number(((input.score / activeSec) * 60).toFixed(0));

  let accuracyPct: number | null = null;
  if (input.isTracking) {
    if (telemetry.trackingSamples.length >= ANALYTICS_CONFIG.MIN_SAMPLES_TRACKING_SAMPLES) {
      const onCount = telemetry.trackingSamples.filter((s) => s.aligned).length;
      accuracyPct = Number(((onCount / telemetry.trackingSamples.length) * 100).toFixed(1));
    } else if (input.trackingAccuracyPct !== undefined) {
      accuracyPct = Number(input.trackingAccuracyPct.toFixed(1));
    }
  } else if (totalShots > 0) {
    accuracyPct = Number(((input.hits / totalShots) * 100).toFixed(1));
  }

  // Target TTKs & acquisition times
  const targetById = new Map(telemetry.targets.map((t) => [t.id, t]));
  const ttks: number[] = [];
  const acqTimes: number[] = [];
  for (const tgt of telemetry.targets) {
    if (tgt.outcome === 'hit' && tgt.endTimeMs !== null) {
      const ttk = Math.max(1, tgt.endTimeMs - tgt.spawnTimeMs);
      ttks.push(ttk);
    }
    if (tgt.firstAcquisitionMs !== null && tgt.variant !== 'decoy') {
      acqTimes.push(Math.max(1, tgt.firstAcquisitionMs - tgt.spawnTimeMs));
    }
  }

  const medianTtkVal =
    ttks.length >= ANALYTICS_CONFIG.MIN_SAMPLES_UNIVERSAL_TTK ? median(ttks) : null;
  const meanTtkVal =
    ttks.length >= ANALYTICS_CONFIG.MIN_SAMPLES_UNIVERSAL_TTK ? mean(ttks) : null;

  // Inter-hit intervals & CV
  const hitIntervals: number[] = [];
  for (let i = 1; i < hitShots.length; i++) {
    hitIntervals.push(Math.max(1, hitShots[i].tMs - hitShots[i - 1].tMs));
  }
  const medianHitIntervalVal =
    hitIntervals.length >= ANALYTICS_CONFIG.MIN_SAMPLES_SPLITS_CV
      ? median(hitIntervals)
      : null;

  let interHitCv: number | null = null;
  if (hitIntervals.length >= ANALYTICS_CONFIG.MIN_SAMPLES_SPLITS_CV) {
    const m = mean(hitIntervals);
    const s = stdDev(hitIntervals);
    if (m && m > 0 && s !== null) {
      interHitCv = Number((s / m).toFixed(3));
    }
  }

  const timeToFirstShotMs =
    shots.length > 0 ? Math.round(shots[0].tMs) : null;

  // Quadrants for misses
  const missesByQuadrant: QuadrantMissCounts = { tl: 0, tr: 0, bl: 0, br: 0 };
  for (const ms of missShots) {
    if (ms.ndcX < 0 && ms.ndcY >= 0) missesByQuadrant.tl++;
    else if (ms.ndcX >= 0 && ms.ndcY >= 0) missesByQuadrant.tr++;
    else if (ms.ndcX < 0 && ms.ndcY < 0) missesByQuadrant.bl++;
    else missesByQuadrant.br++;
  }

  // Precision: center offset & dispersion
  const centerOffsets = hitShots
    .map((s) => s.offsetNormByRadius)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  let meanCenterOffsetPct: number | null = null;
  let centerHitRatePct: number | null = null;
  if (centerOffsets.length >= ANALYTICS_CONFIG.MIN_SAMPLES_PRECISION_OFFSET) {
    const avgOff = mean(centerOffsets) ?? 0;
    meanCenterOffsetPct = Number((avgOff * 100).toFixed(1));
    const coreCount = centerOffsets.filter(
      (o) => o <= ANALYTICS_CONFIG.CENTER_HIT_RADIUS_FRACTION
    ).length;
    centerHitRatePct = Number(((coreCount / centerOffsets.length) * 100).toFixed(1));
  }

  let shotDispersionNdc: number | null = null;
  if (shots.length >= ANALYTICS_CONFIG.MIN_SAMPLES_PRECISION_OFFSET) {
    const sx = stdDev(shots.map((s) => s.ndcX)) ?? 0;
    const sy = stdDev(shots.map((s) => s.ndcY)) ?? 0;
    shotDispersionNdc = Number(Math.hypot(sx, sy).toFixed(4));
  }

  // Movement: reaction onset, overshoot/undershoot, path efficiency, reversals, smoothness
  const moveReactions: number[] = [];
  const pathEfficiencies: number[] = [];
  const overshootMags: number[] = [];
  let overflickCount = 0;
  let underflickCount = 0;
  let classifiedFlicks = 0;
  let totalReversals = 0;

  if (cursorPts.length >= 4 && !input.isTracking) {
    let cursorScanIdx = 0;

    for (let hIdx = 0; hIdx < hitShots.length; hIdx++) {
      const hs = hitShots[hIdx];
      const tgt = hs.targetId ? targetById.get(hs.targetId) : undefined;
      if (!tgt) continue;

      const windowStart =
        hIdx === 0
          ? tgt.spawnTimeMs
          : Math.max(tgt.spawnTimeMs, hitShots[hIdx - 1].tMs);
      const startIdx = findCursorAtOrAfter(cursorPts, windowStart, cursorScanIdx);
      const endIdx = findCursorAtOrAfter(cursorPts, hs.tMs, startIdx);
      cursorScanIdx = Math.min(cursorPts.length - 1, endIdx);

      // 1) Intentional movement reaction onset (spawn -> directed velocity burst)
      const spawnIdx = findCursorAtOrAfter(cursorPts, tgt.spawnTimeMs);
      for (let k = Math.max(1, spawnIdx); k < Math.min(cursorPts.length, endIdx + 1); k++) {
        const dtS = (cursorPts[k].tMs - cursorPts[k - 1].tMs) / 1000;
        if (dtS <= 0.002) continue;
        const dx = cursorPts[k].x - cursorPts[k - 1].x;
        const dy = cursorPts[k].y - cursorPts[k - 1].y;
        const step = Math.hypot(dx, dy);
        const speed = step / dtS;
        if (
          speed >= ANALYTICS_CONFIG.MOVEMENT_REACTION_VEL_NDC_PER_SEC &&
          cursorPts[k].tMs - tgt.spawnTimeMs >= ANALYTICS_CONFIG.MOVEMENT_REACTION_MIN_DT_MS
        ) {
          const tx = tgt.spawnNdc[0] - cursorPts[k - 1].x;
          const ty = tgt.spawnNdc[1] - cursorPts[k - 1].y;
          const tDist = Math.hypot(tx, ty);
          if (tDist > 0.005) {
            const cosSim = (dx * tx + dy * ty) / (step * tDist);
            if (cosSim >= ANALYTICS_CONFIG.MOVEMENT_REACTION_DIR_COS) {
              moveReactions.push(Math.max(1, cursorPts[k].tMs - tgt.spawnTimeMs));
              break;
            }
          }
        }
      }

      // 2) Path efficiency, direction reversals & peak cursor overflick during kill window
      let trajClassified = false;
      if (endIdx > startIdx + 1 && startIdx < cursorPts.length) {
        const pStart = cursorPts[startIdx];
        const pEnd = cursorPts[Math.min(cursorPts.length - 1, endIdx)];
        const straight = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y);
        let traveled = 0;
        let prevDx = 0;
        let prevDy = 0;

        const targetCx = hs.targetCenterNdc?.[0] ?? tgt.spawnNdc[0];
        const targetCy = hs.targetCenterNdc?.[1] ?? tgt.spawnNdc[1];
        const ax = hs.prevAnchorNdc?.[0] ?? pStart.x;
        const ay = hs.prevAnchorNdc?.[1] ?? pStart.y;
        const mx = targetCx - ax;
        const my = targetCy - ay;
        const mLen = Math.hypot(mx, my);
        let maxOvershootAlongAxis = -Infinity;

        for (let k = startIdx + 1; k <= Math.min(cursorPts.length - 1, endIdx); k++) {
          const dx = cursorPts[k].x - cursorPts[k - 1].x;
          const dy = cursorPts[k].y - cursorPts[k - 1].y;
          traveled += Math.hypot(dx, dy);
          if (Math.abs(dx) > ANALYTICS_CONFIG.DIRECTION_REVERSAL_MIN_STEP_NDC) {
            if (prevDx !== 0 && Math.sign(dx) !== Math.sign(prevDx)) totalReversals++;
            prevDx = dx;
          }
          if (Math.abs(dy) > ANALYTICS_CONFIG.DIRECTION_REVERSAL_MIN_STEP_NDC) {
            if (prevDy !== 0 && Math.sign(dy) !== Math.sign(prevDy)) totalReversals++;
            prevDy = dy;
          }
          if (mLen >= 0.04) {
            const proj =
              ((cursorPts[k].x - targetCx) * mx + (cursorPts[k].y - targetCy) * my) / mLen;
            if (proj > maxOvershootAlongAxis) maxOvershootAlongAxis = proj;
          }
        }

        if (mLen >= 0.04) {
          trajClassified = true;
          classifiedFlicks++;
          const clickProj =
            ((hs.ndcX - targetCx) * mx + (hs.ndcY - targetCy) * my) / mLen;
          if (maxOvershootAlongAxis > ANALYTICS_CONFIG.OVERFLICK_DOT_MIN_NDC) {
            overflickCount++;
            overshootMags.push(maxOvershootAlongAxis);
          } else if (clickProj < -ANALYTICS_CONFIG.OVERFLICK_DOT_MIN_NDC) {
            underflickCount++;
          }
        }

        if (traveled > 0.02) {
          pathEfficiencies.push(Math.min(1, straight / traveled));
        }
      }

      if (!trajClassified && hs.prevAnchorNdc && hs.targetCenterNdc) {
        const mx = hs.targetCenterNdc[0] - hs.prevAnchorNdc[0];
        const my = hs.targetCenterNdc[1] - hs.prevAnchorNdc[1];
        const mLen = Math.hypot(mx, my);
        if (mLen >= 0.04) {
          const proj =
            ((hs.ndcX - hs.targetCenterNdc[0]) * mx +
              (hs.ndcY - hs.targetCenterNdc[1]) * my) /
            mLen;
          classifiedFlicks++;
          if (proj > ANALYTICS_CONFIG.OVERFLICK_DOT_MIN_NDC) {
            overflickCount++;
            overshootMags.push(proj);
          } else if (proj < -ANALYTICS_CONFIG.OVERFLICK_DOT_MIN_NDC) {
            underflickCount++;
          }
        }
      }
    }
  }

  // Classify miss shots via endpoint overshoot/undershoot too
  for (const s of missShots) {
    if (!s.prevAnchorNdc || !s.targetCenterNdc) continue;
    const mx = s.targetCenterNdc[0] - s.prevAnchorNdc[0];
    const my = s.targetCenterNdc[1] - s.prevAnchorNdc[1];
    const mLen = Math.hypot(mx, my);
    if (mLen < 0.04) continue;
    const ex = s.ndcX - s.targetCenterNdc[0];
    const ey = s.ndcY - s.targetCenterNdc[1];
    const proj = (ex * mx + ey * my) / mLen;
    classifiedFlicks++;
    if (proj > ANALYTICS_CONFIG.OVERFLICK_DOT_MIN_NDC) {
      overflickCount++;
      overshootMags.push(proj);
    } else if (proj < -ANALYTICS_CONFIG.OVERFLICK_DOT_MIN_NDC) {
      underflickCount++;
    }
  }

  // Jerk smoothness score (0..100) across active cursor trajectory
  let jerkSmoothnessScore: number | null = null;
  if (cursorPts.length >= ANALYTICS_CONFIG.MIN_SAMPLES_TRACKING_SAMPLES) {
    let jerkSum = 0;
    let jerkSamples = 0;
    for (let i = 2; i < cursorPts.length; i++) {
      const dt1 = Math.max(0.004, (cursorPts[i - 1].tMs - cursorPts[i - 2].tMs) / 1000);
      const dt2 = Math.max(0.004, (cursorPts[i].tMs - cursorPts[i - 1].tMs) / 1000);
      if (dt1 > 0.06 || dt2 > 0.06) continue;
      const vx1 = (cursorPts[i - 1].x - cursorPts[i - 2].x) / dt1;
      const vy1 = (cursorPts[i - 1].y - cursorPts[i - 2].y) / dt1;
      const vx2 = (cursorPts[i].x - cursorPts[i - 1].x) / dt2;
      const vy2 = (cursorPts[i].y - cursorPts[i - 1].y) / dt2;
      const ax = (vx2 - vx1) / ((dt1 + dt2) * 0.5);
      const ay = (vy2 - vy1) / ((dt1 + dt2) * 0.5);
      jerkSum += Math.hypot(ax, ay);
      jerkSamples++;
    }
    if (jerkSamples >= 10) {
      const meanAccel = jerkSum / jerkSamples;
      jerkSmoothnessScore = Math.max(0, Math.min(100, Math.round(100 * Math.exp(-meanAccel / 22))));
    }
  }

  // Consistency & Endurance: Split thirds & 5-second pace buckets
  const durationCeil = Math.max(5, Math.ceil(activeSec));
  const numBuckets = Math.max(1, Math.ceil(durationCeil / 5));
  const paceBuckets5s: PaceBucket5s[] = [];
  for (let b = 0; b < numBuckets; b++) {
    const startSec = b * 5;
    const endSec = Math.min(durationCeil, startSec + 5);
    const span = Math.max(1, endSec - startSec);
    const startMs = startSec * 1000;
    const endMs = endSec * 1000;
    const bShots = shots.filter((s) => s.tMs >= startMs && s.tMs < endMs);
    const bHits = bShots.filter((s) => s.hit && !s.decoyHit && !s.wrongSelection).length;
    paceBuckets5s.push({
      bucketIndex: b,
      startSec,
      endSec,
      hits: bHits,
      shots: bShots.length,
      hitsPerSec: Number((bHits / span).toFixed(2)),
      accuracyPct:
        bShots.length > 0 ? Number(((bHits / bShots.length) * 100).toFixed(1)) : null,
    });
  }

  let firstVsLastThirdPaceDeltaPct: number | null = null;
  let firstVsLastThirdAccDeltaPct: number | null = null;
  if (shots.length >= ANALYTICS_CONFIG.MIN_SAMPLES_ENDURANCE_THIRDS && activeSec >= 9) {
    const thirdMs = (activeSec * 1000) / 3;
    const firstThird = shots.filter((s) => s.tMs <= thirdMs);
    const lastThird = shots.filter((s) => s.tMs >= thirdMs * 2);
    if (firstThird.length >= 2 && lastThird.length >= 2) {
      const fHits = firstThird.filter((s) => s.hit).length;
      const lHits = lastThird.filter((s) => s.hit).length;
      const fRate = fHits / (thirdMs / 1000);
      const lRate = lHits / (thirdMs / 1000);
      if (fRate > 0) {
        firstVsLastThirdPaceDeltaPct = Number((((lRate - fRate) / fRate) * 100).toFixed(1));
      }
      const fAcc = (fHits / firstThird.length) * 100;
      const lAcc = (lHits / lastThird.length) * 100;
      firstVsLastThirdAccDeltaPct = Number((lAcc - fAcc).toFixed(1));
    }
  }

  // Tracking metrics
  let onTargetPct: number | null = null;
  let meanErrorNdc: number | null = null;
  let leadLagBias: number | null = null;
  let reacquisitionTimeMs: number | null = null;
  let correctionFreqHz: number | null = null;

  if (
    input.isTracking &&
    telemetry.trackingSamples.length >= ANALYTICS_CONFIG.MIN_SAMPLES_TRACKING_SAMPLES
  ) {
    const samples = telemetry.trackingSamples;
    onTargetPct = accuracyPct;
    const errs = samples.map((s) => s.errorNdc);
    const errMean = mean(errs);
    meanErrorNdc = errMean !== null ? Number(errMean.toFixed(4)) : null;

    const leadDots: number[] = [];
    const reacqDurations: number[] = [];
    let lostStartMs: number | null = null;
    let wasAligned = samples[0].aligned;
    let errSignFlips = 0;

    for (let i = 1; i < samples.length; i++) {
      const s = samples[i];
      const vLen = Math.hypot(s.targetVelNdc[0], s.targetVelNdc[1]);
      if (vLen > 0.02) {
        leadDots.push(
          (s.errVec[0] * s.targetVelNdc[0] + s.errVec[1] * s.targetVelNdc[1]) / vLen
        );
      }
      if (wasAligned && !s.aligned) {
        lostStartMs = s.tMs;
      } else if (!wasAligned && s.aligned && lostStartMs !== null) {
        reacqDurations.push(s.tMs - lostStartMs);
        lostStartMs = null;
      }
      wasAligned = s.aligned;

      if (
        Math.sign(s.errVec[0]) !== 0 &&
        Math.sign(samples[i - 1].errVec[0]) !== 0 &&
        Math.sign(s.errVec[0]) !== Math.sign(samples[i - 1].errVec[0])
      ) {
        errSignFlips++;
      }
    }

    const leadAvg = mean(leadDots);
    leadLagBias = leadAvg !== null ? Number(leadAvg.toFixed(4)) : null;
    const reacqMed = median(reacqDurations);
    reacquisitionTimeMs = reacqMed !== null ? Math.round(reacqMed) : null;
    correctionFreqHz = Number((errSignFlips / activeSec).toFixed(2));
  }

  // Switching metrics (actual hit-to-hit travel distances + transfer timing)
  let switchTimeMs: number | null = null;
  let firstShotSwitchAccPct: number | null = null;
  let wastedShotsPerSwitch: number | null = null;
  let meanSwitchDistNdc: number | null = null;
  let shortSwitchSharePct: number | null = null;
  let longSwitchSharePct: number | null = null;

  if (input.category === 'switching') {
    const killedTargets = telemetry.targets
      .filter((t) => t.outcome === 'hit' && t.endTimeMs !== null)
      .sort((a, b) => (a.endTimeMs ?? 0) - (b.endTimeMs ?? 0));

    if (killedTargets.length >= ANALYTICS_CONFIG.MIN_SAMPLES_SWITCH_TRANSITIONS) {
      const killIntervals: number[] = [];
      const travelDists: number[] = [];
      let shortCount = 0;
      let longCount = 0;

      const getEndNdc = (t: (typeof killedTargets)[number]): [number, number] => {
        if (t.pathNdc.length > 0) {
          const last = t.pathNdc[t.pathNdc.length - 1];
          return [last[1], last[2]];
        }
        return t.spawnNdc;
      };

      for (let i = 1; i < killedTargets.length; i++) {
        const prev = killedTargets[i - 1];
        const cur = killedTargets[i];
        if (cur.endTimeMs !== null && prev.endTimeMs !== null) {
          killIntervals.push(Math.max(1, cur.endTimeMs - prev.endTimeMs));
        }
        const pNdc = getEndNdc(prev);
        const cNdc = getEndNdc(cur);
        const dist = Math.hypot(cNdc[0] - pNdc[0], cNdc[1] - pNdc[1]);
        travelDists.push(dist);
        if (dist < 0.55) shortCount++;
        else longCount++;
      }

      if (switchTimeMs === null && killIntervals.length > 0) {
        switchTimeMs = Math.round(median(killIntervals) ?? 0);
      }
      const distAvg = mean(travelDists);
      if (distAvg !== null) {
        meanSwitchDistNdc = Number(distAvg.toFixed(4));
        shortSwitchSharePct = Number(((shortCount / travelDists.length) * 100).toFixed(1));
        longSwitchSharePct = Number(((longCount / travelDists.length) * 100).toFixed(1));
      }
    }

    if (hitShots.length >= ANALYTICS_CONFIG.MIN_SAMPLES_SWITCH_TRANSITIONS) {
      switchTimeMs = medianHitIntervalVal !== null ? Math.round(medianHitIntervalVal) : switchTimeMs;
      let cleanFirst = 0;
      let totalWasted = 0;
      let switchCount = 0;
      for (let i = 1; i < hitShots.length; i++) {
        switchCount++;
        const prevT = hitShots[i - 1].tMs;
        const curT = hitShots[i].tMs;
        const inBetweenMisses = shots.filter(
          (s) => !s.hit && s.tMs > prevT && s.tMs < curT
        ).length;
        if (inBetweenMisses === 0) cleanFirst++;
        totalWasted += inBetweenMisses;
      }
      if (switchCount > 0) {
        firstShotSwitchAccPct = Number(((cleanFirst / switchCount) * 100).toFixed(1));
        wastedShotsPerSwitch = Number((totalWasted / switchCount).toFixed(2));
      }
    }
  }

  // Reaction distribution
  const reactionMedianMs =
    input.category === 'reaction' && ttks.length >= ANALYTICS_CONFIG.MIN_SAMPLES_REACTION_DIST
      ? Math.round(median(ttks) ?? 0)
      : null;
  const reactionIqrMs =
    input.category === 'reaction' && ttks.length >= 4 ? Math.round(iqr(ttks) ?? 0) : null;
  const anticipationCount = ttks.filter(
    (t) => t < ANALYTICS_CONFIG.ANTICIPATION_MIN_MS
  ).length;
  const lapseCount =
    ttks.filter((t) => t > ANALYTICS_CONFIG.REACTION_LAPSE_MS).length +
    telemetry.targets.filter((t) => t.outcome === 'expired').length;

  // Survival pressure metrics
  let accuracyUnderPressurePct: number | null = null;
  if (input.category === 'survival') {
    const highPressureShots = shots.filter((s) => (s.pressureRatio ?? 0) >= 0.5);
    if (highPressureShots.length >= 2) {
      const hpHits = highPressureShots.filter((s) => s.hit).length;
      accuracyUnderPressurePct = Number(
        ((hpHits / highPressureShots.length) * 100).toFixed(1)
      );
    }
  }

  const acqMed =
    acqTimes.length >= ANALYTICS_CONFIG.MIN_SAMPLES_MOVEMENT_FLICK
      ? median(acqTimes)
      : null;
  const moveReactMed =
    moveReactions.length >= ANALYTICS_CONFIG.MIN_SAMPLES_MOVEMENT_FLICK
      ? median(moveReactions)
      : null;
  const pathEffMed =
    pathEfficiencies.length >= ANALYTICS_CONFIG.MIN_SAMPLES_MOVEMENT_FLICK
      ? median(pathEfficiencies)
      : null;
  const meanOvershoot =
    overshootMags.length > 0 ? mean(overshootMags) : null;

  return {
    metricsVersion: ANALYTICS_CONFIG.METRICS_VERSION,
    score: Math.round(input.score),
    hits: input.hits,
    shots: totalShots,
    accuracyPct,
    hitsPerSec,
    killsPerMin,
    scorePerMin,
    medianTtkMs: medianTtkVal !== null ? Math.round(medianTtkVal) : null,
    meanTtkMs: meanTtkVal !== null ? Math.round(meanTtkVal) : null,
    medianHitIntervalMs: medianHitIntervalVal !== null ? Math.round(medianHitIntervalVal) : null,
    timeToFirstShotMs,
    bestStreak: input.bestStreak,
    missesByQuadrant,

    meanCenterOffsetPct,
    centerHitRatePct,
    shotDispersionNdc,

    reactionTimeMs: moveReactMed !== null ? Math.round(moveReactMed) : null,
    acquisitionTimeMs: acqMed !== null ? Math.round(acqMed) : null,
    overflickRatePct:
      classifiedFlicks >= ANALYTICS_CONFIG.MIN_SAMPLES_MOVEMENT_FLICK
        ? Number(((overflickCount / classifiedFlicks) * 100).toFixed(1))
        : null,
    underflickRatePct:
      classifiedFlicks >= ANALYTICS_CONFIG.MIN_SAMPLES_MOVEMENT_FLICK
        ? Number(((underflickCount / classifiedFlicks) * 100).toFixed(1))
        : null,
    meanOvershootMag: meanOvershoot !== null ? Number(meanOvershoot.toFixed(4)) : null,
    pathEfficiency: pathEffMed !== null ? Number((pathEffMed * 100).toFixed(1)) : null,
    directionReversalsPerKill:
      hitShots.length >= ANALYTICS_CONFIG.MIN_SAMPLES_MOVEMENT_FLICK
        ? Number((totalReversals / hitShots.length).toFixed(2))
        : null,
    jerkSmoothnessScore,

    interHitCv,
    firstVsLastThirdPaceDeltaPct,
    firstVsLastThirdAccDeltaPct,
    paceBuckets5s,

    onTargetPct,
    meanErrorNdc,
    leadLagBias,
    reacquisitionTimeMs,
    correctionFreqHz,

    switchTimeMs,
    firstShotSwitchAccPct,
    wastedShotsPerSwitch,
    meanSwitchDistNdc,
    shortSwitchSharePct,
    longSwitchSharePct,

    reactionMedianMs,
    reactionIqrMs,
    anticipationCount,
    lapseCount,

    survivalSec: input.category === 'survival' ? Number(activeSec.toFixed(1)) : null,
    accuracyUnderPressurePct,
  };
}
