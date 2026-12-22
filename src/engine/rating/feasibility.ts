import { ANALYTICS_CONFIG } from '../../config/analyticsConfig';
import { DifficultyPreset } from '../../types';
import { getAllScenarios } from '../scenarios/registry';
import {
  computeSessionRating,
  computeTrackingCeiling60s,
  getProvisionalModeTiers,
} from './thresholds';

export interface FeasibilityCheckResult {
  ok: boolean;
  checkedCombinations: number;
  failures: string[];
}

const PRESETS: DifficultyPreset[] = ['easy', 'standard', 'hard'];

export function runCalibrationFeasibilityChecks(): FeasibilityCheckResult {
  const scenarios = getAllScenarios();
  const failures: string[] = [];
  let checkedCombinations = 0;

  for (const s of scenarios) {
    // 1. Check strict monotonicity of tier thresholds & reachability per preset
    for (const preset of PRESETS) {
      checkedCombinations++;
      const bands = getProvisionalModeTiers(s.id, undefined, preset);

      // (c) Strictly increasing tier thresholds & ratings
      for (let i = 1; i < bands.length; i++) {
        if (bands[i].thresholdValue <= bands[i - 1].thresholdValue) {
          failures.push(
            `[${s.id}/${preset}] Non-increasing threshold: ${bands[i - 1].tier}=${bands[i - 1].thresholdValue} -> ${bands[i].tier}=${bands[i].thresholdValue}`
          );
        }
        if (bands[i].ratingValue <= bands[i - 1].ratingValue) {
          failures.push(
            `[${s.id}/${preset}] Non-increasing rating: ${bands[i - 1].tier}=${bands[i - 1].ratingValue}`
          );
        }
      }

      const masterBand = bands.find((b) => b.tier === 'Master')!;
      const celestialBand = bands.find((b) => b.tier === 'Celestial')!;

      if (s.isTracking) {
        const capPct = Number((ANALYTICS_CONFIG.TRACKING_CEILING_CAP_RATIO * 100).toFixed(1));
        if (celestialBand.thresholdValue > capPct) {
          failures.push(
            `[${s.id}/${preset}] Celestial tracking (${celestialBand.thresholdValue}%) exceeds ceiling cap (${capPct}%)`
          );
        }
        if (masterBand.thresholdValue > 86) {
          failures.push(
            `[${s.id}/${preset}] Master tracking (${masterBand.thresholdValue}%) exceeds plausible 86% threshold`
          );
        }
        const ceiling = computeTrackingCeiling60s(s.id, preset).theoreticalCeiling60s;
        if (
          celestialBand.ceilingScore60s !== undefined &&
          celestialBand.ceilingScore60s > Math.ceil(ceiling * ANALYTICS_CONFIG.TRACKING_CEILING_CAP_RATIO)
        ) {
          failures.push(
            `[${s.id}/${preset}] Celestial projected score (${celestialBand.ceilingScore60s}) exceeds capped ceiling`
          );
        }
      } else {
        // Compute physical ceiling for active-exposure / delay-bound / HP-bound modes
        let physicalMaxHps = 6.0;
        let masterCap = 4.0;
        if (s.category === 'reaction') {
          physicalMaxHps = 7.14; // ~140ms human visual reaction floor during active target presence
          masterCap = physicalMaxHps * 0.85;
        } else if (s.respawn.type === 'random_delay') {
          const minDelaySec = Math.max(0.1, (s.respawn.minDelayMs ?? 250) / 1000);
          physicalMaxHps = 1 / (minDelaySec + 0.14);
          masterCap = Math.min(4.0, physicalMaxHps * 0.9);
        } else if (s.hp && s.hpDrainPerSec) {
          const effHp = s.hp * (s.presets[preset]?.hpMult ?? 1);
          physicalMaxHps = s.hpDrainPerSec / Math.max(1, effHp);
          masterCap = Math.min(4.0, physicalMaxHps * 0.9);
        }

        if (celestialBand.thresholdValue > physicalMaxHps) {
          failures.push(
            `[${s.id}/${preset}] Celestial (${celestialBand.thresholdValue} hits/s) exceeds physical max (${physicalMaxHps.toFixed(2)} hits/s)`
          );
        }
        if (masterBand.thresholdValue > masterCap) {
          failures.push(
            `[${s.id}/${preset}] Master (${masterBand.thresholdValue} hits/s) unreachable within plausible human/physical cap (${masterCap.toFixed(2)})`
          );
        }
      }
    }

    // (d) Harder presets NEVER make the same raw performance rate worse than Easy/Standard
    const rEasy = computeSessionRating({
      mode: s.id,
      hits: s.isTracking ? 2 : 36,
      misses: s.isTracking ? 0 : 4,
      durationSec: 30,
      accuracyPct: s.isTracking ? 48 : 90,
      onTargetPct: s.isTracking ? 48 : null,
      targetDiameterMm: 120,
      difficulty: 'easy',
    });
    const rStd = computeSessionRating({
      mode: s.id,
      hits: s.isTracking ? 2 : 36,
      misses: s.isTracking ? 0 : 4,
      durationSec: 30,
      accuracyPct: s.isTracking ? 48 : 90,
      onTargetPct: s.isTracking ? 48 : null,
      targetDiameterMm: 120,
      difficulty: 'standard',
    });
    const rHard = computeSessionRating({
      mode: s.id,
      hits: s.isTracking ? 2 : 36,
      misses: s.isTracking ? 0 : 4,
      durationSec: 30,
      accuracyPct: s.isTracking ? 48 : 90,
      onTargetPct: s.isTracking ? 48 : null,
      targetDiameterMm: 120,
      difficulty: 'hard',
    });

    if (rStd.breakdown.difficultyMultiplier < rEasy.breakdown.difficultyMultiplier) {
      failures.push(`[${s.id}] Standard diffMult < Easy diffMult`);
    }
    if (rHard.breakdown.difficultyMultiplier < rStd.breakdown.difficultyMultiplier) {
      failures.push(`[${s.id}] Hard diffMult < Standard diffMult`);
    }
    if (rHard.rating < rStd.rating || rStd.rating < rEasy.rating) {
      failures.push(
        `[${s.id}] Rating order inverted by difficulty: easy=${rEasy.rating}, std=${rStd.rating}, hard=${rHard.rating}`
      );
    }

    // Target diameter monotonicity: 60mm >= 120mm >= 200mm for identical performance
    const rSmall = computeSessionRating({
      mode: s.id,
      hits: s.isTracking ? 2 : 36,
      misses: s.isTracking ? 0 : 4,
      durationSec: 30,
      accuracyPct: s.isTracking ? 48 : 90,
      onTargetPct: s.isTracking ? 48 : null,
      targetDiameterMm: 60,
      difficulty: 'standard',
    });
    const rLarge = computeSessionRating({
      mode: s.id,
      hits: s.isTracking ? 2 : 36,
      misses: s.isTracking ? 0 : 4,
      durationSec: 30,
      accuracyPct: s.isTracking ? 48 : 90,
      onTargetPct: s.isTracking ? 48 : null,
      targetDiameterMm: 200,
      difficulty: 'standard',
    });
    if (rSmall.rating < rStd.rating || rStd.rating < rLarge.rating) {
      failures.push(
        `[${s.id}] Rating order inverted by target diameter: 60mm=${rSmall.rating}, 120mm=${rStd.rating}, 200mm=${rLarge.rating}`
      );
    }
  }

  return {
    ok: failures.length === 0,
    checkedCombinations,
    failures,
  };
}
