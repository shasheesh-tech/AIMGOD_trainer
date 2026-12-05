import { ShootingMode, TrainingCategory } from '../types';

export type DifficultyTier = 'Standard' | 'Precision' | 'High Speed' | 'Extreme';

export interface CategoryDefinition {
  id: TrainingCategory;
  label: string;
  shortLabel: string;
  tagline: string;
}

export interface ModeDefinition {
  id: ShootingMode;
  category: TrainingCategory;
  name: string;
  shortDesc: string;
  objective: string;
  targetBehavior: string;
  difficulty: DifficultyTier;
  /** Multiplier applied on top of the user's selected virtual target radius */
  radiusScale: number;
  /** True when the mode uses continuous crosshair-alignment tracking */
  isTracking?: boolean;
  /** Hint shown in HUD footer */
  hudHint: string;
}

export const TRAINING_CATEGORIES: CategoryDefinition[] = [
  {
    id: 'flick',
    label: 'Flick Training',
    shortLabel: 'Flick',
    tagline: 'Fast target acquisition, snapping, and micro-precision clicks',
  },
  {
    id: 'tracking',
    label: 'Tracking Training',
    shortLabel: 'Tracking',
    tagline: 'Smooth continuous crosshair alignment on moving targets',
  },
  {
    id: 'switching',
    label: 'Target Switching',
    shortLabel: 'Switching',
    tagline: 'Rapid transitions, sequence discipline, and priority recognition',
  },
  {
    id: 'reaction',
    label: 'Reaction Training',
    shortLabel: 'Reaction',
    tagline: 'Raw stimulus reaction speed and narrow-window precision',
  },
  {
    id: 'survival',
    label: 'Survival Challenges',
    shortLabel: 'Survival',
    tagline: 'Escalating threat waves, falling arcs, and breach defense',
  },
];

export const TRAINING_MODES: ModeDefinition[] = [
  // ── 01. FLICK TRAINING ────────────────────────────────────────────────
  {
    id: 'gridshot',
    category: 'flick',
    name: 'Gridshot',
    shortDesc: '3 simultaneous targets across a 4×4 tactical grid.',
    objective: 'Eliminate as many targets as possible in rapid succession.',
    targetBehavior: '4×4 grid cell spawning with instant cell replacement.',
    difficulty: 'Standard',
    radiusScale: 1.0,
    hudHint: 'CLICK GRID TARGETS RAPIDLY • AVOID MISSES',
  },
  {
    id: 'sixshot',
    category: 'flick',
    name: 'Sixshot',
    shortDesc: '6 small precision targets active simultaneously.',
    objective: 'Chain clean, accurate flicks across smaller targets.',
    targetBehavior: '6 compact randomized targets with instant respawn.',
    difficulty: 'Precision',
    radiusScale: 0.58,
    hudHint: 'SIX COMPACT TARGETS • PRIORITIZE ACCURACY',
  },
  {
    id: 'spidershot',
    category: 'flick',
    name: 'Spidershot',
    shortDesc: 'Alternates between center anchor and wide outer positions.',
    objective: 'Build consistent wide-flick and recentering muscle memory.',
    targetBehavior: 'Alternating center-to-perimeter wide-span spawning.',
    difficulty: 'High Speed',
    radiusScale: 0.85,
    hudHint: 'FLICK OUTER TARGET THEN RECENTER',
  },
  {
    id: 'microshot',
    category: 'flick',
    name: 'Microshot',
    shortDesc: 'Tiny targets clustered tightly for fine micro-adjustments.',
    objective: 'Refine pixel-level micro-corrections under strict miss penalty.',
    targetBehavior: '3 miniature targets inside a tight central cluster.',
    difficulty: 'Extreme',
    radiusScale: 0.44,
    hudHint: 'TINY TARGETS • MICRO-ADJUSTMENTS ONLY',
  },
  {
    id: 'static_practice',
    category: 'flick',
    name: 'Static Practice',
    shortDesc: 'Classic AimGOD 3-target free-space static drill.',
    objective: 'Consistent baseline flicking with speed bonus scoring.',
    targetBehavior: '3 randomized static targets across the arena wall.',
    difficulty: 'Standard',
    radiusScale: 1.0,
    hudHint: 'CLICK TARGETS = HIT • CLICK WALL = MISS',
  },

  // ── 02. TRACKING TRAINING ─────────────────────────────────────────────
  {
    id: 'strafeshot',
    category: 'tracking',
    name: 'Strafeshot',
    shortDesc: 'Horizontal left-to-right target strafing at varying speeds.',
    objective: 'Keep your crosshair glued to the horizontally strafing target.',
    targetBehavior: 'Continuous horizontal strafing with variable speeds.',
    difficulty: 'Standard',
    radiusScale: 1.15,
    isTracking: true,
    hudHint: 'KEEP CROSSHAIR ON TARGET (HOLD CLICK OR HOVER TO TRACK)',
  },
  {
    id: 'motionshot',
    category: 'tracking',
    name: 'Motionshot',
    shortDesc: 'Multi-axis curved, diagonal, and vertical trajectories.',
    objective: 'Track smooth multi-directional target paths continuously.',
    targetBehavior: 'Horizontal, vertical, diagonal, and Lissajous curves.',
    difficulty: 'High Speed',
    radiusScale: 1.1,
    isTracking: true,
    hudHint: 'FOLLOW CURVED & DIAGONAL PATHS SMOOTHLY',
  },
  {
    id: 'reactive_tracking',
    category: 'tracking',
    name: 'Reactive Tracking',
    shortDesc: 'Unpredictable direction reversals and velocity bursts.',
    objective: 'React instantly to sudden strafe reversals without overshooting.',
    targetBehavior: 'Organic jukes with sudden acceleration & deceleration.',
    difficulty: 'Extreme',
    radiusScale: 1.05,
    isTracking: true,
    hudHint: 'REACT TO SUDDEN JUKES • STAY ALIGNED',
  },

  // ── 03. TARGET SWITCHING ──────────────────────────────────────────────
  {
    id: 'sequential_switching',
    category: 'switching',
    name: 'Sequential Switching',
    shortDesc: 'Eliminate numbered targets in strict 1 → 2 → 3 → 4 order.',
    objective: 'Read ahead and switch cleanly in sequence without misclicks.',
    targetBehavior: '4 numbered targets; wrong order incurs a penalty.',
    difficulty: 'Precision',
    radiusScale: 0.95,
    hudHint: 'SHOOT IN EXACT ORDER: 1 → 2 → 3 → 4',
  },
  {
    id: 'multi_target_switching',
    category: 'switching',
    name: 'Multi-Target Switching',
    shortDesc: '5 drifting targets requiring rapid consecutive transfers.',
    objective: 'Minimize transfer time between multiple spread targets.',
    targetBehavior: '5 gently drifting targets with immediate replacement.',
    difficulty: 'High Speed',
    radiusScale: 0.9,
    hudHint: 'SNAP BETWEEN TARGETS • MINIMIZE SWITCH TIME',
  },
  {
    id: 'priority_switching',
    category: 'switching',
    name: 'Priority Target Switching',
    shortDesc: 'Multiple targets present; eliminate only the highlighted mark.',
    objective: 'Identify and switch to the shifting priority target immediately.',
    targetBehavior: '4 targets; active priority mark shifts on each kill.',
    difficulty: 'High Speed',
    radiusScale: 0.95,
    hudHint: 'ELIMINATE HIGHLIGHTED ★ PRIORITY TARGET ONLY',
  },

  // ── 04. REACTION TRAINING ─────────────────────────────────────────────
  {
    id: 'reactionshot',
    category: 'reaction',
    name: 'Reactionshot',
    shortDesc: 'Clear arena followed by sudden single-target stimulus.',
    objective: 'Achieve the fastest pure stimulus-to-click reaction time.',
    targetBehavior: 'Random delay (0.6s–1.8s) before sudden single spawn.',
    difficulty: 'Standard',
    radiusScale: 0.95,
    hudHint: 'WAIT ON CLEAR WALL • CLICK THE INSTANT IT APPEARS',
  },
  {
    id: 'reflexshot',
    category: 'reaction',
    name: 'Reflexshot',
    shortDesc: 'Small targets that vanish after a tightening time window.',
    objective: 'Hit fleeting targets before their visibility window expires.',
    targetBehavior: 'Limited lifetime (950ms → 520ms adaptive window).',
    difficulty: 'Extreme',
    radiusScale: 0.68,
    hudHint: 'HIT BEFORE TARGET EXPIRES • WINDOWS TIGHTEN',
  },
  {
    id: 'popup_reaction',
    category: 'reaction',
    name: 'Pop-up Reaction',
    shortDesc: 'Targets suddenly pop up from randomized angles and timings.',
    objective: 'Identify sudden pop-up targets and eliminate immediately.',
    targetBehavior: 'Quick pop-up emergence at irregular intervals.',
    difficulty: 'High Speed',
    radiusScale: 0.85,
    hudHint: 'ELIMINATE POP-UP TARGETS BEFORE THEY RETRACT',
  },

  // ── 05. SURVIVAL CHALLENGES ───────────────────────────────────────────
  {
    id: 'survivalshot',
    category: 'survival',
    name: 'Survivalshot',
    shortDesc: 'Outer waves converge toward the central danger zone.',
    objective: 'Stop incoming targets before they breach the central zone.',
    targetBehavior: 'Perimeter spawns closing in on center at escalating pace.',
    difficulty: 'High Speed',
    radiusScale: 0.95,
    hudHint: 'STOP TARGETS BEFORE THEY REACH THE CENTRAL DANGER ZONE',
  },
  {
    id: 'falling_targets',
    category: 'survival',
    name: 'Falling Targets',
    shortDesc: 'Targets descend from the upper range at varied speeds.',
    objective: 'Intercept falling targets before they drop out of bounds.',
    targetBehavior: 'Upper-edge spawns falling downward with escalating cadence.',
    difficulty: 'Standard',
    radiusScale: 0.95,
    hudHint: 'INTERCEPT FALLING TARGETS BEFORE THEY ESCAPE BOTTOM',
  },
  {
    id: 'incoming_targets',
    category: 'survival',
    name: 'Incoming Targets',
    shortDesc: '3D targets rush from deep range straight toward you.',
    objective: 'Prioritize closest threats before they breach player depth.',
    targetBehavior: '3D forward approach from z = -12 toward camera.',
    difficulty: 'Extreme',
    radiusScale: 0.95,
    hudHint: 'PRIORITIZE CLOSEST TARGETS RUSHING TOWARD YOU',
  },
];

export function getModeDefinition(mode: ShootingMode): ModeDefinition {
  return (
    TRAINING_MODES.find((m) => m.id === mode) ??
    TRAINING_MODES.find((m) => m.id === 'static_practice')!
  );
}

export function getCategoryDefinition(category: TrainingCategory): CategoryDefinition {
  return (
    TRAINING_CATEGORIES.find((c) => c.id === category) ??
    TRAINING_CATEGORIES[0]
  );
}

export function getModesByCategory(category: TrainingCategory): ModeDefinition[] {
  return TRAINING_MODES.filter((m) => m.category === category);
}
