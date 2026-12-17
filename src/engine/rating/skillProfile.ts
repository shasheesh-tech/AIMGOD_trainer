import {
  ANALYTICS_CONFIG,
  MODE_SKILL_MATRIX,
  SKILL_AXIS_LABELS,
  SkillAxisId,
} from '../../config/analyticsConfig';
import type { SessionResult, ShootingMode } from '../../types';
import { computeRatingFromSession } from './thresholds';

export type AxisConfidence = 'none' | 'low' | 'developing' | 'reliable';

export interface SkillAxisScore {
  axis: SkillAxisId;
  label: string;
  short: string;
  rating: number; // 0..100
  contributingModes: number;
  sessionCount: number;
  confidence: AxisConfidence;
  hasData: boolean;
}

export interface SkillProfileResult {
  hasEnoughDataForOverall: boolean;
  overallRating: number | null;
  overallTier: string;
  overallReadinessHint: string;
  distinctModesCount: number;
  activeAxesCount: number;
  axes: SkillAxisScore[];
  weakestAxis: SkillAxisScore | null;
  strongestAxis: SkillAxisScore | null;
  sessionCountInWindow: number;
}

const AXIS_ORDER: SkillAxisId[] = [
  'precision',
  'speed',
  'reaction',
  'tracking',
  'switching',
  'consistency',
];

export function ratingToTierName(rating: number): string {
  if (rating >= 98) return 'Celestial';
  if (rating >= 88) return 'Master';
  if (rating >= 76) return 'Diamond';
  if (rating >= 63) return 'Platinum';
  if (rating >= 48) return 'Gold';
  if (rating >= 33) return 'Silver';
  if (rating >= 20) return 'Bronze';
  if (rating > 0) return 'Iron';
  return 'Unranked';
}

/**
 * Strictly matches comparability across mode, duration, shape, diameter,
 * difficulty preset, and scoringVersion (1 = legacy spawn-age, 2 = active interval).
 */
export function getComparabilityKey(result: SessionResult): string {
  const c = result.config;
  const diameter =
    c.targetSize === 'custom'
      ? c.customSizeMm
      : c.targetSize === 'small'
        ? 60
        : c.targetSize === 'large'
          ? 200
          : 120;
  const diff = result.difficulty ?? c.difficulty ?? 'standard';
  const sv = result.scoringVersion ?? 1;
  return `${c.mode}::${c.duration}::${c.targetShape}::${diameter}::${diff}::sv${sv}`;
}

/**
 * Computes personal percentile among the user's own comparable sessions ONLY
 * (never cross-mixing scoring_version v1 vs v2 or different durations).
 * Returns null when fewer than 2 comparable runs exist.
 */
export function computePersonalPercentile(
  current: SessionResult,
  history: SessionResult[]
): { percentile: number; comparableCount: number } | null {
  const key = getComparabilityKey(current);
  const comparable = history.filter(
    (r) => getComparabilityKey(r) === key && !r.interrupted
  );
  if (comparable.length < 2) return null;

  const belowOrEqual = comparable.filter((r) => r.score <= current.score).length;
  const percentile = Math.round((belowOrEqual / comparable.length) * 100);
  return {
    percentile: Math.min(100, Math.max(1, percentile)),
    comparableCount: comparable.length,
  };
}

function classifyAxisConfidence(modes: number, sessions: number): AxisConfidence {
  if (modes === 0 || sessions === 0) return 'none';
  if (modes >= ANALYTICS_CONFIG.SKILL_PROFILE_MIN_MODES_FOR_HARMONIC && sessions >= 4) {
    return 'reliable';
  }
  if (modes >= 2 || sessions >= 3) return 'developing';
  return 'low';
}

/**
 * Evaluates a user's 6-axis Skill Profile from rate-based difficulty-adjusted
 * ratings over the trailing 14-day window:
 * - Recomputes mode rating dynamically from stored metrics (version-agnostic).
 * - Never penalizes axes with no data.
 * - Uses Harmonic Mean only where enough modes exist (>= 2); otherwise uses a gentler blend.
 * - Requires >= 3 active axes and >= 4 distinct modes before reporting an Overall Aim Rating.
 */
export function computeSkillProfile(
  sessions: SessionResult[],
  nowMs: number = Date.now(),
  windowDays: number = ANALYTICS_CONFIG.RATING_WINDOW_DAYS
): SkillProfileResult {
  const cutoffMs = nowMs - windowDays * 24 * 60 * 60 * 1000;
  const recent = sessions.filter((s) => {
    if (s.interrupted) return false;
    const t = Date.parse(s.createdAt);
    return Number.isFinite(t) ? t >= cutoffMs : true;
  });

  const bestRatingByMode = new Map<ShootingMode, number>();
  const sessionsPerMode = new Map<ShootingMode, number>();

  for (const s of recent) {
    const rating = computeRatingFromSession(s).rating;
    const prev = bestRatingByMode.get(s.config.mode) ?? 0;
    if (rating > prev) {
      bestRatingByMode.set(s.config.mode, rating);
    }
    sessionsPerMode.set(s.config.mode, (sessionsPerMode.get(s.config.mode) ?? 0) + 1);
  }

  const axes: SkillAxisScore[] = AXIS_ORDER.map((axis) => {
    const meta = SKILL_AXIS_LABELS[axis];
    let weightSum = 0;
    let weightedArithSum = 0;
    let weightedRecipSum = 0;
    let modeCount = 0;
    let axisSessionCount = 0;

    for (const [mode, bestRating] of bestRatingByMode.entries()) {
      const w = MODE_SKILL_MATRIX[mode]?.[axis] ?? 0;
      if (w <= 0) continue;
      modeCount++;
      axisSessionCount += sessionsPerMode.get(mode) ?? 0;
      weightSum += w;
      weightedArithSum += w * bestRating;
      weightedRecipSum += w / Math.max(ANALYTICS_CONFIG.HARMONIC_FLOOR_RATING, bestRating);
    }

    const confidence = classifyAxisConfidence(modeCount, axisSessionCount);

    let rating = 0;
    if (modeCount > 0 && weightSum > 0) {
      const arith = weightedArithSum / weightSum;
      const harmonic = weightedRecipSum > 0 ? weightSum / weightedRecipSum : arith;
      // Harmonic only when >= SKILL_PROFILE_MIN_MODES_FOR_HARMONIC modes back the axis
      const blended =
        modeCount >= ANALYTICS_CONFIG.SKILL_PROFILE_MIN_MODES_FOR_HARMONIC
          ? harmonic
          : 0.7 * arith + 0.3 * harmonic;
      rating = Math.min(100, Math.max(0, Math.round(blended)));
    }

    return {
      axis,
      label: meta.label,
      short: meta.short,
      rating,
      contributingModes: modeCount,
      sessionCount: axisSessionCount,
      confidence,
      hasData: modeCount > 0,
    };
  });

  const activeAxes = axes.filter((a) => a.hasData && a.rating > 0);
  const distinctModesCount = bestRatingByMode.size;
  const activeAxesCount = activeAxes.length;

  const hasEnoughDataForOverall =
    activeAxesCount >= ANALYTICS_CONFIG.SKILL_PROFILE_MIN_AXES_FOR_OVERALL &&
    distinctModesCount >= ANALYTICS_CONFIG.SKILL_PROFILE_MIN_MODES_FOR_OVERALL;

  let overallRating: number | null = null;
  if (hasEnoughDataForOverall && activeAxes.length > 0) {
    const arith =
      activeAxes.reduce((acc, a) => acc + a.rating, 0) / activeAxes.length;
    const recipSum = activeAxes.reduce(
      (acc, a) => acc + 1 / Math.max(ANALYTICS_CONFIG.HARMONIC_FLOOR_RATING, a.rating),
      0
    );
    const harmonic = activeAxes.length / recipSum;
    const reliableCount = activeAxes.filter((a) => a.confidence === 'reliable').length;
    // Use Harmonic when majority of active axes are reliable; gentler 65/35 blend otherwise
    const rawOverall =
      reliableCount >= Math.ceil(activeAxes.length * 0.6)
        ? harmonic
        : 0.65 * arith + 0.35 * harmonic;
    overallRating = Math.min(100, Math.max(0, Math.round(rawOverall)));
  }

  const overallTier =
    overallRating !== null ? ratingToTierName(overallRating) : 'Not enough data yet';

  const overallReadinessHint = hasEnoughDataForOverall
    ? `${distinctModesCount} modes • ${activeAxesCount}/6 axes active`
    : `${distinctModesCount}/${ANALYTICS_CONFIG.SKILL_PROFILE_MIN_MODES_FOR_OVERALL} modes • ${activeAxesCount}/${ANALYTICS_CONFIG.SKILL_PROFILE_MIN_AXES_FOR_OVERALL} axes needed`;

  const sortedActive = [...activeAxes].sort((a, b) => a.rating - b.rating);

  return {
    hasEnoughDataForOverall,
    overallRating,
    overallTier,
    overallReadinessHint,
    distinctModesCount,
    activeAxesCount,
    axes,
    weakestAxis: hasEnoughDataForOverall ? (sortedActive[0] ?? null) : null,
    strongestAxis: hasEnoughDataForOverall ? (sortedActive[sortedActive.length - 1] ?? null) : null,
    sessionCountInWindow: recent.length,
  };
}
