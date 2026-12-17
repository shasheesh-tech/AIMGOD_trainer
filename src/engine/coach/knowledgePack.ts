import type { ShootingMode } from '../../types';

export type CoachSignalTag =
  | 'overflick'
  | 'underflick'
  | 'edge_hits'
  | 'speed_headroom'
  | 'quadrant_bias'
  | 'path_noise'
  | 'fatigue_taper'
  | 'rhythm_variance'
  | 'tracking_lag'
  | 'tracking_lead'
  | 'strafe_recovery'
  | 'switch_waste'
  | 'priority_error'
  | 'reaction_lapse'
  | 'anticipation_error'
  | 'pressure_drop'
  | 'plateau';

export interface CoachKnowledgeRule {
  id: string;
  title: string;
  signalTags: CoachSignalTag[];
  cue: string;
  rationale: string;
  recommendedModes: ShootingMode[];
}

/**
 * Compact curated FPS mechanics knowledge pack shared by P3 deterministic
 * insights and P4 LLM retrieval (retaining <= 3 rules per context for token economy).
 */
export const COACH_KNOWLEDGE_PACK: readonly CoachKnowledgeRule[] = [
  {
    id: 'k_overflick_decel',
    title: 'Stopping Power & Deceleration Window',
    signalTags: ['overflick', 'path_noise'],
    cue: 'Initiate braking ~15–20% before target perimeter rather than reacting after passing center.',
    rationale:
      'High overshoot stems from excessive ballistic peak velocity paired with late visual braking; isolated single-target drills rebuild clean one-motion stops.',
    recommendedModes: ['snap_tiles', 'reading_wall', 'static_practice'],
  },
  {
    id: 'k_underflick_commit',
    title: 'Initial Flick Commitment',
    signalTags: ['underflick'],
    cue: 'Drive the primary flick confidently across 90–100% of distance on a single arc, saving tiny wrist motion only for final settling.',
    rationale:
      'Consistent undershooting creates double-stepped flicks that spike acquisition latency and force micro-corrections on every target.',
    recommendedModes: ['wide_flick', 'spidershot', 'gridshot'],
  },
  {
    id: 'k_center_confirm',
    title: 'Visual Confirmation Before Click',
    signalTags: ['edge_hits', 'switch_waste'],
    cue: 'Delay click release by ~25ms until crosshair sits inside the inner target core rather than clicking at perimeter entry.',
    rationale:
      'High edge-offset percentages signal premature trigger timing during fast flicks and cause streak-breaking misses on smaller hitboxes.',
    recommendedModes: ['microshot', 'headshot_line', 'long_range_micro'],
  },
  {
    id: 'k_speed_push',
    title: 'Tempo Push With High Precision Headroom',
    signalTags: ['speed_headroom', 'plateau'],
    cue: 'With bullseye hits and accuracy already high, push target-to-target cadence ~10% faster and accept slightly looser core margins.',
    rationale:
      'Over-confirming safe clicks caps hits/sec plateaus. Controlled speed-push drills break ceiling plateaus while keeping form intact.',
    recommendedModes: ['gridshot', 'wall_cluster', 'speed_switch'],
  },
  {
    id: 'k_endurance_relax',
    title: 'Grip Tension & Late-Set Endurance',
    signalTags: ['fatigue_taper', 'rhythm_variance'],
    cue: 'Exhale between bursts and lighten mouse grip pressure after the 15-second mark to prevent forearm lockup.',
    rationale:
      'Pace declines in the final third of timed sets and high split variance typically come from static isometric tension building under speed pressure.',
    recommendedModes: ['streak_mode', 'multi_target_switching', 'circle_track'],
  },
  {
    id: 'k_quadrant_symmetry',
    title: 'Directional Bias Correction',
    signalTags: ['quadrant_bias'],
    cue: 'Re-center forearm pivot posture and sweep intentionally into your weaker screen quadrant during warm-up sets.',
    rationale:
      'Clustered misses on one side or vertical half indicate wrist/arm range-of-motion asymmetry near desk pivot limits.',
    recommendedModes: ['wide_flick', 'peripheral_detection', 'spidershot'],
  },
  {
    id: 'k_tracking_smooth',
    title: 'Velocity Matching & Strafe Reacquisition',
    signalTags: ['tracking_lag', 'tracking_lead', 'strafe_recovery'],
    cue: 'Read target shoulder velocity before switching direction; avoid predicting flips early when targets juke.',
    rationale:
      'Leading predicts phantom turns while lagging falls behind reversals. Smooth orbital + reactive tracking train crisp velocity matching.',
    recommendedModes: ['smooth_precision_track', 'strafe_track', 'reactive_tracking'],
  },
  {
    id: 'k_switching_transfer',
    title: 'Pre-Scan Next Target Before Elimination',
    signalTags: ['switch_waste', 'priority_error'],
    cue: 'Use peripheral vision to lock target N+1 while finishing target N, firing one clean confirming shot per switch.',
    rationale:
      'Wasted misses between switches and priority errors happen when eyes stay fixed on an exploding target before planning the transfer vector.',
    recommendedModes: ['sequential_switching', 'priority_switching', 'evasive_switch'],
  },
  {
    id: 'k_reaction_discipline',
    title: 'Go/No-Go Visual Trigger Control',
    signalTags: ['reaction_lapse', 'anticipation_error', 'pressure_drop'],
    cue: 'Stay relaxed at neutral crosshair readiness and confirm color/target identity cleanly instead of twitch-pre-firing.',
    rationale:
      'False-start anticipations and decoy hits point to impulsive clicking before visual classification completes.',
    recommendedModes: ['decision_shot', 'reflexshot', 'shrinking_time'],
  },
];

export function retrieveKnowledgeRules(
  tags: CoachSignalTag[],
  limit = 3
): CoachKnowledgeRule[] {
  if (tags.length === 0) return COACH_KNOWLEDGE_PACK.slice(0, limit);
  const tagSet = new Set(tags);
  const scored = COACH_KNOWLEDGE_PACK.map((rule) => {
    const overlap = rule.signalTags.filter((t) => tagSet.has(t)).length;
    return { rule, overlap };
  })
    .filter((item) => item.overlap > 0)
    .sort((a, b) => b.overlap - a.overlap);
  return scored.slice(0, limit).map((s) => s.rule);
}
