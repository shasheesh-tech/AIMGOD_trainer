export type Screen = 'dashboard' | 'arena_ready' | 'arena' | 'results' | 'history' | 'auth';

export type TrainingCategory =
  | 'flick'
  | 'tracking'
  | 'switching'
  | 'reaction'
  | 'survival';

export type ShootingMode =
  | 'static_practice'
  | 'gridshot'
  | 'sixshot'
  | 'spidershot'
  | 'microshot'
  | 'strafeshot'
  | 'motionshot'
  | 'reactive_tracking'
  | 'sequential_switching'
  | 'multi_target_switching'
  | 'priority_switching'
  | 'reactionshot'
  | 'reflexshot'
  | 'popup_reaction'
  | 'survivalshot'
  | 'falling_targets'
  | 'incoming_targets';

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

export const DEFAULT_CROSSHAIR: CrosshairStyle = 'plus';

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
  targetSize: TargetSize;
  /** Only used when targetSize === 'custom'. Virtual diameter in mm. */
  customSizeMm: number;
  arenaTheme: ArenaTheme;
  crosshair: CrosshairStyle;
  weapon: WeaponId;
}

export interface ModeMetrics {
  /** Flick / Switching: average milliseconds between consecutive successful hits */
  avgTimeBetweenHitsMs?: number;
  /** Tracking: percentage of session time crosshair stayed aligned on target */
  trackingAccuracy?: number;
  /** Tracking: total seconds aligned on target */
  trackingTimeSec?: number;
  /** Switching: out-of-sequence or non-priority target clicks */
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
}

export interface SessionResult {
  id: string;
  clientSubmissionId?: string;
  createdAt: string;
  config: SessionConfig;
  category?: TrainingCategory;
  score: number;
  accuracy: number; // percentage, e.g. 84.5
  hits: number;
  misses: number;
  totalShots: number;
  avgReactionTimeMs: number;
  modeMetrics?: ModeMetrics;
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
