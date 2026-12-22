import type { DifficultyPreset, ShootingMode, TrainingCategory } from '../../types';

export type DifficultyTier = 'Standard' | 'Precision' | 'High Speed' | 'Extreme';

export type ScenarioSubcategory =
  | 'static_clicking'
  | 'dynamic_clicking'
  | 'smooth_tracking'
  | 'reactive_tracking'
  | 'speed_switching'
  | 'evasive_switching'
  | 'reflex_timing'
  | 'visual_cognition'
  | 'peripheral_awareness'
  | 'pressure_defense'
  | 'streak_consistency';

export type SkillTag =
  | 'speed_clicking'
  | 'precision_clicking'
  | 'micro_adjustment'
  | 'wide_angle_flick'
  | 'dynamic_read'
  | 'smooth_control'
  | 'reactive_tracking'
  | 'vertical_control'
  | 'transition_speed'
  | 'priority_cognition'
  | 'track_to_switch'
  | 'raw_reaction'
  | 'go_nogo_decision'
  | 'peripheral_awareness'
  | 'pressure_triage';

export type SpawnPattern =
  | 'grid_cells'
  | 'switch_grid_4x4'
  | 'wall_cluster'
  | 'random_region'
  | 'spidershot_alternate'
  | 'headshot_line'
  | 'wide_opposite_edges'
  | 'peripheral_edges'
  | 'perimeter_approach'
  | 'upper_drop'
  | 'deep_corridor'
  | 'cover_peek'
  | 'center_track';

export type TargetBehavior =
  | 'static'
  | 'linear_strafe'
  | 'orbit_ellipse'
  | 'lissajous'
  | 'reactive_juke'
  | 'air_arc'
  | 'bounce_2d'
  | 'approach_center'
  | 'fall'
  | 'incoming'
  | 'peek_cover';

export interface RespawnRule {
  type: 'instant' | 'delayed' | 'random_delay' | 'wave_clear';
  delayMs?: number;
  minDelayMs?: number;
  maxDelayMs?: number;
  avoidLastKill?: boolean;
}

export interface ScoringRule {
  baseHitPoints: number;
  speedBonusMax: number;
  /** Decision/reaction interval <= fastMs earns 100% of speedBonusMax */
  speedBonusFastMs?: number;
  /** Decision/reaction interval >= slowMs earns 0% of speedBonusMax */
  speedBonusSlowMs?: number;
  speedBonusWindowMs?: number;
  missPenalty: number;
  decoyPenalty: number;
  wrongPenalty: number;
  escapePenalty?: number;
  /** Streak mode multiplier scaling: every N consecutive hits bumps multiplier up to maxMultiplier */
  streakStep?: number;
  maxMultiplier?: number;
  /** Tracking continuous score rate */
  timeOnTargetPtsPerSec?: number;
  killBonus?: number;
  /** Speed switching rapid-transfer bonus */
  comboWindowMs?: number;
  comboBonus?: number;
}

export interface DifficultyModifiers {
  sizeMult: number;
  speedMult: number;
  countDelta: number;
  ttlMult: number;
  hpMult: number;
}

export interface SpawnBounds {
  xBound: number;
  yMin: number;
  yMax: number;
  z: number;
  /** Minimum separation multiplier applied to effectiveRadius (defaults to 4.5) */
  minGapMult?: number;
}

export type EndCondition =
  | { type: 'timer' }
  | { type: 'lives'; maxMisses: number }
  | { type: 'target_count'; count: number };

export interface ScenarioDefinition {
  id: ShootingMode;
  name: string;
  category: TrainingCategory;
  subcategory: ScenarioSubcategory;
  skillTags: SkillTag[];
  /** Relative contribution per skill tag for future AI Coach analytics (values sum ~1.0) */
  skillWeights: Partial<Record<SkillTag, number>>;
  difficulty: DifficultyTier;
  shortDesc: string;
  objective: string;
  targetBehavior: string;
  goodFor: string;
  hudHint: string;
  isTracking: boolean;
  /** Existing 17 modes keep backward-compatible Standard preset behavior */
  isLegacyPreserved: boolean;
  /** True when the mode can serve as an official assessment scenario */
  isBenchmarkEligible: boolean;
  recommendedDuration: 30 | 60 | 90;
  /** Optional ranked default diameter in mm (defaults to 120mm; 150mm for Reaction) */
  defaultDiameterMm?: number;
  radiusScale: number;
  baseCount: number;
  spawnPattern: SpawnPattern;
  behavior: TargetBehavior;
  spawnBounds: SpawnBounds;
  speedRange: [number, number];
  respawn: RespawnRule;
  /** Lifetime/TTL in ms when timed, undefined otherwise */
  lifetimeMs?: number;
  /** Adaptive or time-based TTL decay config */
  ttlDecay?: {
    minTtlMs: number;
    stepPerHitMs?: number;
    decayPerSecMs?: number;
  };
  /** Target HP (used by tracking & track_then_switch modes) */
  hp?: number;
  hpDrainPerSec?: number;
  hpRegenPerSec?: number;
  /** Probability [0..1] of spawning a Go/No-Go decoy target */
  decoyChance?: number;
  /** Renders opaque tactical cover pillars on the range */
  hasCoverPillars?: boolean;
  /** Switching & sequential wave rules */
  isSequentialWave?: boolean;
  isPriorityWave?: boolean;
  scoring: ScoringRule;
  endConditions: EndCondition[];
  presets: Record<DifficultyPreset, DifficultyModifiers>;
}

export const DEFAULT_PRESETS: Record<DifficultyPreset, DifficultyModifiers> = {
  easy: { sizeMult: 1.2, speedMult: 0.8, countDelta: 0, ttlMult: 1.25, hpMult: 0.85 },
  standard: { sizeMult: 1.0, speedMult: 1.0, countDelta: 0, ttlMult: 1.0, hpMult: 1.0 },
  hard: { sizeMult: 0.78, speedMult: 1.25, countDelta: 0, ttlMult: 0.78, hpMult: 1.2 },
};

export interface SubcategoryMeta {
  id: ScenarioSubcategory;
  label: string;
  parentCategory: TrainingCategory;
}

export const SCENARIO_SUBCATEGORIES: SubcategoryMeta[] = [
  { id: 'static_clicking', label: 'Static Clicking', parentCategory: 'flick' },
  { id: 'dynamic_clicking', label: 'Dynamic Clicking', parentCategory: 'flick' },
  { id: 'smooth_tracking', label: 'Smooth Tracking', parentCategory: 'tracking' },
  { id: 'reactive_tracking', label: 'Reactive Tracking', parentCategory: 'tracking' },
  { id: 'speed_switching', label: 'Speed Switching', parentCategory: 'switching' },
  { id: 'evasive_switching', label: 'Evasive Switching', parentCategory: 'switching' },
  { id: 'reflex_timing', label: 'Reflex Timing', parentCategory: 'reaction' },
  { id: 'visual_cognition', label: 'Visual Go/No-Go', parentCategory: 'reaction' },
  { id: 'peripheral_awareness', label: 'Peripheral Scan', parentCategory: 'reaction' },
  { id: 'pressure_defense', label: 'Pressure Defense', parentCategory: 'survival' },
  { id: 'streak_consistency', label: 'Streak Discipline', parentCategory: 'survival' },
];
