import type { ShootingMode } from '../types';

export type SkillAxisId =
  | 'precision'
  | 'speed'
  | 'reaction'
  | 'tracking'
  | 'switching'
  | 'consistency';

export type SkillAxisWeights = Record<SkillAxisId, number>;

/**
 * Centralized tunable analytics, telemetry, baseline, and rating constants.
 * Every numeric heuristic in Stage 3 lives here rather than scattered in modules.
 */
export const ANALYTICS_CONFIG = {
  METRICS_VERSION: '3.0.0',
  SCORING_VERSION: 2,
  APP_VERSION: '2.5.0',

  // Speed bonus decision-interval curves (v2: interval since max(spawnTime, prevHitTime))
  DEFAULT_SPEED_BONUS_FAST_MS: 220,
  DEFAULT_SPEED_BONUS_SLOW_MS: 850,
  REACTION_SPEED_BONUS_FAST_MS: 190,
  REACTION_SPEED_BONUS_SLOW_MS: 700,

  // Fitts' Law & Difficulty-Aware Rate Rating Constants (PROVISIONAL — editable for calibration)
  // effectiveHitsPerSec = hitsPerSec * accuracyFactor * sizeDiffMult * speedDiffMult * ttlDiffMult
  // sizeDiffMult = clamp(log2(D_scene / W_actual + 1) / log2(D_scene / W_ref + 1), 0.72, 1.48)
  FITTS_REF_DIAMETER_MM: 120,
  FITTS_ACC_BASELINE_PCT: 92,
  FITTS_ACC_EXPONENT: 0.65,
  FITTS_ACC_MAX_BONUS_MULT: 1.03,
  FITTS_SIZE_MULT_MIN: 0.72,
  FITTS_SIZE_MULT_MAX: 1.48,
  MOTION_SPEED_DIFF_SLOPE: 0.25,
  TTL_DIFF_SLOPE: 0.22,
  TRACKING_CEILING_CAP_RATIO: 0.90,
  TRACKING_ERROR_BLEND_WEIGHT: 0.15,

  // Telemetry capture bounds
  TELEMETRY_MIN_SAMPLE_MS: 8, // ~125 Hz ceiling
  TELEMETRY_MAX_CURSOR_SAMPLES: 24000,
  TELEMETRY_TRACKING_SAMPLE_MS: 33, // ~30 Hz tracking telemetry
  TELEMETRY_PATH_SAMPLE_MS: 100, // ~10 Hz target path sampling
  RAW_EVENT_RETENTION_DAYS: 90,

  // Movement & precision metric thresholds
  MOVEMENT_REACTION_MIN_DT_MS: 60,
  MOVEMENT_REACTION_VEL_NDC_PER_SEC: 0.28, // intentional motion onset speed
  MOVEMENT_REACTION_DIR_COS: 0.45, // <= ~63 deg toward target
  CENTER_HIT_RADIUS_FRACTION: 0.35, // inner 35% of target radius counts as center hit
  OVERFLICK_DOT_MIN_NDC: 0.012,
  REACTION_LAPSE_MS: 550,
  ANTICIPATION_MIN_MS: 95, // click faster than ~95ms after spawn flagged as anticipation
  DIRECTION_REVERSAL_MIN_STEP_NDC: 0.008,

  // Minimum sample counts before returning a derived metric (otherwise null)
  MIN_SAMPLES_UNIVERSAL_TTK: 1,
  MIN_SAMPLES_SPLITS_CV: 3,
  MIN_SAMPLES_PRECISION_OFFSET: 2,
  MIN_SAMPLES_MOVEMENT_FLICK: 2,
  MIN_SAMPLES_ENDURANCE_THIRDS: 6,
  MIN_SAMPLES_TRACKING_SAMPLES: 15,
  MIN_SAMPLES_SWITCH_TRANSITIONS: 2,
  MIN_SAMPLES_REACTION_DIST: 2,

  // Comparability & rolling baselines
  BASELINE_MIN_SESSIONS_LOW_CONF: 3,
  BASELINE_MIN_SESSIONS_HIGH_CONF: 8,
  BASELINE_WINDOW_SIZE: 10,
  RATING_WINDOW_DAYS: 14,
  SIGNIFICANT_DELTA_MIN_PCT: 3.0,
  GLOBAL_PERCENTILE_MIN_USERS: 100,
  MIN_VALID_RUNS_FOR_VERDICT: 3,

  // Skill Profile confidence & aggregation gates
  SKILL_PROFILE_MIN_AXES_FOR_OVERALL: 3,
  SKILL_PROFILE_MIN_MODES_FOR_OVERALL: 4,
  SKILL_PROFILE_MIN_MODES_FOR_HARMONIC: 2,
  HARMONIC_FLOOR_RATING: 5,
} as const;

export const SKILL_AXIS_LABELS: Record<SkillAxisId, { label: string; short: string; description: string }> = {
  precision: {
    label: 'Precision',
    short: 'PRE',
    description: 'Center-hit discipline, small-target control, and low-overshoot stopping power.',
  },
  speed: {
    label: 'Speed',
    short: 'SPD',
    description: 'Rapid target-to-target cadence, hits per second, and score output pace.',
  },
  reaction: {
    label: 'Reaction',
    short: 'RCT',
    description: 'Visual stimulus processing, first-movement latency, and Go/No-Go trigger control.',
  },
  tracking: {
    label: 'Tracking',
    short: 'TRK',
    description: 'Continuous crosshair alignment, curved smoothness, and strafe reversal recovery.',
  },
  switching: {
    label: 'Switching',
    short: 'SWT',
    description: 'Multi-target transition speed, priority scanning, and dynamic intercept transfer.',
  },
  consistency: {
    label: 'Consistency',
    short: 'CON',
    description: 'Split stability (low CV), late-session endurance, and pressure survival discipline.',
  },
};

/**
 * Configurable Mode -> 6-Axis Skill Tag Matrix covering all 37 modes.
 * Each row's axis weights sum to 1.00. Adjust weights here after playtesting.
 */
export const MODE_SKILL_MATRIX: Record<ShootingMode, SkillAxisWeights> = {
  // Flick Training
  gridshot: { precision: 0.15, speed: 0.55, reaction: 0.05, tracking: 0, switching: 0.15, consistency: 0.1 },
  sixshot: { precision: 0.55, speed: 0.25, reaction: 0.05, tracking: 0, switching: 0.05, consistency: 0.1 },
  spidershot: { precision: 0.25, speed: 0.5, reaction: 0.1, tracking: 0, switching: 0.05, consistency: 0.1 },
  microshot: { precision: 0.7, speed: 0.15, reaction: 0.05, tracking: 0, switching: 0, consistency: 0.1 },
  static_practice: { precision: 0.4, speed: 0.4, reaction: 0.1, tracking: 0, switching: 0, consistency: 0.1 },
  snap_tiles: { precision: 0.65, speed: 0.15, reaction: 0.1, tracking: 0, switching: 0, consistency: 0.1 },
  reading_wall: { precision: 0.35, speed: 0.3, reaction: 0.05, tracking: 0.2, switching: 0, consistency: 0.1 },
  wall_cluster: { precision: 0.25, speed: 0.5, reaction: 0.05, tracking: 0, switching: 0.1, consistency: 0.1 },
  headshot_line: { precision: 0.65, speed: 0.15, reaction: 0.1, tracking: 0, switching: 0, consistency: 0.1 },
  long_range_micro: { precision: 0.7, speed: 0.1, reaction: 0.1, tracking: 0, switching: 0, consistency: 0.1 },
  wide_flick: { precision: 0.3, speed: 0.45, reaction: 0.1, tracking: 0.05, switching: 0, consistency: 0.1 },

  // Tracking Training
  strafeshot: { precision: 0.1, speed: 0, reaction: 0.15, tracking: 0.65, switching: 0, consistency: 0.1 },
  motionshot: { precision: 0.15, speed: 0, reaction: 0, tracking: 0.7, switching: 0, consistency: 0.15 },
  reactive_tracking: { precision: 0.05, speed: 0, reaction: 0.25, tracking: 0.6, switching: 0, consistency: 0.1 },
  strafe_track: { precision: 0.15, speed: 0, reaction: 0.15, tracking: 0.6, switching: 0, consistency: 0.1 },
  circle_track: { precision: 0.15, speed: 0, reaction: 0, tracking: 0.7, switching: 0, consistency: 0.15 },
  smooth_precision_track: { precision: 0.25, speed: 0, reaction: 0, tracking: 0.65, switching: 0, consistency: 0.1 },
  air_track: { precision: 0.1, speed: 0, reaction: 0.2, tracking: 0.6, switching: 0, consistency: 0.1 },
  healthbar_track: { precision: 0.15, speed: 0, reaction: 0.1, tracking: 0.6, switching: 0, consistency: 0.15 },

  // Target Switching
  sequential_switching: { precision: 0.2, speed: 0.15, reaction: 0.15, tracking: 0, switching: 0.4, consistency: 0.1 },
  multi_target_switching: { precision: 0.1, speed: 0.25, reaction: 0, tracking: 0.15, switching: 0.4, consistency: 0.1 },
  priority_switching: { precision: 0.15, speed: 0.15, reaction: 0.2, tracking: 0, switching: 0.4, consistency: 0.1 },
  speed_switch: { precision: 0.1, speed: 0.35, reaction: 0.05, tracking: 0, switching: 0.4, consistency: 0.1 },
  evasive_switch: { precision: 0.15, speed: 0.2, reaction: 0.05, tracking: 0.15, switching: 0.35, consistency: 0.1 },
  track_then_switch: { precision: 0.1, speed: 0.15, reaction: 0.05, tracking: 0.25, switching: 0.35, consistency: 0.1 },

  // Reaction Training
  reactionshot: { precision: 0.1, speed: 0.1, reaction: 0.7, tracking: 0, switching: 0, consistency: 0.1 },
  reflexshot: { precision: 0.25, speed: 0.15, reaction: 0.5, tracking: 0, switching: 0, consistency: 0.1 },
  popup_reaction: { precision: 0.2, speed: 0.1, reaction: 0.6, tracking: 0, switching: 0, consistency: 0.1 },
  decision_shot: { precision: 0.15, speed: 0.1, reaction: 0.65, tracking: 0, switching: 0, consistency: 0.1 },
  peripheral_detection: { precision: 0.15, speed: 0.15, reaction: 0.6, tracking: 0, switching: 0, consistency: 0.1 },
  flash_target: { precision: 0.15, speed: 0.1, reaction: 0.65, tracking: 0, switching: 0, consistency: 0.1 },

  // Survival Challenges
  survivalshot: { precision: 0.15, speed: 0.2, reaction: 0.15, tracking: 0, switching: 0.2, consistency: 0.3 },
  falling_targets: { precision: 0.25, speed: 0.15, reaction: 0.1, tracking: 0.15, switching: 0.1, consistency: 0.25 },
  incoming_targets: { precision: 0.2, speed: 0.2, reaction: 0.15, tracking: 0, switching: 0.15, consistency: 0.3 },
  shrinking_time: { precision: 0.2, speed: 0.25, reaction: 0.2, tracking: 0, switching: 0.05, consistency: 0.3 },
  streak_mode: { precision: 0.4, speed: 0.1, reaction: 0.05, tracking: 0, switching: 0.05, consistency: 0.4 },
  bot_peek: { precision: 0.3, speed: 0.1, reaction: 0.35, tracking: 0, switching: 0, consistency: 0.25 },
};

export type RatingTierName =
  | 'Unranked'
  | 'Iron'
  | 'Bronze'
  | 'Silver'
  | 'Gold'
  | 'Platinum'
  | 'Diamond'
  | 'Master'
  | 'Celestial';

export interface TierRatingStop {
  tier: Exclude<RatingTierName, 'Unranked'>;
  rating: number;
}

export const TIER_LADDER_STOPS: readonly TierRatingStop[] = [
  { tier: 'Iron', rating: 10 },
  { tier: 'Bronze', rating: 22 },
  { tier: 'Silver', rating: 35 },
  { tier: 'Gold', rating: 50 },
  { tier: 'Platinum', rating: 65 },
  { tier: 'Diamond', rating: 78 },
  { tier: 'Master', rating: 90 },
  { tier: 'Celestial', rating: 100 },
] as const;

export interface ReferenceRateProfile {
  /** ~Silver (35): steady casual / beginner benchmark */
  casual: number;
  /** ~Gold (50): solid average human FPS player */
  average: number;
  /** ~Platinum (65): trained / sharp regular aimer */
  good: number;
  /** ~Diamond (78): advanced / crisp competitive mechanics */
  great: number;
  /** ~Master (90): high-end elite sustained precision/speed */
  elite: number;
}

/**
 * Per-mode speed bonus interval windows (ms after max(target.spawnTime, prevHitTime)).
 * Overridden if scenario.scoring specifies speedBonusFastMs/SlowMs.
 */
export const MODE_SPEED_BONUS_CURVES: Partial<
  Record<ShootingMode, { fastMs: number; slowMs: number }>
> = {
  gridshot: { fastMs: 210, slowMs: 820 },
  sixshot: { fastMs: 240, slowMs: 1000 },
  microshot: { fastMs: 240, slowMs: 1000 },
  long_range_micro: { fastMs: 260, slowMs: 1120 },
  wide_flick: { fastMs: 250, slowMs: 1050 },
  spidershot: { fastMs: 240, slowMs: 980 },
  headshot_line: { fastMs: 240, slowMs: 1020 },
  reading_wall: { fastMs: 240, slowMs: 1020 },
  evasive_switch: { fastMs: 250, slowMs: 1080 },
  reactionshot: { fastMs: 190, slowMs: 700 },
  reflexshot: { fastMs: 190, slowMs: 680 },
  popup_reaction: { fastMs: 190, slowMs: 700 },
  decision_shot: { fastMs: 220, slowMs: 820 },
  peripheral_detection: { fastMs: 220, slowMs: 800 },
  flash_target: { fastMs: 180, slowMs: 600 },
};

/**
 * PROVISIONAL Reference Profiles (effectiveHitsPerSec at 120mm, standard preset)
 * for all non-tracking / discrete-kill scenarios.
 * Edit these values directly in Calibration Mode after playtesting.
 */
export const PROVISIONAL_CLICK_PROFILES: Record<string, ReferenceRateProfile> = {
  // Flick Training
  gridshot: { casual: 1.15, average: 1.60, good: 2.15, great: 2.75, elite: 3.35 },
  static_practice: { casual: 1.00, average: 1.40, good: 1.85, great: 2.35, elite: 2.85 },
  sixshot: { casual: 0.78, average: 1.12, good: 1.50, great: 1.95, elite: 2.40 },
  spidershot: { casual: 0.80, average: 1.15, good: 1.55, great: 2.00, elite: 2.50 },
  microshot: { casual: 0.80, average: 1.15, good: 1.55, great: 2.00, elite: 2.45 },
  snap_tiles: { casual: 0.82, average: 1.18, good: 1.60, great: 2.05, elite: 2.55 },
  reading_wall: { casual: 0.70, average: 1.02, good: 1.40, great: 1.82, elite: 2.25 },
  wall_cluster: { casual: 0.92, average: 1.32, good: 1.78, great: 2.28, elite: 2.75 },
  headshot_line: { casual: 0.75, average: 1.08, good: 1.48, great: 1.92, elite: 2.38 },
  long_range_micro: { casual: 0.65, average: 0.95, good: 1.30, great: 1.70, elite: 2.10 },
  wide_flick: { casual: 0.72, average: 1.02, good: 1.40, great: 1.82, elite: 2.25 },

  // Target Switching
  sequential_switching: { casual: 0.85, average: 1.22, good: 1.62, great: 2.08, elite: 2.55 },
  multi_target_switching: { casual: 0.98, average: 1.40, good: 1.85, great: 2.35, elite: 2.85 },
  priority_switching: { casual: 0.82, average: 1.18, good: 1.58, great: 2.02, elite: 2.48 },
  speed_switch: { casual: 1.05, average: 1.50, good: 2.00, great: 2.52, elite: 3.05 },
  evasive_switch: { casual: 0.68, average: 0.98, good: 1.32, great: 1.72, elite: 2.15 },
  track_then_switch: { casual: 0.42, average: 0.62, good: 0.85, great: 1.08, elite: 1.28 },

  // Reaction Training (calibrated below physical spawn-delay cycle ceilings)
  reactionshot: { casual: 0.35, average: 0.50, good: 0.62, great: 0.72, elite: 0.80 },
  reflexshot: { casual: 0.55, average: 0.80, good: 1.05, great: 1.28, elite: 1.48 },
  popup_reaction: { casual: 0.45, average: 0.68, good: 0.88, great: 1.05, elite: 1.22 },
  decision_shot: { casual: 0.45, average: 0.66, good: 0.85, great: 1.02, elite: 1.18 },
  peripheral_detection: { casual: 0.40, average: 0.58, good: 0.76, great: 0.92, elite: 1.08 },
  flash_target: { casual: 0.34, average: 0.52, good: 0.68, great: 0.84, elite: 0.98 },

  // Survival Challenges
  survivalshot: { casual: 0.80, average: 1.15, good: 1.55, great: 1.98, elite: 2.40 },
  falling_targets: { casual: 0.78, average: 1.12, good: 1.50, great: 1.92, elite: 2.35 },
  incoming_targets: { casual: 0.72, average: 1.05, good: 1.42, great: 1.82, elite: 2.25 },
  shrinking_time: { casual: 0.72, average: 1.04, good: 1.40, great: 1.80, elite: 2.20 },
  streak_mode: { casual: 0.85, average: 1.22, good: 1.62, great: 2.08, elite: 2.52 },
  bot_peek: { casual: 0.42, average: 0.62, good: 0.82, great: 1.00, elite: 1.16 },
};

/**
 * PROVISIONAL Tracking Reference Profiles (difficulty-adjusted alignment %, 0..90 ceiling).
 * Anchors align strictly <= TRACKING_CEILING_CAP_RATIO (0.90) of theoretical mode ceiling.
 */
export const PROVISIONAL_TRACKING_PROFILES: Record<string, ReferenceRateProfile> = {
  strafeshot: { casual: 28, average: 42, good: 56, great: 68, elite: 79 },
  motionshot: { casual: 26, average: 39, good: 53, great: 65, elite: 76 },
  reactive_tracking: { casual: 22, average: 34, good: 47, great: 60, elite: 72 },
  strafe_track: { casual: 24, average: 37, good: 50, great: 62, elite: 74 },
  circle_track: { casual: 30, average: 45, good: 60, great: 72, elite: 81 },
  smooth_precision_track: { casual: 24, average: 36, good: 49, great: 61, elite: 73 },
  air_track: { casual: 22, average: 33, good: 46, great: 58, elite: 70 },
  healthbar_track: { casual: 26, average: 40, good: 54, great: 66, elite: 77 },
};
