import {
  CUSTOM_SIZE_DEFAULT_MM,
  RANKED_STANDARD_DIAMETER_MM,
  RANKED_STANDARD_DURATION,
  SessionConfig,
  SessionResult,
  SIZE_PRESETS,
} from '../types';
import { getDrillDefaultDiameterMm } from './scenarios/registry';

export interface RankedEligibilityReport {
  eligible: boolean;
  reasons: string[];
  standardDurationSec: 60;
  standardDifficulty: 'standard';
  standardDiameterMm: number;
  activeDiameterMm: number;
}

export function resolveConfiguredDiameterMm(
  config: Pick<SessionConfig, 'targetSize' | 'customSizeMm'> & Partial<Pick<SessionConfig, 'mode'>>
): number {
  const drillDefault = config.mode ? getDrillDefaultDiameterMm(config.mode) : RANKED_STANDARD_DIAMETER_MM;
  if (config.targetSize === 'custom') {
    return Math.round(config.customSizeMm ?? drillDefault ?? CUSTOM_SIZE_DEFAULT_MM);
  }
  if (config.targetSize === 'medium') {
    return drillDefault;
  }
  return SIZE_PRESETS[config.targetSize] ?? drillDefault;
}

/**
 * Single authoritative Ranked Leaderboard eligibility gate across all 36 active drills.
 * Visual customizations (crosshair style/size/color, target color/shape, arena theme, weapon)
 * NEVER disqualify a session — even when adjusted mid-run.
 * Only gameplay/mechanical overrides or pauses/interruptions mark a run Unranked.
 */
export function evaluateRankedEligibility(
  config: SessionConfig,
  interrupted = false
): RankedEligibilityReport {
  const reasons: string[] = [];
  const standardDiameterMm = getDrillDefaultDiameterMm(config.mode);
  const activeDiameterMm = resolveConfiguredDiameterMm(config);
  const diff = config.difficulty ?? 'standard';

  if (interrupted) {
    reasons.push('Session was paused or interrupted');
  }
  if (config.duration !== RANKED_STANDARD_DURATION) {
    reasons.push(`Duration is ${config.duration}s (Ranked requires ${RANKED_STANDARD_DURATION}s)`);
  }
  if (diff !== 'standard') {
    reasons.push(`Difficulty is ${diff.toUpperCase()} (Ranked requires STANDARD)`);
  }
  if (activeDiameterMm !== standardDiameterMm) {
    reasons.push(
      `Target size is ${activeDiameterMm}mm (Ranked uses drill default @ ${standardDiameterMm}mm)`
    );
  }
  if (config.customTargetCount !== undefined) {
    reasons.push('Custom target count override active');
  }
  if (config.customSpeedMult !== undefined && config.customSpeedMult !== 1) {
    reasons.push('Custom movement speed multiplier active');
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    standardDurationSec: 60,
    standardDifficulty: 'standard',
    standardDiameterMm,
    activeDiameterMm,
  };
}

/**
 * Checks stored session eligibility (honoring persisted `isRankedEligible` when present,
 * or deriving from stored config + interrupted status for older sessions).
 */
export function isSessionRankedEligible(session: SessionResult): boolean {
  if (session.interrupted) return false;
  if (typeof session.isRankedEligible === 'boolean') {
    return session.isRankedEligible && evaluateRankedEligibility(session.config, false).eligible;
  }
  return evaluateRankedEligibility(
    { ...session.config, difficulty: session.difficulty ?? session.config.difficulty },
    Boolean(session.interrupted)
  ).eligible;
}
