import { ANALYTICS_CONFIG } from '../../config/analyticsConfig';
import type { SessionResult } from '../../types';
import { computeRatingFromSession } from '../rating/thresholds';
import { getComparabilityKey } from '../rating/skillProfile';

export type BaselineConfidence = 'insufficient' | 'low' | 'high';
export type TrendDirection = 'improving' | 'flat' | 'declining' | 'insufficient';
export type BaselineWindow = '7d' | '30d' | 'all';
export type BaselineMetricKey = 'score' | 'rating' | 'accuracy' | 'hitsPerSec' | 'medianTtkMs';

export interface MetricBaselineSummary {
  median: number | null;
  q1: number | null;
  q3: number | null;
  best: number | null;
  latest: number | null;
  sampleCount: number;
}

export interface ComparableConfigMeta {
  comparabilityKey: string;
  mode: SessionResult['config']['mode'];
  duration: number;
  targetShape: SessionResult['config']['targetShape'];
  diameterMm: number;
  difficulty: string;
  scoringVersion: number;
  totalRuns: number;
  validRuns: number;
  latestCreatedAt: string;
}

export interface BaselineTrendPoint {
  sessionId: string;
  createdAt: string;
  score: number;
  rating: number;
  accuracy: number;
  hitsPerSec: number;
  medianTtkMs: number | null;
  isPb: boolean;
  isLegacyTelemetry: boolean;
}

export interface RollingBaselineResult {
  comparabilityKey: string;
  window: BaselineWindow;
  totalRunsInWindow: number;
  excludedInterruptedCount: number;
  confidence: BaselineConfidence;
  confidenceLabel: string;
  trendDirection: TrendDirection;
  trendDeltaPct: number | null;
  score: MetricBaselineSummary;
  rating: MetricBaselineSummary;
  accuracy: MetricBaselineSummary;
  hitsPerSec: MetricBaselineSummary;
  medianTtkMs: MetricBaselineSummary;
  reactionTimeMs: MetricBaselineSummary;
  meanCenterOffsetPct: MetricBaselineSummary;
  onTargetPct: MetricBaselineSummary;
  points: BaselineTrendPoint[];
}

export interface SessionMetricDiffRow {
  id: string;
  label: string;
  unit: string;
  higherIsBetter: boolean;
  valA: number | null;
  valB: number | null;
  delta: number | null;
  deltaPct: number | null;
  status: 'improved' | 'regressed' | 'neutral' | 'unavailable';
}

export interface SessionComparisonResult {
  runA: SessionResult;
  runB: SessionResult;
  sameComparabilityKey: boolean;
  configDifferences: string[];
  rows: SessionMetricDiffRow[];
}

function resolveDiameterMm(s: SessionResult): number {
  const c = s.config;
  if (c.targetSize === 'custom') return c.customSizeMm;
  if (c.targetSize === 'small') return 60;
  if (c.targetSize === 'large') return 200;
  return 120;
}

function getEffectiveRating(s: SessionResult): number {
  return computeRatingFromSession(s).rating;
}

function getEffectiveHitsPerSec(s: SessionResult): number {
  if (s.computedMetrics && Number.isFinite(s.computedMetrics.hitsPerSec)) {
    return s.computedMetrics.hitsPerSec;
  }
  return Number((s.hits / Math.max(1, s.config.duration)).toFixed(2));
}

function getEffectiveMedianTtk(s: SessionResult): number | null {
  if (s.computedMetrics?.medianTtkMs !== null && s.computedMetrics?.medianTtkMs !== undefined) {
    return s.computedMetrics.medianTtkMs;
  }
  return s.avgReactionTimeMs > 0 ? s.avgReactionTimeMs : null;
}

function quantileStats(
  vals: number[],
  higherIsBetter: boolean
): MetricBaselineSummary {
  const clean = vals.filter((v) => Number.isFinite(v));
  if (clean.length === 0) {
    return {
      median: null,
      q1: null,
      q3: null,
      best: null,
      latest: null,
      sampleCount: 0,
    };
  }
  const sorted = [...clean].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const q1 = sorted[Math.floor((sorted.length - 1) * 0.25)];
  const q3 = sorted[Math.floor((sorted.length - 1) * 0.75)];
  const best = higherIsBetter ? sorted[sorted.length - 1] : sorted[0];
  return {
    median: Number(median.toFixed(2)),
    q1: Number(q1.toFixed(2)),
    q3: Number(q3.toFixed(2)),
    best: Number(best.toFixed(2)),
    latest: Number(clean[clean.length - 1].toFixed(2)),
    sampleCount: clean.length,
  };
}

export function classifyBaselineConfidence(validCount: number): {
  confidence: BaselineConfidence;
  label: string;
} {
  if (validCount < ANALYTICS_CONFIG.BASELINE_MIN_SESSIONS_LOW_CONF) {
    return {
      confidence: 'insufficient',
      label: `Need ${ANALYTICS_CONFIG.BASELINE_MIN_SESSIONS_LOW_CONF}+ comparable runs (${validCount}/${ANALYTICS_CONFIG.BASELINE_MIN_SESSIONS_LOW_CONF})`,
    };
  }
  if (validCount < ANALYTICS_CONFIG.BASELINE_MIN_SESSIONS_HIGH_CONF) {
    return {
      confidence: 'low',
      label: `Developing baseline (${validCount} comparable runs)`,
    };
  }
  return {
    confidence: 'high',
    label: `High-confidence baseline (${validCount} comparable runs)`,
  };
}

export function filterSessionsByWindow(
  sessions: SessionResult[],
  window: BaselineWindow,
  nowMs: number = Date.now()
): SessionResult[] {
  if (window === 'all') return sessions;
  const days = window === '7d' ? 7 : 30;
  const cutoff = nowMs - days * 24 * 60 * 60 * 1000;
  return sessions.filter((s) => {
    const t = Date.parse(s.createdAt);
    return Number.isFinite(t) ? t >= cutoff : true;
  });
}

/**
 * Enumerates unique comparable configurations present in history, sorted by
 * number of valid runs descending then latest timestamp descending.
 */
export function listComparableConfigs(sessions: SessionResult[]): ComparableConfigMeta[] {
  const map = new Map<string, ComparableConfigMeta>();

  for (const s of sessions) {
    const key = getComparabilityKey(s);
    const existing = map.get(key);
    const isValid = !s.interrupted;
    if (!existing) {
      map.set(key, {
        comparabilityKey: key,
        mode: s.config.mode,
        duration: s.config.duration,
        targetShape: s.config.targetShape,
        diameterMm: resolveDiameterMm(s),
        difficulty: s.difficulty ?? s.config.difficulty ?? 'standard',
        scoringVersion: s.scoringVersion ?? 1,
        totalRuns: 1,
        validRuns: isValid ? 1 : 0,
        latestCreatedAt: s.createdAt,
      });
    } else {
      existing.totalRuns += 1;
      if (isValid) existing.validRuns += 1;
      if (Date.parse(s.createdAt) > Date.parse(existing.latestCreatedAt)) {
        existing.latestCreatedAt = s.createdAt;
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.validRuns !== a.validRuns) return b.validRuns - a.validRuns;
    return Date.parse(b.latestCreatedAt) - Date.parse(a.latestCreatedAt);
  });
}

/**
 * Computes strictly comparable rolling baselines (matching mode, duration,
 * target shape, diameter, and difficulty preset) while excluding interrupted runs.
 */
export function computeRollingBaseline(
  sessions: SessionResult[],
  comparabilityKey: string,
  options?: { window?: BaselineWindow; nowMs?: number }
): RollingBaselineResult {
  const window = options?.window ?? '30d';
  const nowMs = options?.nowMs ?? Date.now();
  const inWindow = filterSessionsByWindow(sessions, window, nowMs).filter(
    (s) => getComparabilityKey(s) === comparabilityKey
  );

  const validChronological = inWindow
    .filter((s) => !s.interrupted)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  const excludedInterruptedCount = inWindow.length - validChronological.length;
  const conf = classifyBaselineConfidence(validChronological.length);

  const scores = validChronological.map((s) => s.score);
  const ratings = validChronological.map(getEffectiveRating);
  const accuracies = validChronological.map((s) => s.accuracy);
  const hpsList = validChronological.map(getEffectiveHitsPerSec);
  const ttks = validChronological
    .map(getEffectiveMedianTtk)
    .filter((v): v is number => v !== null);
  const reactions = validChronological
    .map((s) => s.computedMetrics?.reactionTimeMs ?? null)
    .filter((v): v is number => v !== null);
  const offsets = validChronological
    .map((s) => s.computedMetrics?.meanCenterOffsetPct ?? null)
    .filter((v): v is number => v !== null);
  const onTargets = validChronological
    .map((s) => s.computedMetrics?.onTargetPct ?? null)
    .filter((v): v is number => v !== null);

  // Trend: compare recent half median vs earlier half median when >= MIN_SAMPLES
  let trendDirection: TrendDirection = 'insufficient';
  let trendDeltaPct: number | null = null;
  if (validChronological.length >= 4) {
    const mid = Math.floor(validChronological.length / 2);
    const earlyMed = quantileStats(scores.slice(0, mid), true).median ?? 0;
    const recentMed = quantileStats(scores.slice(mid), true).median ?? 0;
    if (earlyMed > 0) {
      trendDeltaPct = Number((((recentMed - earlyMed) / earlyMed) * 100).toFixed(1));
      if (trendDeltaPct >= ANALYTICS_CONFIG.SIGNIFICANT_DELTA_MIN_PCT) {
        trendDirection = 'improving';
      } else if (trendDeltaPct <= -ANALYTICS_CONFIG.SIGNIFICANT_DELTA_MIN_PCT) {
        trendDirection = 'declining';
      } else {
        trendDirection = 'flat';
      }
    }
  }

  let runningMax = -Infinity;
  const points: BaselineTrendPoint[] = validChronological.map((s) => {
    const isPb = s.score > 0 && s.score >= runningMax;
    if (s.score > runningMax) runningMax = s.score;
    return {
      sessionId: s.id,
      createdAt: s.createdAt,
      score: s.score,
      rating: getEffectiveRating(s),
      accuracy: s.accuracy,
      hitsPerSec: getEffectiveHitsPerSec(s),
      medianTtkMs: getEffectiveMedianTtk(s),
      isPb,
      isLegacyTelemetry: !s.computedMetrics,
    };
  });

  return {
    comparabilityKey,
    window,
    totalRunsInWindow: validChronological.length,
    excludedInterruptedCount,
    confidence: conf.confidence,
    confidenceLabel: conf.label,
    trendDirection,
    trendDeltaPct,
    score: quantileStats(scores, true),
    rating: quantileStats(ratings, true),
    accuracy: quantileStats(accuracies, true),
    hitsPerSec: quantileStats(hpsList, true),
    medianTtkMs: quantileStats(ttks, false),
    reactionTimeMs: quantileStats(reactions, false),
    meanCenterOffsetPct: quantileStats(offsets, false),
    onTargetPct: quantileStats(onTargets, true),
    points,
  };
}

/**
 * Compares Run A (target/newer) against Run B (baseline/older) across shared and
 * telemetry metrics, flagging any comparability configuration differences explicitly.
 */
export function compareTwoSessions(
  runA: SessionResult,
  runB: SessionResult
): SessionComparisonResult {
  const keyA = getComparabilityKey(runA);
  const keyB = getComparabilityKey(runB);
  const sameComparabilityKey = keyA === keyB;

  const configDifferences: string[] = [];
  if (runA.config.mode !== runB.config.mode) {
    configDifferences.push(`Mode differs: ${runA.config.mode} vs ${runB.config.mode}`);
  }
  if (runA.config.duration !== runB.config.duration) {
    configDifferences.push(`Duration differs: ${runA.config.duration}s vs ${runB.config.duration}s`);
  }
  const dA = resolveDiameterMm(runA);
  const dB = resolveDiameterMm(runB);
  if (dA !== dB) {
    configDifferences.push(`Target diameter differs: ${dA}mm vs ${dB}mm`);
  }
  if (runA.config.targetShape !== runB.config.targetShape) {
    configDifferences.push(
      `Shape differs: ${runA.config.targetShape} vs ${runB.config.targetShape}`
    );
  }
  const diffA = runA.difficulty ?? runA.config.difficulty ?? 'standard';
  const diffB = runB.difficulty ?? runB.config.difficulty ?? 'standard';
  if (diffA !== diffB) {
    configDifferences.push(`Difficulty differs: ${diffA} vs ${diffB}`);
  }
  const svA = runA.scoringVersion ?? 1;
  const svB = runB.scoringVersion ?? 1;
  if (svA !== svB) {
    configDifferences.push(`Scoring version differs: v${svA} vs v${svB} (raw score curves changed)`);
  }

  const buildRow = (
    id: string,
    label: string,
    unit: string,
    higherIsBetter: boolean,
    valA: number | null,
    valB: number | null,
    decimals = 1
  ): SessionMetricDiffRow => {
    if (
      valA === null ||
      valB === null ||
      !Number.isFinite(valA) ||
      !Number.isFinite(valB)
    ) {
      return {
        id,
        label,
        unit,
        higherIsBetter,
        valA,
        valB,
        delta: null,
        deltaPct: null,
        status: 'unavailable',
      };
    }

    const delta = Number((valA - valB).toFixed(decimals));
    const deltaPct = valB !== 0 ? Number((((valA - valB) / Math.abs(valB)) * 100).toFixed(1)) : null;
    let status: SessionMetricDiffRow['status'] = 'neutral';
    if (Math.abs(delta) > 0.001) {
      const better = higherIsBetter ? delta > 0 : delta < 0;
      status = better ? 'improved' : 'regressed';
    }

    return {
      id,
      label,
      unit,
      higherIsBetter,
      valA,
      valB,
      delta,
      deltaPct,
      status,
    };
  };

  const rows: SessionMetricDiffRow[] = [
    buildRow('score', 'Official Score', 'pts', true, runA.score, runB.score, 0),
    buildRow(
      'rating',
      'Mode Rating (Provisional)',
      '/100',
      true,
      getEffectiveRating(runA),
      getEffectiveRating(runB),
      0
    ),
    buildRow('accuracy', 'Accuracy', '%', true, runA.accuracy, runB.accuracy, 1),
    buildRow(
      'hitsPerSec',
      'Hits / Sec',
      'hits/s',
      true,
      getEffectiveHitsPerSec(runA),
      getEffectiveHitsPerSec(runB),
      2
    ),
    buildRow(
      'medianTtkMs',
      'Median TTK',
      'ms',
      false,
      getEffectiveMedianTtk(runA),
      getEffectiveMedianTtk(runB),
      0
    ),
    buildRow(
      'reactionTimeMs',
      'Move Reaction',
      'ms',
      false,
      runA.computedMetrics?.reactionTimeMs ?? null,
      runB.computedMetrics?.reactionTimeMs ?? null,
      0
    ),
    buildRow(
      'acquisitionTimeMs',
      'Acquisition Time',
      'ms',
      false,
      runA.computedMetrics?.acquisitionTimeMs ?? null,
      runB.computedMetrics?.acquisitionTimeMs ?? null,
      0
    ),
    buildRow(
      'meanCenterOffsetPct',
      'Center Offset',
      '% rad',
      false,
      runA.computedMetrics?.meanCenterOffsetPct ?? null,
      runB.computedMetrics?.meanCenterOffsetPct ?? null,
      1
    ),
    buildRow(
      'overflickRatePct',
      'Overflick Rate',
      '%',
      false,
      runA.computedMetrics?.overflickRatePct ?? null,
      runB.computedMetrics?.overflickRatePct ?? null,
      1
    ),
    buildRow(
      'interHitCv',
      'Split Consistency (CV)',
      '',
      false,
      runA.computedMetrics?.interHitCv ?? null,
      runB.computedMetrics?.interHitCv ?? null,
      3
    ),
    buildRow(
      'onTargetPct',
      'Tracking On-Target',
      '%',
      true,
      runA.computedMetrics?.onTargetPct ?? null,
      runB.computedMetrics?.onTargetPct ?? null,
      1
    ),
    buildRow(
      'firstShotSwitchAccPct',
      '1st-Shot Switch Acc',
      '%',
      true,
      runA.computedMetrics?.firstShotSwitchAccPct ?? null,
      runB.computedMetrics?.firstShotSwitchAccPct ?? null,
      1
    ),
  ];

  return {
    runA,
    runB,
    sameComparabilityKey,
    configDifferences,
    rows,
  };
}
