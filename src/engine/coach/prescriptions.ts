import type {
  DifficultyPreset,
  SessionDuration,
  SessionResult,
  ShootingMode,
  TargetSize,
} from '../../types';
import { getModeDefinition } from '../modes';
import type { PlaylistStep, TrainingPlaylist } from '../playlists';
import type { SkillProfileResult } from '../rating/skillProfile';
import type { SessionCoachSummary } from './insightEngine';
import type { CoachSignalTag } from './knowledgePack';

export interface PrescribedDrillSlot {
  slotIndex: number;
  role: 'Warm-Up Control' | 'Targeted Bottleneck' | 'Transfer & Tempo';
  mode: ShootingMode;
  modeName: string;
  duration: SessionDuration;
  difficulty: DifficultyPreset;
  targetSize: TargetSize;
  reason: string;
  focusGoal: string;
}

export interface PrescribedTrainingBlock {
  playlist: TrainingPlaylist;
  queue: PlaylistStep[];
  headline: string;
  rationale: string;
  slots: PrescribedDrillSlot[];
}

const SIGNAL_TO_DRILL: Record<
  CoachSignalTag,
  {
    mode: ShootingMode;
    duration: SessionDuration;
    difficulty: DifficultyPreset;
    targetSize: TargetSize;
    reason: string;
    goal: string;
  }
> = {
  overflick: {
    mode: 'snap_tiles',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Elevated overshoot rate on flick approaches',
    goal: 'Brake smoothly before perimeter entry to hold overflicks < 30%',
  },
  underflick: {
    mode: 'wide_flick',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Frequent short-stops before target center',
    goal: 'Commit to one full-sweep flick arc across opposing range edges',
  },
  edge_hits: {
    mode: 'microshot',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'small',
    reason: 'Mean click offset lands near target edges',
    goal: 'Pause ~25ms to confirm inner-core alignment before firing',
  },
  speed_headroom: {
    mode: 'speed_switch',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'High core accuracy leaves clear room to accelerate tempo',
    goal: 'Push target-to-target cadence ~10% faster while keeping >= 90% accuracy',
  },
  quadrant_bias: {
    mode: 'spidershot',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Misses clustered heavily toward one range side',
    goal: 'Center wrist pivot and snap cleanly into weaker perimeter corners',
  },
  path_noise: {
    mode: 'snap_tiles',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Curved cursor trajectories or frequent direction reversals',
    goal: 'Trace razor-straight lines from spawn to core',
  },
  fatigue_taper: {
    mode: 'streak_mode',
    duration: 60,
    difficulty: 'easy',
    targetSize: 'medium',
    reason: 'Pace dipped in the closing third of the run',
    goal: 'Maintain relaxed mouse grip and even rhythm through 60s',
  },
  rhythm_variance: {
    mode: 'streak_mode',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'High split-time variance between kills',
    goal: 'Build a steady metronome click cadence without stalled pauses',
  },
  tracking_lag: {
    mode: 'strafe_track',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Crosshair trails behind moving target reversals',
    goal: 'React immediately on strafe flips to tighten velocity match',
  },
  tracking_lead: {
    mode: 'circle_track',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Crosshair over-predicts and leads ahead of target motion',
    goal: 'Stay glued smoothly to current target velocity rather than guessing turns',
  },
  strafe_recovery: {
    mode: 'reactive_tracking',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Slow re-acquisition after target breaks alignment',
    goal: 'Recover center lock smoothly under unpredictable acceleration',
  },
  switch_waste: {
    mode: 'sequential_switching',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Wasted shots or missed first clicks during target transfers',
    goal: 'Land first-shot switch eliminations >= 85%',
  },
  priority_error: {
    mode: 'priority_switching',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Priority order clicks slowed chain flow',
    goal: 'Identify highlighted next target before releasing trigger',
  },
  reaction_lapse: {
    mode: 'reflexshot',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Slow reaction outliers or expired response windows',
    goal: 'React cleanly from relaxed neutral posture within 450ms',
  },
  anticipation_error: {
    mode: 'decision_shot',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Early impulsive clicks or decoy hits detected',
    goal: 'Verify valid target color before firing with zero decoy hits',
  },
  pressure_drop: {
    mode: 'shrinking_time',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Accuracy dropped as active waves accelerated',
    goal: 'Hold composure and clean clicks under tightening time limits',
  },
  plateau: {
    mode: 'reading_wall',
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: 'Consistent plateau across recent comparable runs',
    goal: 'Introduce gentle dynamic reads to break cadence habits',
  },
};

function pickFallbackDrillForAxis(axis?: string): ShootingMode {
  switch (axis) {
    case 'precision':
      return 'sixshot';
    case 'speed':
      return 'gridshot';
    case 'tracking':
      return 'smooth_precision_track';
    case 'switching':
      return 'multi_target_switching';
    case 'reaction':
      return 'popup_reaction';
    case 'consistency':
      return 'streak_mode';
    default:
      return 'static_practice';
  }
}

export function buildPrescribedTrainingBlock(
  currentSession: SessionResult,
  coachSummary: SessionCoachSummary,
  skillProfile: SkillProfileResult
): PrescribedTrainingBlock {
  const currentMode = currentSession.config.mode;
  const currentDef = getModeDefinition(currentMode);

  // Slot 1: Controlled Warm-up / Form Reset
  const warmupMode: ShootingMode = currentDef.isTracking
    ? 'circle_track'
    : currentMode === 'static_practice'
      ? 'snap_tiles'
      : 'static_practice';

  // Slot 2: Primary Bottleneck from detected signal tags or weakest skill axis (if enough data)
  const primarySignal = coachSummary.signalTags[0];
  let focusConfig = primarySignal ? SIGNAL_TO_DRILL[primarySignal] : null;
  if (!focusConfig) {
    const fallbackAxisMode = skillProfile.hasEnoughDataForOverall
      ? pickFallbackDrillForAxis(skillProfile.weakestAxis?.axis)
      : currentMode === 'gridshot'
        ? 'sixshot'
        : 'gridshot';
    focusConfig = {
      mode: fallbackAxisMode,
      duration: 30,
      difficulty: 'standard',
      targetSize: fallbackAxisMode === 'sixshot' ? 'small' : 'medium',
      reason: skillProfile.weakestAxis
        ? `Lowest active skill axis (${skillProfile.weakestAxis.label})`
        : 'Complementary precision and transition calibration',
      goal: 'Focus on smooth visual confirmation paired with steady cadence',
    };
  }

  // Avoid duplicate mode across slots
  let slot2Mode = focusConfig.mode;
  if (slot2Mode === warmupMode) {
    slot2Mode = currentDef.isTracking ? 'reactive_tracking' : 'sixshot';
  }

  // Slot 3: Dynamic Transfer / Integration drill
  const slot3Candidates: ShootingMode[] = currentDef.isTracking
    ? ['evasive_switch', 'healthbar_track', 'reactive_tracking']
    : [
        currentMode === 'multi_target_switching' ? 'reading_wall' : 'multi_target_switching',
        currentMode === 'reading_wall' ? 'speed_switch' : 'reading_wall',
        'wall_cluster',
      ];
  const slot3Mode: ShootingMode =
    slot3Candidates.find((m) => m !== slot2Mode && m !== warmupMode) ?? 'speed_switch';

  const slot1: PrescribedDrillSlot = {
    slotIndex: 1,
    role: 'Warm-Up Control',
    mode: warmupMode,
    modeName: getModeDefinition(warmupMode).name,
    duration: 30,
    difficulty: 'easy',
    targetSize: 'medium',
    reason: 'Establish clean straight-line tracking/cursor feel without speed panic',
    focusGoal: 'Aim for >= 93% accuracy before accelerating pace',
  };

  const slot2: PrescribedDrillSlot = {
    slotIndex: 2,
    role: 'Targeted Bottleneck',
    mode: slot2Mode,
    modeName: getModeDefinition(slot2Mode).name,
    duration: focusConfig.duration,
    difficulty: focusConfig.difficulty,
    targetSize: focusConfig.targetSize,
    reason: focusConfig.reason,
    focusGoal: focusConfig.goal,
  };

  const slot3: PrescribedDrillSlot = {
    slotIndex: 3,
    role: 'Transfer & Tempo',
    mode: slot3Mode,
    modeName: getModeDefinition(slot3Mode).name,
    duration: 30,
    difficulty: 'standard',
    targetSize: 'medium',
    reason: `Apply ${getModeDefinition(slot2Mode).name} control under live multi-target pressure`,
    focusGoal: 'Re-test tempo and first-shot cleanliness against your baseline',
  };

  const slots = [slot1, slot2, slot3];
  const queue: PlaylistStep[] = slots.map((s) => ({
    mode: s.mode,
    duration: s.duration,
    difficulty: s.difficulty,
  }));

  const playlist: TrainingPlaylist = {
    id: `coach_block_${currentMode}`,
    name: `Coach Custom Block (${getModeDefinition(currentMode).name})`,
    tagline: `3-drill micro-block targeting ${slot2.modeName} mechanics.`,
    steps: queue,
  };

  const headline = primarySignal
    ? `Targeted 3-Drill Fix: ${slot2.modeName}`
    : `Balanced 3-Drill Progression Block`;
  const rationale = `Warm up control in ${slot1.modeName}, isolate ${focusConfig.reason.toLowerCase()} in ${slot2.modeName}, then transfer under live pressure in ${slot3.modeName}.`;

  return {
    playlist,
    queue,
    headline,
    rationale,
    slots,
  };
}
