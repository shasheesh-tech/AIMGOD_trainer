import { ANALYTICS_CONFIG } from '../../config/analyticsConfig';
import type { ComputedMetricsSummary, RatingBreakdown, SessionResult, ShootingMode } from '../../types';
import { computeRollingBaseline } from '../baselines/computeBaselines';
import { getModeDefinition } from '../modes';
import { isSessionRankedEligible } from '../ranked';
import { getComparabilityKey } from '../rating/skillProfile';
import { RATING_CONFIG_STATUS } from '../rating/thresholds';
import { getScenarioDefinition } from '../scenarios/registry';
import {
  CoachKnowledgeRule,
  CoachSignalTag,
  retrieveKnowledgeRules,
} from './knowledgePack';

export interface SessionInsightItem {
  id: string;
  title: string;
  detail: string;
  cue?: string;
  kind: 'positive' | 'focus' | 'info' | 'descriptive';
  metricTag?: string;
  signalTag?: CoachSignalTag;
  recommendedMode?: ShootingMode;
}

export interface SessionCoachSummary {
  calibrationNotice: string;
  isFirstSessionsDescriptiveOnly: boolean;
  comparableSampleCount: number;
  signalTags: CoachSignalTag[];
  matchedRules: CoachKnowledgeRule[];
  insights: SessionInsightItem[];
  recommendedDrillId?: ShootingMode;
}

/**
 * Generates deterministic, non-judgmental performance insights grounded strictly
 * in observed telemetry metrics and the player's own comparable rolling baseline.
 * Never outputs "below average" or tier-based verdicts while ratings are PROVISIONAL
 * or comparable baseline sample count is below MIN_VALID_RUNS_FOR_VERDICT.
 */
export function generateSessionInsights(
  result: SessionResult,
  history: SessionResult[],
  ratingBreakdown?: RatingBreakdown
): SessionCoachSummary {
  const modeDef = getModeDefinition(result.config.mode);
  const scenario = getScenarioDefinition(result.config.mode);
  const cm: ComputedMetricsSummary | undefined = result.computedMetrics;
  const key = getComparabilityKey(result);
  const isTrackThenSwitch = result.config.mode === 'track_then_switch';
  const isRandomDelayDrill =
    scenario.respawn.type === 'random_delay' || scenario.behavior === 'peek_cover';
  const isMovingClickDrill =
    !modeDef.isTracking &&
    (scenario.behavior === 'bounce_2d' || scenario.behavior === 'peek_cover');
  const isMicroOrDeepDrill =
    scenario.radiusScale < 0.7 || scenario.spawnBounds.z < -1.0;
  const isTtlStrobeDrill = Boolean(scenario.lifetimeMs && scenario.lifetimeMs < 1150);
  const isRankedRun = isSessionRankedEligible(result);

  const normalizedAll = history.some(
    (r) =>
      r.id === result.id ||
      (result.clientSubmissionId && r.clientSubmissionId === result.clientSubmissionId)
  )
    ? history
    : [result, ...history];

  const validComparable = normalizedAll.filter(
    (r) => !r.interrupted && getComparabilityKey(r) === key
  );
  const priorComparable = validComparable.filter(
    (r) =>
      r.id !== result.id &&
      (!result.clientSubmissionId || r.clientSubmissionId !== result.clientSubmissionId)
  );
  const totalComparableCount = validComparable.length;

  const isDescriptiveOnly =
    RATING_CONFIG_STATUS.isProvisional ||
    totalComparableCount < ANALYTICS_CONFIG.MIN_VALID_RUNS_FOR_VERDICT;

  const calibrationNotice =
    totalComparableCount < ANALYTICS_CONFIG.MIN_VALID_RUNS_FOR_VERDICT
      ? `Descriptive briefing (${totalComparableCount}/${ANALYTICS_CONFIG.MIN_VALID_RUNS_FOR_VERDICT} comparable runs recorded). Tiers remain PROVISIONAL while calibration data accumulates.`
      : 'Tiers are marked PROVISIONAL while benchmarks calibrate. Coaching highlights use your exact telemetry and personal comparable rolling baseline.';

  const insights: SessionInsightItem[] = [];
  const signalTags: CoachSignalTag[] = [];
  let recommendedDrillId: ShootingMode | undefined;

  const pushTag = (tag: CoachSignalTag) => {
    if (!signalTags.includes(tag)) signalTags.push(tag);
  };

  if (result.interrupted) {
    insights.push({
      id: 'interrupted',
      title: 'Session Interrupted / Paused',
      detail:
        'A tab switch or pause event occurred. Active timing excludes paused wall time, and this run is excluded from personal baselines.',
      kind: 'info',
    });
  }

  // 1. Absolute performance snapshot (always factual, never comparative insults)
  const hitsPerSec =
    cm?.hitsPerSec ?? Number((result.hits / Math.max(1, result.config.duration)).toFixed(2));

  if (isTrackThenSwitch) {
    const onTgt = cm?.onTargetPct ?? result.modeMetrics?.trackingAccuracy ?? result.accuracy;
    const switchRate = Number((result.hits / Math.max(1, result.config.duration)).toFixed(2));
    insights.push({
      id: 'track-then-switch-snapshot',
      title: `Track+Switch Output: ${switchRate.toFixed(2)} switches/s at ${onTgt.toFixed(1)}% Beam`,
      detail: `Sustained ${onTgt.toFixed(1)}% alignment across moving shields (${result.hits} kills in ${result.config.duration}s${
        cm?.meanSwitchDistNdc ? `, mean travel ${cm.meanSwitchDistNdc.toFixed(2)} NDC` : ''
      }). Smooth beam control plus snappy transfers drive this rating.`,
      kind: 'descriptive',
      metricTag: `${switchRate.toFixed(2)}/s · ${onTgt.toFixed(0)}%`,
    });
  } else if (modeDef.isTracking) {
    const onTgt = cm?.onTargetPct ?? result.modeMetrics?.trackingAccuracy ?? result.accuracy;
    if (cm?.leadLagBias !== null && cm?.leadLagBias !== undefined) {
      if (cm.leadLagBias > 0.008) pushTag('tracking_lead');
      else if (cm.leadLagBias < -0.008) pushTag('tracking_lag');
    }
    if (cm?.reacquisitionTimeMs !== null && cm?.reacquisitionTimeMs !== undefined && cm.reacquisitionTimeMs >= 380) {
      pushTag('strafe_recovery');
      recommendedDrillId = recommendedDrillId ?? 'reactive_tracking';
    }
    insights.push({
      id: 'tracking-snapshot',
      title: `Tracking Alignment: ${onTgt.toFixed(1)}% On-Target`,
      detail:
        cm?.leadLagBias !== null && cm?.leadLagBias !== undefined
          ? cm.leadLagBias > 0.008
            ? `Crosshair leads ahead of target velocity (+${cm.leadLagBias.toFixed(3)}). Matching velocity smoothly extends unbroken lock windows.`
            : cm.leadLagBias < -0.008
              ? `Crosshair trails behind target reversals (${cm.leadLagBias.toFixed(3)}). Accelerate slightly sooner when targets switch direction.`
              : `Minimal velocity lag (${cm.leadLagBias.toFixed(3)}), keeping crosshair centered through motion.`
          : `Sustained ${onTgt.toFixed(1)}% alignment across ${result.config.duration}s (${result.hits} eliminations).`,
      kind: 'descriptive',
      metricTag: `${onTgt.toFixed(1)}% align`,
    });

    if (cm?.reacquisitionTimeMs !== null && cm?.reacquisitionTimeMs !== undefined && cm.reacquisitionTimeMs >= 380) {
      insights.push({
        id: 'strafe-reacq',
        title: `Strafe Reacquisition Latency (${cm.reacquisitionTimeMs}ms)`,
        detail: `Re-locking after losing target contact took a median ${cm.reacquisitionTimeMs}ms. Reactive Tracking sharpens direction-change recovery.`,
        kind: 'focus',
        metricTag: `${cm.reacquisitionTimeMs}ms reacq`,
        signalTag: 'strafe_recovery',
        recommendedMode: 'reactive_tracking',
      });
    }
  } else {
    const effMm = ratingBreakdown?.effectiveDiameterMm ?? Math.round(120 * scenario.radiusScale);
    const diffMultStr = ratingBreakdown
      ? `${effMm}mm eff · ${ratingBreakdown.difficultyMultiplier.toFixed(2)}x adj`
      : `${effMm}mm`;
    const rankedTag = isRankedRun ? 'Ranked' : 'Unranked';
    insights.push({
      id: 'pace-accuracy-snapshot',
      title: `Observed Output: ${hitsPerSec.toFixed(2)} hits/s at ${result.accuracy.toFixed(1)}% Accuracy`,
      detail: `${result.hits} clean hits from ${result.totalShots} shots over ${result.config.duration}s (${rankedTag}, ${diffMultStr}${
        cm?.medianHitIntervalMs ? `, ${cm.medianHitIntervalMs}ms median split` : ''
      }).`,
      kind: 'descriptive',
      metricTag: `${hitsPerSec.toFixed(2)} hits/s`,
    });
  }

  // 2. Telemetry-Backed Mechanical Findings
  if (!cm) {
    insights.push({
      id: 'legacy-telemetry',
      title: 'Limited Telemetry Recorded',
      detail:
        'This run was saved before high-frequency cursor and center-offset logging. Complete a new run to unlock overflick, path efficiency, and quadrant coaching.',
      kind: 'info',
    });
  } else {
    // Flick deceleration (ONLY evaluate on discrete flick/switch/reaction clicks — never flag tracking corrections as bad flicks!)
    const overflickCutoff =
      isMovingClickDrill || result.config.mode === 'spidershot' || result.config.mode === 'wide_flick'
        ? 50
        : 42;
    if (!modeDef.isTracking && cm.overflickRatePct !== null && cm.overflickRatePct >= overflickCutoff) {
      pushTag('overflick');
      recommendedDrillId = recommendedDrillId ?? 'snap_tiles';
      insights.push({
        id: 'overflick',
        title: `Overshoot Tendency (${cm.overflickRatePct.toFixed(0)}% Overflicks)`,
        detail:
          'Cursor crossed past target center before stopping on approach. Brake slightly earlier before perimeter entry rather than micro-reversing.',
        cue: 'Drill Snap Tiles (60s) aiming for crisp single-stop halts.',
        kind: 'focus',
        metricTag: `${cm.overflickRatePct.toFixed(0)}% overflick`,
        signalTag: 'overflick',
        recommendedMode: 'snap_tiles',
      });
    } else if (!modeDef.isTracking && cm.underflickRatePct !== null && cm.underflickRatePct >= overflickCutoff) {
      pushTag('underflick');
      recommendedDrillId = recommendedDrillId ?? 'wide_flick';
      insights.push({
        id: 'underflick',
        title: `Short-Stop Pattern (${cm.underflickRatePct.toFixed(0)}% Underflicks)`,
        detail:
          'Initial flicks stopped short along the approach vector before micro-correcting. Drive full flick distance cleanly in one motion.',
        cue: 'Run Wide Flick (60s) to build confident full-amplitude sweeps.',
        kind: 'focus',
        metricTag: `${cm.underflickRatePct.toFixed(0)}% underflick`,
        signalTag: 'underflick',
        recommendedMode: 'wide_flick',
      });
    }

    // Center offset precision vs speed headroom (scaled to drill size & dynamic difficulty)
    const precisionAccBar =
      isMovingClickDrill || isMicroOrDeepDrill || isTtlStrobeDrill || (scenario.decoyChance ?? 0) > 0
        ? 84
        : 91;
    const edgeOffsetBar = isMicroOrDeepDrill ? 64 : 56;
    if (!modeDef.isTracking && cm.meanCenterOffsetPct !== null && cm.centerHitRatePct !== null) {
      if (cm.centerHitRatePct >= 44 && result.accuracy >= precisionAccBar) {
        pushTag('speed_headroom');
        insights.push({
          id: 'center-precision',
          title: `Strong Core Precision (${cm.centerHitRatePct.toFixed(0)}% Bullseye Hits)`,
          detail: `Average shot landed within ${cm.meanCenterOffsetPct.toFixed(1)}% of target radius at ${result.accuracy.toFixed(1)}% accuracy on this drill's hitbox scale. You have headroom to push tempo slightly faster.`,
          kind: 'positive',
          metricTag: `${cm.meanCenterOffsetPct.toFixed(1)}% offset`,
          signalTag: 'speed_headroom',
          recommendedMode: modeDef.category === 'flick' ? 'gridshot' : 'speed_switch',
        });
      } else if (cm.meanCenterOffsetPct > edgeOffsetBar) {
        pushTag('edge_hits');
        recommendedDrillId = recommendedDrillId ?? 'microshot';
        insights.push({
          id: 'edge-hits',
          title: `Edge-Heavy Contacts (${cm.meanCenterOffsetPct.toFixed(1)}% Mean Offset)`,
          detail:
            'Hits are clipping target perimeters rather than cores. Hold click release ~25ms longer until crosshair settles inside the core.',
          cue: 'Microshot or Headshot Line reinforces center confirmation.',
          kind: 'focus',
          metricTag: `${cm.meanCenterOffsetPct.toFixed(1)}% offset`,
          signalTag: 'edge_hits',
          recommendedMode: 'microshot',
        });
      }
    }

    // Path efficiency / jitter corrections (skip tracking modes & curved dynamic reads)
    if (
      !modeDef.isTracking &&
      !isMovingClickDrill &&
      ((cm.pathEfficiency !== null && cm.pathEfficiency < 76) ||
        (cm.directionReversalsPerKill !== null && cm.directionReversalsPerKill >= 1.9))
    ) {
      pushTag('path_noise');
      recommendedDrillId = recommendedDrillId ?? 'snap_tiles';
      insights.push({
        id: 'path-efficiency',
        title: `Curved / Corrective Flick Paths (${cm.pathEfficiency !== null ? `${cm.pathEfficiency.toFixed(0)}% eff` : `${cm.directionReversalsPerKill?.toFixed(1)} rev/kill`})`,
        detail:
          'Flick trajectories showed extra travel or direction reversals before clicking. Focus on direct straight-line arm sweeps.',
        kind: 'focus',
        metricTag: cm.pathEfficiency !== null ? `${cm.pathEfficiency.toFixed(0)}% path` : undefined,
        signalTag: 'path_noise',
        recommendedMode: 'snap_tiles',
      });
    }

    // Quadrant directional miss bias (only when >= 5 total misses so small noise doesn't trigger)
    const q = cm.missesByQuadrant;
    const totalMissesLogged = q.tl + q.tr + q.bl + q.br;
    if (totalMissesLogged >= 5) {
      const leftMiss = q.tl + q.bl;
      const rightMiss = q.tr + q.br;
      const topMiss = q.tl + q.tr;
      const bottomMiss = q.bl + q.br;
      const leftPct = leftMiss / totalMissesLogged;
      const topPct = topMiss / totalMissesLogged;
      if (leftPct >= 0.72 || leftPct <= 0.28) {
        const biasSide = leftPct >= 0.72 ? 'Left' : 'Right';
        const biasCount = Math.max(leftMiss, rightMiss);
        pushTag('quadrant_bias');
        insights.push({
          id: 'quadrant-lr-bias',
          title: `${biasSide}-Side Miss Concentration (${biasCount}/${totalMissesLogged} misses)`,
          detail:
            'Over 70% of misses occurred on one horizontal side of the range — check centered forearm pivot posture and sweep across full range edges.',
          kind: 'focus',
          signalTag: 'quadrant_bias',
          recommendedMode: 'wide_flick',
        });
      } else if (topPct >= 0.75 || topPct <= 0.25) {
        const biasVert = topPct >= 0.75 ? 'Upper' : 'Lower';
        const biasCount = Math.max(topMiss, bottomMiss);
        pushTag('quadrant_bias');
        insights.push({
          id: 'quadrant-tb-bias',
          title: `${biasVert}-Half Miss Concentration (${biasCount}/${totalMissesLogged} misses)`,
          detail:
            'Misses clustered vertically in one half of the arena; practice vertical pitch transitions alongside horizontal flicks.',
          kind: 'focus',
          signalTag: 'quadrant_bias',
        });
      }
    }

    // Late-session fatigue & split rhythm CV (NEVER flag random-delay Reaction/Peek spawns as uneven rhythm!)
    if (!isRandomDelayDrill && cm.firstVsLastThirdPaceDeltaPct !== null && cm.firstVsLastThirdPaceDeltaPct <= -12) {
      pushTag('fatigue_taper');
      insights.push({
        id: 'late-fatigue',
        title: `Pace Taper in Final Third (${cm.firstVsLastThirdPaceDeltaPct.toFixed(0)}%)`,
        detail:
          'Elimination cadence dropped in the final third compared with the opening third. Relax mouse grip tension after the midpoint.',
        kind: 'focus',
        metricTag: `${cm.firstVsLastThirdPaceDeltaPct.toFixed(0)}% split Δ`,
        signalTag: 'fatigue_taper',
      });
    } else if (!isRandomDelayDrill && !modeDef.isTracking && cm.interHitCv !== null && cm.interHitCv >= 0.28) {
      pushTag('rhythm_variance');
      insights.push({
        id: 'split-variance',
        title: `Uneven Target Cadence (Split CV ${cm.interHitCv.toFixed(2)})`,
        detail:
          'Hit-to-hit timing fluctuated between fast streaks and stalled pauses. Metronome pacing helps maintain smooth, repeatable cadence.',
        kind: 'focus',
        metricTag: `${cm.interHitCv.toFixed(2)} CV`,
        signalTag: 'rhythm_variance',
        recommendedMode: 'streak_mode',
      });
    }

    // Category-specific mechanics
    if (
      modeDef.category === 'switching' &&
      ((cm.firstShotSwitchAccPct !== null && cm.firstShotSwitchAccPct < 75) ||
        (cm.wastedShotsPerSwitch !== null && cm.wastedShotsPerSwitch >= 0.35))
    ) {
      pushTag('switch_waste');
      recommendedDrillId = recommendedDrillId ?? 'sequential_switching';
      insights.push({
        id: 'switch-efficiency',
        title: `Switching Transfer Cost (${cm.firstShotSwitchAccPct !== null ? `${cm.firstShotSwitchAccPct.toFixed(0)}% 1st-shot` : `${cm.wastedShotsPerSwitch?.toFixed(2)} wasted/switch`})`,
        detail:
          'Missed shots during transitions slowed chain clearing. Spot the next target peripherally before firing the finishing shot on the active one.',
        kind: 'focus',
        signalTag: 'switch_waste',
        recommendedMode: 'sequential_switching',
      });
    }

    if (cm.anticipationCount >= 2 || (result.modeMetrics?.decoyHits ?? 0) > 0) {
      pushTag('anticipation_error');
      recommendedDrillId = recommendedDrillId ?? 'decision_shot';
      insights.push({
        id: 'anticipation-decoy',
        title: `Early Trigger / Decoy Impulsivity`,
        detail: `Detected ${cm.anticipationCount} ultra-fast (<95ms) guesses${
          result.modeMetrics?.decoyHits ? ` and ${result.modeMetrics.decoyHits} decoy hits` : ''
        }. Wait for visual confirmation before clicking.`,
        kind: 'focus',
        signalTag: 'anticipation_error',
        recommendedMode: 'decision_shot',
      });
    }

    if (
      cm.accuracyUnderPressurePct !== null &&
      result.accuracy - cm.accuracyUnderPressurePct >= 10
    ) {
      pushTag('pressure_drop');
      insights.push({
        id: 'pressure-triage',
        title: `Accuracy Drop Under Wave Pressure (${cm.accuracyUnderPressurePct.toFixed(1)}% vs ${result.accuracy.toFixed(1)}%)`,
        detail:
          'Shot accuracy dipped when multiple active threats approached perimeter limits. Prioritize closest threats calmly at consistent tempo.',
        kind: 'focus',
        signalTag: 'pressure_drop',
        recommendedMode: 'shrinking_time',
      });
    }
  }

  // 3. Longitudinal Rolling Baseline Comparison (only when >= MIN_VALID_RUNS_FOR_VERDICT total comparable runs!)
  if (priorComparable.length >= 2) {
    const baseline = computeRollingBaseline(normalizedAll, key, { window: '30d' });
    const baseHps = baseline.hitsPerSec.median;
    const baseAcc = baseline.accuracy.median;

    if (!modeDef.isTracking && baseHps !== null && baseHps > 0) {
      const hpsDeltaPct = ((hitsPerSec - baseHps) / baseHps) * 100;
      const accDelta = baseAcc !== null ? result.accuracy - baseAcc : 0;

      if (baseline.totalRunsInWindow >= 5 && baseline.trendDirection === 'flat') {
        pushTag('plateau');
      }

      insights.push({
        id: 'personal-baseline',
        title:
          hpsDeltaPct >= 3
            ? `Pace Ahead of Personal Baseline (+${hpsDeltaPct.toFixed(1)}%)`
            : hpsDeltaPct <= -3
              ? `Pace Slower Than Personal Baseline (${hpsDeltaPct.toFixed(1)}%)`
              : baseline.totalRunsInWindow >= 5 && baseline.trendDirection === 'flat'
                ? 'Steady Comparable Plateau Across Recent Sets'
                : 'Pace Consistent With Personal Baseline',
        detail: `Your 30-day comparable median is ${baseHps.toFixed(2)} hits/s at ${baseAcc?.toFixed(1) ?? '--'}% accuracy (${priorComparable.length} prior matching runs; acc Δ ${accDelta >= 0 ? '+' : ''}${accDelta.toFixed(1)}%).`,
        kind: hpsDeltaPct >= 3 ? 'positive' : 'info',
        metricTag: `${hpsDeltaPct >= 0 ? '+' : ''}${hpsDeltaPct.toFixed(1)}% pace`,
      });
    } else if (modeDef.isTracking && baseAcc !== null) {
      const onTgt = cm?.onTargetPct ?? result.accuracy;
      const diff = onTgt - baseAcc;
      insights.push({
        id: 'tracking-baseline',
        title:
          diff >= 2
            ? `Tracking Up +${diff.toFixed(1)}% vs Personal Median`
            : diff <= -2
              ? `Tracking ${diff.toFixed(1)}% vs Personal Median`
              : 'Tracking Steady With Personal Median',
        detail: `Your 30-day comparable tracking median is ${baseAcc.toFixed(1)}% across ${priorComparable.length} prior matching runs.`,
        kind: diff >= 2 ? 'positive' : 'info',
      });
    }
  } else {
    insights.push({
      id: 'first-sessions-note',
      title: `Building Personal Baseline (${totalComparableCount}/${ANALYTICS_CONFIG.MIN_VALID_RUNS_FOR_VERDICT} runs)`,
      detail:
        'Early sessions focus strictly on descriptive telemetry observations. Complete 3 comparable runs under identical settings to establish your personal rolling baseline.',
      kind: 'descriptive',
    });
  }

  const matchedRules = retrieveKnowledgeRules(signalTags, 3);

  return {
    calibrationNotice,
    isFirstSessionsDescriptiveOnly: isDescriptiveOnly,
    comparableSampleCount: totalComparableCount,
    signalTags,
    matchedRules,
    insights,
    recommendedDrillId,
  };
}
