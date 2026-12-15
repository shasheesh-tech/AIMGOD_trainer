import type { ShootingMode } from '../../types';
import type { ScenarioSubcategory } from '../scenarios/types';
import {
  BenchmarkScenarioSpec,
  BenchmarkTier,
  PROVISIONAL_BENCHMARK_TIERS,
} from './thresholds';

export interface SubcategoryBenchmarkResult {
  subcategory: ScenarioSubcategory;
  mode: ShootingMode;
  label: string;
  bestScore: number;
  energy: number;
  rank: string;
}

export interface TierBenchmarkEvaluation {
  tier: BenchmarkTier;
  harmonicEnergy: number;
  overallRank: string;
  completedSubcategories: number;
  totalSubcategories: number;
  subcategories: SubcategoryBenchmarkResult[];
}

/**
 * Interpolate a raw scenario score into continuous Voltaic-style Energy
 * using piece-wise linear interpolation across provisional rank thresholds.
 */
export function interpolateScenarioEnergy(
  score: number,
  spec: BenchmarkScenarioSpec
): { energy: number; rank: string } {
  const bands = spec.ranks;
  if (score <= 0 || bands.length === 0) {
    return { energy: 0, rank: 'Unranked' };
  }

  const first = bands[0];
  if (score < first.scoreThreshold) {
    const ratio = Math.max(0, score / first.scoreThreshold);
    return {
      energy: Math.round(ratio * first.energyValue),
      rank: 'Unranked',
    };
  }

  let achievedRank = first.rank;
  for (let i = 0; i < bands.length - 1; i++) {
    const low = bands[i];
    const high = bands[i + 1];
    if (score >= high.scoreThreshold) {
      achievedRank = high.rank;
      continue;
    }
    const span = Math.max(1, high.scoreThreshold - low.scoreThreshold);
    const t = (score - low.scoreThreshold) / span;
    const energy = Math.round(
      low.energyValue + t * (high.energyValue - low.energyValue)
    );
    return { energy, rank: low.rank };
  }

  const top = bands[bands.length - 1];
  const prev = bands[bands.length - 2] ?? top;
  const topSpan = Math.max(1, top.scoreThreshold - prev.scoreThreshold);
  const bonus = Math.min(100, ((score - top.scoreThreshold) / topSpan) * 100);
  return {
    energy: Math.round(top.energyValue + bonus),
    rank: achievedRank,
  };
}

/**
 * Maps an overall Energy score to its corresponding Voltaic-style rank label.
 */
export function energyToRankLabel(energy: number, tier: BenchmarkTier): string {
  const bands = PROVISIONAL_BENCHMARK_TIERS[tier].scenarios[0].ranks;
  if (energy < bands[0].energyValue) return 'Unranked';
  let current = bands[0].rank;
  for (const band of bands) {
    if (energy >= band.energyValue) current = band.rank;
  }
  return current;
}

/**
 * Evaluate a tier benchmark from `bestScoresByMode`.
 * Harmonic mean pulls down overall rank when any single subcategory lags behind.
 */
export function evaluateBenchmarkTier(
  tier: BenchmarkTier,
  bestScoresByMode: Partial<Record<ShootingMode, number>>
): TierBenchmarkEvaluation {
  const cfg = PROVISIONAL_BENCHMARK_TIERS[tier];
  const subcategories: SubcategoryBenchmarkResult[] = cfg.scenarios.map((spec) => {
    const bestScore = bestScoresByMode[spec.mode] ?? 0;
    const { energy, rank } = interpolateScenarioEnergy(bestScore, spec);
    return {
      subcategory: spec.subcategory,
      mode: spec.mode,
      label: spec.label,
      bestScore,
      energy,
      rank,
    };
  });

  const nonZero = subcategories.filter((s) => s.energy > 0);
  let harmonicEnergy = 0;

  if (nonZero.length > 0) {
    // Include unplayed subcategories with a small floor only when all scenarios are checked;
    // display full harmonic mean over all 6 subcategories once at least 1 is played.
    const floorEnergy = 25;
    const reciprocalSum = subcategories.reduce(
      (acc, s) => acc + 1 / Math.max(floorEnergy, s.energy),
      0
    );
    harmonicEnergy = Math.round(subcategories.length / reciprocalSum);
  }

  const completedSubcategories = nonZero.length;
  const overallRank =
    completedSubcategories === subcategories.length
      ? energyToRankLabel(harmonicEnergy, tier)
      : completedSubcategories > 0
        ? `${energyToRankLabel(harmonicEnergy, tier)} (${completedSubcategories}/${subcategories.length})`
        : 'Unranked';

  return {
    tier,
    harmonicEnergy,
    overallRank,
    completedSubcategories,
    totalSubcategories: subcategories.length,
    subcategories,
  };
}
