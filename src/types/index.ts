export type Screen = 'dashboard' | 'arena_ready' | 'arena' | 'results' | 'history' | 'leaderboard' | 'auth';

export type TrainingCategory =
  | 'flick'
  | 'tracking'
  | 'switching'
  | 'reaction'
  | 'survival';

export type ShootingMode =
  // ── Category 01: Flick Training (5 existing + 6 new) ──
  | 'static_practice'
  | 'gridshot'
  | 'sixshot'
  | 'spidershot'
  | 'microshot'
  | 'snap_tiles'
  | 'reading_wall'
  | 'wall_cluster'
  | 'headshot_line'
  | 'long_range_micro'
  | 'wide_flick'
  // ── Category 02: Tracking Training (3 existing + 5 new) ──
  | 'strafeshot'
  | 'motionshot'
  | 'reactive_tracking'
  | 'strafe_track'
  | 'circle_track'
  | 'smooth_precision_track'
  | 'air_track'
  | 'healthbar_track'
  // ── Category 03: Target Switching (3 existing + 3 new) ──
  | 'sequential_switching'
  | 'multi_target_switching'
  | 'priority_switching'
  | 'speed_switch'
  | 'evasive_switch'
  | 'track_then_switch'
  // ── Category 04: Reaction Training (3 existing + 3 new) ──
  | 'reactionshot'
  | 'reflexshot'
  | 'popup_reaction'
  | 'decision_shot'
  | 'peripheral_detection'
  | 'flash_target'
  // ── Category 05: Survival Challenges (3 existing + 3 new) ──
  | 'survivalshot'
  | 'falling_targets'
  | 'incoming_targets'
  | 'shrinking_time'
  | 'streak_mode'
  | 'bot_peek';

export type DifficultyPreset = 'easy' | 'standard' | 'hard';

export type SessionDuration = 15 | 30 | 60 | 90 | 120 | 150 | 180;

export type TargetShape =
  | 'sphere'
  | 'box'
  | 'cylinder'
  | 'torus'
  | 'diamond'
  | 'triangle'
  | 'custom';

export type TargetSize = 'small' | 'medium' | 'large' | 'custom';

export type WeaponId = 'pistol' | 'assault_rifle' | 'sniper' | 'dmr';

/** Built-in & extensible session audio theme identifiers */
export type AudioThemeId = 'valorant' | 'cs2' | (string & {});

export const DEFAULT_AUDIO_THEME_ID: AudioThemeId = 'valorant';

export type ArenaTheme =
  | 'graybox_pro'
  | 'cyber_dark'
  | 'tactical_gray'
  | 'neon_grid'
  | 'void_space'
  | 'arctic_white'
  | 'ember_forge'
  | 'deep_ocean'
  | 'orbital_deck'
  | 'solar_sandstone';

export type CrosshairStyle =
  | 'dot'
  | 'plus'
  | 'diamond'
  | 'open_plus'
  | 'plus_no_center';

export type CrosshairSize = 'small' | 'medium' | 'large' | 'custom';

export const DEFAULT_ARENA_THEME: ArenaTheme = 'graybox_pro';
export const DEFAULT_CROSSHAIR: CrosshairStyle = 'plus';
export const DEFAULT_CROSSHAIR_COLOR = '#ef4444';
export const DEFAULT_TARGET_COLOR = '#0b0d13';
export const RANKED_STANDARD_DURATION: SessionDuration = 60;
export const RANKED_STANDARD_DIAMETER_MM = 120;

export const VISUAL_COLOR_PRESETS: { id: string; label: string; hex: string }[] = [
  { id: 'black', label: 'Stealth Black', hex: '#0b0d13' },
  { id: 'red', label: 'Tactical Red', hex: '#ef4444' },
  { id: 'cyan', label: 'Optic Cyan', hex: '#00f0ff' },
  { id: 'emerald', label: 'Laser Green', hex: '#00f59b' },
  { id: 'amber', label: 'Solar Amber', hex: '#ffaa00' },
  { id: 'coral', label: 'Tactical Coral', hex: '#ff5e7e' },
  { id: 'violet', label: 'Neon Violet', hex: '#b86bff' },
  { id: 'white', label: 'Pure White', hex: '#ffffff' },
];

export const CROSSHAIR_SIZE_PRESETS: Record<Exclude<CrosshairSize, 'custom'>, number> = {
  small: 20,
  medium: 32,
  large: 48,
};

export const CROSSHAIR_SIZE_MIN_PX = 12;
export const CROSSHAIR_SIZE_MAX_PX = 64;
export const DEFAULT_CROSSHAIR_SIZE: CrosshairSize = 'custom';
export const DEFAULT_CROSSHAIR_SIZE_PX = 16;
export const DEFAULT_FPS_SENSITIVITY = 0.5;
export const FPS_SENSITIVITY_MIN = 0;
export const FPS_SENSITIVITY_MAX = 5;
export const FPS_SENSITIVITY_STEP = 0.1;

export function clampFpsSensitivity(val: number): number {
  const safe = Number.isFinite(val) ? val : DEFAULT_FPS_SENSITIVITY;
  const clamped = Math.max(FPS_SENSITIVITY_MIN, Math.min(FPS_SENSITIVITY_MAX, safe));
  return Math.round(clamped * 10) / 10;
}

/**
 * Scale conversion: 1 virtual mm = 0.003 Three.js units.
 * Preset radii in scene units:
 *   small  = 60mm  → radius 0.09  (diameter 0.18)
 *   medium = 120mm → radius 0.18  (diameter 0.36)
 *   large  = 200mm → radius 0.30  (diameter 0.60)
 * Custom range: 30mm – 400mm → radius 0.045 – 0.60
 */
export const MM_TO_SCENE = 0.003 as const;

/** Virtual diameter in millimetres for each size preset */
export const SIZE_PRESETS: Record<Exclude<TargetSize, 'custom'>, number> = {
  small: 60,
  medium: 120,
  large: 200,
};

export const CUSTOM_SIZE_MIN_MM = 30;
export const CUSTOM_SIZE_MAX_MM = 400;
export const CUSTOM_SIZE_DEFAULT_MM = 120;

export interface SessionConfig {
  mode: ShootingMode;
  duration: SessionDuration;
  targetShape: TargetShape;
  customTargetUrl?: string;
  /** Visual target hex color override (does not alter hitbox or ranked eligibility) */
  targetColor?: string;
  targetSize: TargetSize;
  /** Only used when targetSize === 'custom'. Virtual diameter in mm. */
  customSizeMm: number;
  arenaTheme: ArenaTheme;
  crosshair: CrosshairStyle;
  /** Crosshair size preset ('small' | 'medium' | 'large' | 'custom') */
  crosshairSize?: CrosshairSize;
  /** Custom crosshair rendered diameter in px (12..64) */
  crosshairSizePx?: number;
  /** Visual crosshair hex color (does not alter ranked eligibility) */
  crosshairColor?: string;
  /** First-person Pointer Lock mouse sensitivity scale (0.0 .. 5.0; input preference only, Ranked-safe) */
  fpsSensitivity?: number;
  /** Session audio pack theme ID ('valorant' | 'cs2' | extensible; Ranked-safe) */
  audioTheme?: AudioThemeId;
  /** Optional custom PNG crosshair image URL */
  customCrosshairUrl?: string;
  weapon: WeaponId;
  /** Scenario Engine difficulty modifier preset (defaults to 'standard') */
  difficulty?: DifficultyPreset;
  /** Optional mechanical overrides (force session Unranked) */
  customTargetCount?: number;
  customSpeedMult?: number;
  /** Optional deterministic RNG seed for reproducible runs */
  seed?: number;
  /** Whether launched inside a ranked Benchmark assessment */
  isBenchmark?: boolean;
  /** Optional active routine playlist ID */
  playlistId?: string;
}

export interface TelemetrySessionSummary {
  meanErrorUnits: number;
  overflickRatio: number;
  underflickRatio: number;
  trackingMeanDeviation?: number;
  trackingBreaks?: number;
  decoyHits: number;
  peakStreak: number;
  maxComboMultiplier: number;
  seedUsed: number;
}

export interface ModeMetrics {
  /** Flick / Switching: average milliseconds between consecutive successful hits */
  avgTimeBetweenHitsMs?: number;
  /** Tracking: percentage of session time crosshair stayed aligned on target */
  trackingAccuracy?: number;
  /** Tracking: total seconds aligned on target */
  trackingTimeSec?: number;
  /** Switching / Cognition: out-of-sequence, non-priority, or decoy clicks */
  wrongSelections?: number;
  /** Reaction: fastest single reaction time in ms */
  fastestReactionMs?: number;
  /** Reaction: targets that expired before being hit */
  missedOpportunities?: number;
  /** Survival: targets eliminated */
  targetsEliminated?: number;
  /** Survival: targets that breached the danger zone / fell out of bounds */
  targetsEscaped?: number;
  /** Survival: peak difficulty multiplier reached */
  peakDifficulty?: number;
  /** Extended Scenario Engine telemetry */
  decoyHits?: number;
  peakStreak?: number;
  maxComboMultiplier?: number;
  meanErrorUnits?: number;
  overflickRatio?: number;
  trackingDeviation?: number;
  trackingBreaks?: number;
  /** Reaction: cumulative active seconds when >= 1 valid target was available on screen */
  activeTargetPresentSec?: number;
  /** Tracking HP shields: net damage efficiency percentage */
  damageEfficiencyPct?: number;
}

export interface PaceBucket5s {
  bucketIndex: number;
  startSec: number;
  endSec: number;
  hits: number;
  shots: number;
  hitsPerSec: number;
  accuracyPct: number | null;
}

export interface QuadrantMissCounts {
  tl: number;
  tr: number;
  bl: number;
  br: number;
}

export interface ComputedMetricsSummary {
  metricsVersion: string;
  // Universal
  score: number;
  hits: number;
  shots: number;
  accuracyPct: number | null;
  hitsPerSec: number;
  killsPerMin: number;
  scorePerMin: number;
  medianTtkMs: number | null;
  meanTtkMs: number | null;
  medianHitIntervalMs: number | null;
  timeToFirstShotMs: number | null;
  bestStreak: number;
  missesByQuadrant: QuadrantMissCounts;

  // Precision
  meanCenterOffsetPct: number | null;
  centerHitRatePct: number | null;
  shotDispersionNdc: number | null;

  // Movement
  reactionTimeMs: number | null; // spawn -> first intentional movement toward target
  acquisitionTimeMs: number | null; // spawn -> crosshair enters target radius
  overflickRatePct: number | null;
  underflickRatePct: number | null;
  meanOvershootMag: number | null;
  pathEfficiency: number | null; // straight-line / cursor traveled [0..1]
  directionReversalsPerKill: number | null;
  jerkSmoothnessScore: number | null; // 0..100 higher is smoother

  // Consistency & Endurance
  interHitCv: number | null;
  firstVsLastThirdPaceDeltaPct: number | null;
  firstVsLastThirdAccDeltaPct: number | null;
  paceBuckets5s: PaceBucket5s[];

  // Mode-specific
  onTargetPct: number | null;
  meanErrorNdc: number | null;
  leadLagBias: number | null; // + lead ahead of velocity, - lag behind velocity
  reacquisitionTimeMs: number | null;
  correctionFreqHz: number | null;

  switchTimeMs: number | null;
  firstShotSwitchAccPct: number | null;
  wastedShotsPerSwitch: number | null;
  meanSwitchDistNdc?: number | null;
  shortSwitchSharePct?: number | null;
  longSwitchSharePct?: number | null;

  reactionMedianMs: number | null;
  reactionIqrMs: number | null;
  anticipationCount: number;
  lapseCount: number;

  survivalSec: number | null;
  accuracyUnderPressurePct: number | null;
}

export interface CapturedTelemetrySummaryMeta {
  telemetryVersion: string;
  metricsVersion: string;
  interrupted: boolean;
  pauseCount: number;
  totalPausedMs: number;
  cursorSampleCount: number;
  refreshRateHz: number | null;
  viewport: { width: number; height: number };
  pointerType: string;
}

export interface RatingBreakdown {
  method: 'fitts_rate' | 'tracking_alignment' | 'track_then_switch';
  observedLabel: string;
  observedValue: number;
  accuracyPct: number;
  accuracyFactor: number;
  targetDiameterMm: number;
  effectiveDiameterMm: number;
  difficultyPreset: DifficultyPreset;
  fittsIdRef: number;
  fittsIdActual: number;
  sizeDiffMult: number;
  speedDiffMult: number;
  ttlDiffMult: number;
  difficultyMultiplier: number;
  adjustedValue: number;
  adjustedLabel: string;
  rating: number;
  tier: string;
  theoreticalCeiling60s?: number;
}

export interface ReplayTargetSpan {
  id: string;
  sMs: number;
  eMs: number;
  rNdc: number;
  decoy?: boolean;
  out: 'hit' | 'expired' | 'escaped' | 'decoy_hit' | 'active_end';
  path: [number, number, number][];
}

export interface ReplayShotEvent {
  tMs: number;
  x: number;
  y: number;
  hit: boolean;
  decoy?: boolean;
  wrong?: boolean;
  overflick?: number;
  prevX?: number;
  prevY?: number;
}

export interface SessionReplayData {
  durationMs: number;
  /** Packed cursor tuples: [dtMs, Math.round(xNdc*1000), Math.round(yNdc*1000)] */
  cursor: number[];
  targets: ReplayTargetSpan[];
  shots: ReplayShotEvent[];
}

export interface SessionResult {
  id: string;
  clientSubmissionId?: string;
  createdAt: string;
  config: SessionConfig;
  category?: TrainingCategory;
  difficulty?: DifficultyPreset;
  seed?: number;
  isBenchmark?: boolean;
  /** True when run used strict ranked standard settings (60s, standard preset, 120mm, uninterrupted) */
  isRankedEligible?: boolean;
  rankedReasons?: string[];
  interrupted?: boolean;
  /** 1 = legacy spawn-age speed bonus; 2 = active decision-interval speed bonus */
  scoringVersion?: number;
  score: number;
  modeRating?: number; // 0..100 interpolated difficulty-aware rating
  modeTier?: string; // Iron .. Celestial
  metricsVersion?: string;
  accuracy: number; // percentage, e.g. 84.5
  hits: number;
  misses: number;
  totalShots: number;
  avgReactionTimeMs: number;
  modeMetrics?: ModeMetrics;
  telemetrySummary?: TelemetrySessionSummary;
  computedMetrics?: ComputedMetricsSummary;
  telemetryMeta?: CapturedTelemetrySummaryMeta;
  /** Compact serialized telemetry snapshot kept for local Results Analysis charts & Replay */
  telemetrySnapshot?: {
    shotPoints: { x: number; y: number; hit: boolean; offsetPct?: number; ttkMs?: number; overflick?: number }[];
    trackingTrace?: { tSec: number; aligned: boolean; errorNdc: number }[];
    survivalEvents?: { tSec: number; kind: 'escape' | 'hit' }[];
    replay?: SessionReplayData;
  };
  syncStatus?: 'synced' | 'guest_local' | 'pending_retry';
}

export interface UserProfile {
  id: string;
  email: string;
  username: string;
  displayName?: string;
  isLoggedIn: boolean;
  authMode?: 'demo' | 'guest' | 'supabase';
}

export interface TrainingSummaryCategory {
  training_category: TrainingCategory;
  sessions: number;
  avg_score: number;
  best_score: number;
  avg_accuracy: number;
  avg_reaction_ms: number | null;
}

export interface TrainingSummaryMode {
  training_mode: ShootingMode;
  personal_best: number;
  sessions: number;
  avg_accuracy: number;
}

export interface TrainingSummary {
  window_days: number;
  total_sessions: number;
  overall_avg_accuracy: number | null;
  overall_avg_reaction_ms: number | null;
  categories: TrainingSummaryCategory[];
  modes: TrainingSummaryMode[];
}
