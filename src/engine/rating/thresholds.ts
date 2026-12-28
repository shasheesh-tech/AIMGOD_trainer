import {
  ANALYTICS_CONFIG,
  MODE_SPEED_BONUS_CURVES,
  PROVISIONAL_CLICK_PROFILES,
  PROVISIONAL_TRACKING_PROFILES,
  ReferenceRateProfile,
  TIER_LADDER_STOPS,
} from '../../config/analyticsConfig';
import {
  DifficultyPreset,
  MM_TO_SCENE,
  RatingBreakdown,
  SessionResult,
  ShootingMode,
  SIZE_PRESETS,
} from '../../types';
import { getDrillDefaultDiameterMm, getScenarioDefinition, getScenarioModifiers } from '../scenarios/registry';

export interface ModeRatingTierBand {
  tier: 'Iron' | 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Master' | 'Celestial';
  ratingValue: number; // 0..100 normalized Mode Rating
  /** Effective hits/sec (for clicking/switching/reaction/survival) or effective alignment % (for tracking) */
  thresholdValue: number;
  unit: 'hits/s' | '%';
  /** Tracking theoretical score projection on 60s standard run */
  ceilingScore60s?: number;
}

export const RATING_CONFIG_STATUS = {
  isProvisional: true,
  label: 'PROVISIONAL TIERS',
  notice:
    'PROVISIONAL calibration: Click/flick modes use Fitts difficulty-adjusted effective hits/sec; tracking uses difficulty-adjusted alignment % capped <= 90% of theoretical ceiling. Thresholds remain under active tuning.',
} as const;

export interface SessionRatingInput {
  mode: ShootingMode;
  hits: number;
  misses: number;
  durationSec: number;
  accuracyPct: number;
  targetDiameterMm?: number;
  difficulty?: DifficultyPreset;
  onTargetPct?: number | null;
  meanErrorNdc?: number | null;
  damageEfficiencyPct?: number | null;
  activeTargetPresentSec?: number | null;
  avgReactionTimeMs?: number | null;
  missedOpportunities?: number | null;
  targetsEscaped?: number | null;
  decoyHits?: number | null;
  profileOverride?: ReferenceRateProfile;
}

export function getSpeedBonusWindowMs(mode: ShootingMode): { fastMs: number; slowMs: number } {
  const scenario = getScenarioDefinition(mode);
  const custom = MODE_SPEED_BONUS_CURVES[mode];
  const isReaction = scenario.category === 'reaction';
  const fastMs =
    scenario.scoring.speedBonusFastMs ??
    custom?.fastMs ??
    (isReaction
      ? ANALYTICS_CONFIG.REACTION_SPEED_BONUS_FAST_MS
      : ANALYTICS_CONFIG.DEFAULT_SPEED_BONUS_FAST_MS);
  const slowMs =
    scenario.scoring.speedBonusSlowMs ??
    custom?.slowMs ??
    (isReaction
      ? ANALYTICS_CONFIG.REACTION_SPEED_BONUS_SLOW_MS
      : ANALYTICS_CONFIG.DEFAULT_SPEED_BONUS_SLOW_MS);
  return { fastMs, slowMs };
}

/**
 * Exact theoretical 60s maximum score for a tracking mode at a given difficulty preset.
 */
export function computeTrackingCeiling60s(
  mode: ShootingMode,
  difficulty: DifficultyPreset = 'standard'
): { continuousMax60s: number; killBonusMax60s: number; theoreticalCeiling60s: number } {
  const scenario = getScenarioDefinition(mode);
  const mods = getScenarioModifiers(scenario, difficulty);
  const ptsPerSec = scenario.scoring.timeOnTargetPtsPerSec ?? 140;
  const continuousMax60s = Math.round(ptsPerSec * 60);

  let killBonusMax60s = 0;
  if (scenario.hp && scenario.hpDrainPerSec && scenario.scoring.killBonus) {
    const effHp = Math.max(1, scenario.hp * mods.hpMult);
    const maxKills = Math.floor((60 * scenario.hpDrainPerSec) / effHp);
    killBonusMax60s = maxKills * scenario.scoring.killBonus;
  }

  return {
    continuousMax60s,
    killBonusMax60s,
    theoreticalCeiling60s: continuousMax60s + killBonusMax60s,
  };
}

/**
 * Fitts-style Index of Difficulty (log2(D / W + 1)) + motion speed & TTL difficulty adjustment.
 * Reference baseline: 120mm target diameter, 'standard' difficulty preset => multiplier = 1.00.
 */
export function computeDifficultyAdjustments(
  mode: ShootingMode,
  targetDiameterMm: number = ANALYTICS_CONFIG.FITTS_REF_DIAMETER_MM,
  difficulty: DifficultyPreset = 'standard'
): {
  fittsIdRef: number;
  fittsIdActual: number;
  sizeDiffMult: number;
  speedDiffMult: number;
  ttlDiffMult: number;
  difficultyMultiplier: number;
  effectiveDiameterMm: number;
} {
  const scenario = getScenarioDefinition(mode);
  const mods = getScenarioModifiers(scenario, difficulty);
  const drillDefaultMm = getDrillDefaultDiameterMm(mode);
  const clampedMm = Math.min(400, Math.max(30, targetDiameterMm));
  const refMm = drillDefaultMm;

  const ySpan = Math.max(0.4, scenario.spawnBounds.yMax - scenario.spawnBounds.yMin);
  const depthScale = Math.max(1.0, (7.5 - scenario.spawnBounds.z) / 7.5);
  const typicalD = Math.min(
    5.5,
    Math.max(1.4, Math.hypot(scenario.spawnBounds.xBound, ySpan * 0.5) * 0.9 * depthScale)
  );

  const wRef = Math.max(0.03, refMm * MM_TO_SCENE * scenario.radiusScale);
  const wActual = Math.max(0.02, clampedMm * MM_TO_SCENE * scenario.radiusScale * mods.sizeMult);

  const fittsIdRef = Number(Math.log2(typicalD / wRef + 1).toFixed(4));
  const fittsIdActual = Number(Math.log2(typicalD / wActual + 1).toFixed(4));

  const sizeDiffMult = Math.min(
    ANALYTICS_CONFIG.FITTS_SIZE_MULT_MAX,
    Math.max(ANALYTICS_CONFIG.FITTS_SIZE_MULT_MIN, fittsIdActual / Math.max(0.1, fittsIdRef))
  );

  const stdMods = getScenarioModifiers(scenario, 'standard');
  const hasMotion = scenario.speedRange[1] > 0;
  const speedDiffMult = hasMotion
    ? Math.max(
        0.75,
        1 + ANALYTICS_CONFIG.MOTION_SPEED_DIFF_SLOPE * (mods.speedMult - stdMods.speedMult)
      )
    : 1;

  const hasTtl = Boolean(scenario.lifetimeMs && scenario.lifetimeMs > 0);
  const ttlDiffMult = hasTtl
    ? Math.max(0.75, 1 + ANALYTICS_CONFIG.TTL_DIFF_SLOPE * (1 / Math.max(0.35, mods.ttlMult) - 1))
    : 1;

  return {
    fittsIdRef,
    fittsIdActual,
    sizeDiffMult: Number(sizeDiffMult.toFixed(4)),
    speedDiffMult: Number(speedDiffMult.toFixed(4)),
    ttlDiffMult: Number(ttlDiffMult.toFixed(4)),
    difficultyMultiplier: Number((sizeDiffMult * speedDiffMult * ttlDiffMult).toFixed(4)),
    effectiveDiameterMm: Math.round(clampedMm * scenario.radiusScale * mods.sizeMult),
  };
}

export function getReferenceProfile(
  mode: ShootingMode,
  profileOverride?: ReferenceRateProfile
): { isTracking: boolean; profile: ReferenceRateProfile } {
  const scenario = getScenarioDefinition(mode);
  if (scenario.isTracking) {
    return {
      isTracking: true,
      profile:
        profileOverride ??
        PROVISIONAL_TRACKING_PROFILES[mode] ?? {
          casual: 25,
          average: 38,
          good: 52,
          great: 64,
          elite: 75,
        },
    };
  }
  return {
    isTracking: false,
    profile:
      profileOverride ??
      PROVISIONAL_CLICK_PROFILES[mode] ?? {
        casual: 0.85,
        average: 1.25,
        good: 1.65,
        great: 2.1,
        elite: 2.55,
      },
  };
}

export function getProvisionalModeTiers(
  mode: ShootingMode,
  profileOverride?: ReferenceRateProfile,
  difficulty: DifficultyPreset = 'standard'
): ModeRatingTierBand[] {
  const { isTracking, profile } = getReferenceProfile(mode, profileOverride);
  const ceilingRatio = ANALYTICS_CONFIG.TRACKING_CEILING_CAP_RATIO * 100; // e.g. 90%
  const ceiling = isTracking ? computeTrackingCeiling60s(mode, difficulty).theoreticalCeiling60s : undefined;

  const thresholds: Record<ModeRatingTierBand['tier'], number> = isTracking
    ? {
        Iron: Number((profile.casual * 0.55).toFixed(1)),
        Bronze: Number((profile.casual * 0.85).toFixed(1)),
        Silver: Number(profile.casual.toFixed(1)),
        Gold: Number(profile.average.toFixed(1)),
        Platinum: Number(profile.good.toFixed(1)),
        Diamond: Number(profile.great.toFixed(1)),
        Master: Number(Math.min(ceilingRatio - 3, profile.elite).toFixed(1)),
        Celestial: Number(
          Math.min(ceilingRatio, Math.max(profile.elite + 5, profile.elite * 1.1)).toFixed(1)
        ),
      }
    : {
        Iron: Number((profile.casual * 0.55).toFixed(2)),
        Bronze: Number((profile.casual * 0.85).toFixed(2)),
        Silver: Number(profile.casual.toFixed(2)),
        Gold: Number(profile.average.toFixed(2)),
        Platinum: Number(profile.good.toFixed(2)),
        Diamond: Number(profile.great.toFixed(2)),
        Master: Number(profile.elite.toFixed(2)),
        Celestial: Number((profile.elite * 1.14).toFixed(2)),
      };

  return TIER_LADDER_STOPS.map((stop) => ({
    tier: stop.tier,
    ratingValue: stop.rating,
    thresholdValue: thresholds[stop.tier],
    unit: isTracking ? '%' : 'hits/s',
    ceilingScore60s:
      ceiling !== undefined ? Math.round((thresholds[stop.tier] / 100) * ceiling) : undefined,
  }));
}

function interpolateValueToRating(
  value: number,
  bands: ModeRatingTierBand[]
): { rating: number; tier: string } {
  if (value <= 0 || !Number.isFinite(value)) {
    return { rating: 0, tier: 'Unranked' };
  }

  const first = bands[0];
  if (value < first.thresholdValue) {
    const r = Math.max(1, Math.round((value / Math.max(0.0001, first.thresholdValue)) * first.ratingValue));
    return { rating: r, tier: 'Unranked' };
  }

  let currentTier: string = first.tier;
  for (let i = 0; i < bands.length - 1; i++) {
    const low = bands[i];
    const high = bands[i + 1];
    if (value >= high.thresholdValue) {
      currentTier = high.tier;
      continue;
    }
    const span = Math.max(0.0001, high.thresholdValue - low.thresholdValue);
    const ratio = (value - low.thresholdValue) / span;
    const interpolated = Math.round(
      low.ratingValue + ratio * (high.ratingValue - low.ratingValue)
    );
    return {
      rating: Math.min(100, Math.max(0, interpolated)),
      tier: low.tier,
    };
  }

  return { rating: 100, tier: currentTier };
}

/**
 * Computes difficulty-aware 0-100 Mode Rating & Tier strictly from stored rate/alignment
 * metrics and configuration parameters (independent of raw arcade score).
 */
export function computeSessionRating(input: SessionRatingInput): {
  rating: number;
  tier: string;
  breakdown: RatingBreakdown;
} {
  const scenario = getScenarioDefinition(input.mode);
  const difficulty = input.difficulty ?? 'standard';
  const diameterMm = input.targetDiameterMm ?? getDrillDefaultDiameterMm(input.mode);
  const diff = computeDifficultyAdjustments(input.mode, diameterMm, difficulty);
  const bands = getProvisionalModeTiers(input.mode, input.profileOverride, difficulty);

  if (scenario.id === 'track_then_switch') {
    const rawDuration = Number(input.durationSec);
    const duration = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 1;
    const rawAlign = Math.min(100, Math.max(0, input.onTargetPct ?? input.accuracyPct ?? 0));
    const switchesPerSec = Math.max(0, input.hits) / duration;
    const eliteSwitchRef = PROVISIONAL_CLICK_PROFILES.track_then_switch?.elite ?? 1.08;
    const adjSwitchesRate = switchesPerSec * diff.difficultyMultiplier;
    const rateEquivalentPct = Math.min(100, (adjSwitchesRate / Math.max(0.5, eliteSwitchRef)) * 84);
    const adjAlignPct = Math.min(100, rawAlign * diff.difficultyMultiplier);
    const blendedAlignPct = Number(
      Math.min(100, adjAlignPct * 0.5 + rateEquivalentPct * 0.5).toFixed(2)
    );
    const { rating, tier } = interpolateValueToRating(blendedAlignPct, bands);
    const ceiling = computeTrackingCeiling60s(input.mode, difficulty).theoreticalCeiling60s;

    return {
      rating,
      tier,
      breakdown: {
        method: 'track_then_switch',
        observedLabel: 'Align + Switches/s',
        observedValue: Number(switchesPerSec.toFixed(2)),
        accuracyPct: Number(rawAlign.toFixed(1)),
        accuracyFactor: Number((rateEquivalentPct / 100).toFixed(3)),
        targetDiameterMm: diameterMm,
        effectiveDiameterMm: diff.effectiveDiameterMm,
        difficultyPreset: difficulty,
        fittsIdRef: diff.fittsIdRef,
        fittsIdActual: diff.fittsIdActual,
        sizeDiffMult: diff.sizeDiffMult,
        speedDiffMult: diff.speedDiffMult,
        ttlDiffMult: diff.ttlDiffMult,
        difficultyMultiplier: diff.difficultyMultiplier,
        adjustedValue: blendedAlignPct,
        adjustedLabel: 'Track+Switch %',
        rating,
        tier,
        theoreticalCeiling60s: ceiling,
      },
    };
  }

  if (scenario.isTracking) {
    const rawAlign = Math.min(100, Math.max(0, input.onTargetPct ?? input.accuracyPct ?? 0));
    // Gentle error precision & shield damage-efficiency adjustment (never uses raw kills or arcade score)
    let errorAdjMult = 1;
    if (
      input.meanErrorNdc !== null &&
      input.meanErrorNdc !== undefined &&
      Number.isFinite(input.meanErrorNdc) &&
      input.meanErrorNdc >= 0
    ) {
      const targetNorm = Math.max(0.02, 0.08 * scenario.radiusScale);
      const tightness = Math.min(1, Math.max(0, 1 - input.meanErrorNdc / (targetNorm * 2.5)));
      errorAdjMult = 1 + ANALYTICS_CONFIG.TRACKING_ERROR_BLEND_WEIGHT * (tightness - 0.5);
    }

    const baseAlign =
      scenario.hpRegenPerSec &&
      input.damageEfficiencyPct !== null &&
      input.damageEfficiencyPct !== undefined &&
      Number.isFinite(input.damageEfficiencyPct)
        ? rawAlign * 0.85 +
          Math.min(100, Math.max(rawAlign * 0.85, input.damageEfficiencyPct)) * 0.15
        : rawAlign;

    const effectiveAlign =
      baseAlign > 0
        ? Math.min(100, Number((baseAlign * errorAdjMult * diff.difficultyMultiplier).toFixed(2)))
        : 0;
    const { rating, tier } = interpolateValueToRating(effectiveAlign, bands);
    const ceiling = computeTrackingCeiling60s(input.mode, difficulty).theoreticalCeiling60s;

    return {
      rating,
      tier,
      breakdown: {
        method: 'tracking_alignment',
        observedLabel: 'On-Target Alignment',
        observedValue: Number(rawAlign.toFixed(1)),
        accuracyPct: Number(rawAlign.toFixed(1)),
        accuracyFactor: Number(errorAdjMult.toFixed(3)),
        targetDiameterMm: diameterMm,
        effectiveDiameterMm: diff.effectiveDiameterMm,
        difficultyPreset: difficulty,
        fittsIdRef: diff.fittsIdRef,
        fittsIdActual: diff.fittsIdActual,
        sizeDiffMult: diff.sizeDiffMult,
        speedDiffMult: diff.speedDiffMult,
        ttlDiffMult: diff.ttlDiffMult,
        difficultyMultiplier: diff.difficultyMultiplier,
        adjustedValue: effectiveAlign,
        adjustedLabel: 'Adj. Alignment %',
        rating,
        tier,
        theoreticalCeiling60s: ceiling,
      },
    };
  }

  // Reaction Training: evaluate active target-present clear speed, accuracy, missed windows & decoys
  // (never penalize dead waiting intervals between spawns when no target is available)
  if (scenario.category === 'reaction') {
    const rawDuration = Number(input.durationSec);
    const duration = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 1;
    const accClamped = Math.min(100, Math.max(0, input.accuracyPct));
    const hits = Math.max(0, input.hits);
    const missedOpps = Math.max(0, input.missedOpportunities ?? 0);
    const decoysHit = Math.max(0, input.decoyHits ?? 0);

    const mods = getScenarioModifiers(scenario, difficulty);
    const ttlSec = scenario.lifetimeMs
      ? Math.max(0.32, (scenario.lifetimeMs * mods.ttlMult) / 1000)
      : 0.9;

    let activeExposureSec =
      input.activeTargetPresentSec !== null &&
      input.activeTargetPresentSec !== undefined &&
      Number.isFinite(input.activeTargetPresentSec) &&
      input.activeTargetPresentSec > 0
        ? input.activeTargetPresentSec
        : 0;

    if (activeExposureSec <= 0 && hits + missedOpps > 0) {
      const rxSec =
        input.avgReactionTimeMs && input.avgReactionTimeMs > 0
          ? Math.min(2.2, Math.max(0.13, input.avgReactionTimeMs / 1000))
          : Math.min(1.6, Math.max(0.22, (duration / Math.max(1, hits)) * 0.35));
      activeExposureSec = hits * rxSec + missedOpps * ttlSec;
    }

    const observedActiveHps =
      hits > 0 && activeExposureSec > 0
        ? Math.min(7.2, hits / Math.max(0.45, activeExposureSec))
        : 0;

    // Expired windows already inflate activeExposureSec and count in opportunityRate;
    // avoid triple-penalizing them as missed clicks in accFactor when missedOpps is tracked.
    const shotMisses =
      missedOpps > 0 && input.misses >= missedOpps
        ? Math.max(0, input.misses - missedOpps)
        : Math.max(0, input.misses);
    const clickAccPct =
      missedOpps > 0 && input.misses >= missedOpps && hits + shotMisses > 0
        ? Math.min(100, Math.max(0, (hits / (hits + shotMisses)) * 100))
        : accClamped;

    const accBaselinePct = ANALYTICS_CONFIG.FITTS_ACC_DYNAMIC_PCT;

    const accFactor =
      hits > 0
        ? Math.min(
            ANALYTICS_CONFIG.FITTS_ACC_MAX_BONUS_MULT,
            Math.pow(clickAccPct / accBaselinePct, ANALYTICS_CONFIG.FITTS_ACC_EXPONENT)
          )
        : 0;

    const decoyPenaltyMult =
      decoysHit > 0 ? hits / Math.max(1, hits + decoysHit * 1.15) : 1;
    const opportunityRate =
      hits + missedOpps > 0 ? (hits + 1) / (hits + missedOpps + 1) : 1;
    const sampleGuard = hits >= 4 ? 1 : hits / 4;

    const effectiveActiveHps = Number(
      (
        observedActiveHps *
        accFactor *
        decoyPenaltyMult *
        Math.pow(opportunityRate, 0.20) *
        sampleGuard *
        diff.difficultyMultiplier
      ).toFixed(3)
    );
    const { rating, tier } = interpolateValueToRating(effectiveActiveHps, bands);

    return {
      rating,
      tier,
      breakdown: {
        method: 'fitts_rate',
        observedLabel: 'Active Hits / Target Sec',
        observedValue: Number(observedActiveHps.toFixed(2)),
        accuracyPct: Number(accClamped.toFixed(1)),
        accuracyFactor: Number((accFactor * decoyPenaltyMult).toFixed(3)),
        targetDiameterMm: diameterMm,
        effectiveDiameterMm: diff.effectiveDiameterMm,
        difficultyPreset: difficulty,
        fittsIdRef: diff.fittsIdRef,
        fittsIdActual: diff.fittsIdActual,
        sizeDiffMult: diff.sizeDiffMult,
        speedDiffMult: diff.speedDiffMult,
        ttlDiffMult: diff.ttlDiffMult,
        difficultyMultiplier: diff.difficultyMultiplier,
        adjustedValue: effectiveActiveHps,
        adjustedLabel: 'Active Response Rate',
        rating,
        tier,
      },
    };
  }

  // Discrete hit modes (flick, switching, survival)
  const rawDuration = Number(input.durationSec);
  const duration = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 1;
  const hitsPerSec = Math.max(0, input.hits) / duration;
  const accClamped = Math.min(100, Math.max(0, input.accuracyPct));

  // For Survival, target escapes increment `misses` in simulation; separate shot accuracy
  // from escapes so escaped targets don't double-penalize accuracyPct, and normalize wave-ramp timers.
  const isSurvival = scenario.category === 'survival';
  const escapedCount = isSurvival
    ? Math.max(
        0,
        (input.targetsEscaped ?? 0) +
          (scenario.id === 'bot_peek' ? (input.missedOpportunities ?? 0) : 0)
      )
    : 0;
  const shotMisses =
    isSurvival && escapedCount > 0 && input.misses >= escapedCount
      ? Math.max(0, input.misses - escapedCount)
      : Math.max(0, input.misses);
  const clickAccPct =
    isSurvival && escapedCount > 0 && input.misses >= escapedCount && input.hits + shotMisses > 0
      ? Math.min(100, Math.max(0, (input.hits / (input.hits + shotMisses)) * 100))
      : accClamped;
  const survivalClearFactor =
    isSurvival && escapedCount > 0
      ? Math.pow((input.hits + 1) / (input.hits + escapedCount + 1), 0.15)
      : 1;

  // Survival wave-ramp drills start slow (diff=1.0) and ramp up to 2.6x; normalize short/long timers vs 60s
  let survivalRampMult = 1;
  if (
    scenario.behavior === 'approach_center' ||
    scenario.behavior === 'fall' ||
    scenario.behavior === 'incoming'
  ) {
    const baseIntSec = (scenario.respawn.delayMs ?? 950) / 1000;
    const avgSpawnRate = (sec: number): number => {
      const steps = Math.max(4, Math.min(120, Math.round(sec)));
      let sum = 0;
      for (let i = 0; i < steps; i++) {
        const t = ((i + 0.5) / steps) * sec;
        const d = 1 + Math.min(1.6, t / 22);
        sum += 1 / Math.max(0.32, baseIntSec / d);
      }
      return sum / steps;
    };
    const rate60 = avgSpawnRate(60);
    const rateDur = avgSpawnRate(duration);
    if (rateDur > 0) {
      survivalRampMult = Math.min(1.45, Math.max(0.9, rate60 / rateDur));
    }
  }

  // Mode-aware accuracy baseline so moving, single-target/micro/deep-z, switching, survival, or TTL-strobe drills aren't punished by an easy static standard
  const isDynamic =
    scenario.behavior === 'bounce_2d' ||
    scenario.behavior === 'peek_cover' ||
    scenario.category === 'switching' ||
    scenario.category === 'survival' ||
    Boolean(scenario.lifetimeMs && scenario.lifetimeMs < 1150);
  const isMicroOrDeep =
    scenario.radiusScale < 0.7 ||
    scenario.spawnBounds.z < -1.0 ||
    (scenario.baseCount === 1 && scenario.scoring.missPenalty >= 20);
  const accBaselinePct = isDynamic
    ? ANALYTICS_CONFIG.FITTS_ACC_DYNAMIC_PCT
    : isMicroOrDeep
      ? ANALYTICS_CONFIG.FITTS_ACC_PRECISION_PCT
      : ANALYTICS_CONFIG.FITTS_ACC_BASELINE_PCT;

  const accFactor =
    hitsPerSec > 0
      ? Math.min(
          ANALYTICS_CONFIG.FITTS_ACC_MAX_BONUS_MULT,
          Math.pow(clickAccPct / accBaselinePct, ANALYTICS_CONFIG.FITTS_ACC_EXPONENT)
        )
      : 0;
  const effectiveHps = Number(
    (hitsPerSec * survivalRampMult * accFactor * survivalClearFactor * diff.difficultyMultiplier).toFixed(3)
  );
  const { rating, tier } = interpolateValueToRating(effectiveHps, bands);

  return {
    rating,
    tier,
    breakdown: {
      method: 'fitts_rate',
      observedLabel: 'Observed Hits / Sec',
      observedValue: Number(hitsPerSec.toFixed(2)),
      accuracyPct: Number(accClamped.toFixed(1)),
      accuracyFactor: Number((accFactor * survivalClearFactor).toFixed(3)),
      targetDiameterMm: diameterMm,
      effectiveDiameterMm: diff.effectiveDiameterMm,
      difficultyPreset: difficulty,
      fittsIdRef: diff.fittsIdRef,
      fittsIdActual: diff.fittsIdActual,
      sizeDiffMult: diff.sizeDiffMult,
      speedDiffMult: diff.speedDiffMult,
      ttlDiffMult: diff.ttlDiffMult,
      difficultyMultiplier: diff.difficultyMultiplier,
      adjustedValue: effectiveHps,
      adjustedLabel: 'Effective Hits / Sec',
      rating,
      tier,
    },
  };
}

/**
 * Recomputes a session's provisional 0-100 rating & breakdown directly from stored session metrics
 * (allowing threshold recalibration without altering historical raw scores).
 */
export function computeRatingFromSession(
  session: SessionResult,
  profileOverride?: ReferenceRateProfile
): { rating: number; tier: string; breakdown: RatingBreakdown } {
  const c = session.config;
  const drillDefaultMm = getDrillDefaultDiameterMm(c.mode);
  const diameterMm =
    c.targetSize === 'custom'
      ? c.customSizeMm
      : c.targetSize === 'small'
        ? SIZE_PRESETS.small
        : c.targetSize === 'large'
          ? SIZE_PRESETS.large
          : drillDefaultMm;

  return computeSessionRating({
    mode: c.mode,
    hits: session.hits,
    misses: session.misses,
    durationSec: c.duration,
    accuracyPct: session.accuracy,
    targetDiameterMm: diameterMm,
    difficulty: session.difficulty ?? c.difficulty ?? 'standard',
    onTargetPct:
      session.computedMetrics?.onTargetPct ??
      session.modeMetrics?.trackingAccuracy ??
      null,
    meanErrorNdc:
      session.computedMetrics?.meanErrorNdc ??
      session.modeMetrics?.trackingDeviation ??
      null,
    damageEfficiencyPct: session.modeMetrics?.damageEfficiencyPct ?? null,
    activeTargetPresentSec: session.modeMetrics?.activeTargetPresentSec ?? null,
    avgReactionTimeMs: session.avgReactionTimeMs ?? null,
    missedOpportunities: session.modeMetrics?.missedOpportunities ?? null,
    targetsEscaped: session.modeMetrics?.targetsEscaped ?? null,
    decoyHits: session.modeMetrics?.decoyHits ?? null,
    profileOverride,
  });
}

/**
 * Legacy-compatible helper: prefers full stored metrics when passed in context,
 * or converts raw score via baseline effective rate estimate when only rawScore is provided.
 */
export function computeNormalizedModeRating(
  mode: ShootingMode,
  rawScore: number,
  durationSec: number,
  fallbackContext?: Partial<SessionRatingInput>
): { rating: number; tier: string; breakdown?: RatingBreakdown } {
  if (
    fallbackContext &&
    fallbackContext.hits !== undefined &&
    fallbackContext.accuracyPct !== undefined
  ) {
    return computeSessionRating({
      mode,
      hits: fallbackContext.hits,
      misses: fallbackContext.misses ?? 0,
      durationSec,
      accuracyPct: fallbackContext.accuracyPct,
      targetDiameterMm: fallbackContext.targetDiameterMm,
      difficulty: fallbackContext.difficulty,
      onTargetPct: fallbackContext.onTargetPct,
      meanErrorNdc: fallbackContext.meanErrorNdc,
      profileOverride: fallbackContext.profileOverride,
    });
  }

  if (rawScore <= 0 || durationSec <= 0) {
    return { rating: 0, tier: 'Unranked' };
  }

  const scenario = getScenarioDefinition(mode);
  if (scenario.isTracking) {
    const ceiling = computeTrackingCeiling60s(mode, fallbackContext?.difficulty ?? 'standard').theoreticalCeiling60s;
    const estAlignPct = Math.min(100, ((rawScore * (60 / durationSec)) / Math.max(1, ceiling)) * 100);
    return computeSessionRating({
      mode,
      hits: 0,
      misses: 0,
      durationSec,
      accuracyPct: estAlignPct,
      onTargetPct: estAlignPct,
      targetDiameterMm: fallbackContext?.targetDiameterMm,
      difficulty: fallbackContext?.difficulty,
    });
  }

  const ptsPerKillEst = Math.max(100, scenario.scoring.baseHitPoints + scenario.scoring.speedBonusMax * 0.45);
  const estHits = Math.round(rawScore / ptsPerKillEst);
  return computeSessionRating({
    mode,
    hits: estHits,
    misses: 0,
    durationSec,
    accuracyPct: 92,
    targetDiameterMm: fallbackContext?.targetDiameterMm,
    difficulty: fallbackContext?.difficulty,
  });
}
