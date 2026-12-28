import type { ShootingMode } from '../../types';
import type { ScenarioSubcategory } from '../scenarios/types';

export type BenchmarkTier = 'novice' | 'intermediate' | 'advanced';

export interface BenchmarkRankBand {
  rank: string;
  energyValue: number;
  scoreThreshold: number;
}

export interface BenchmarkScenarioSpec {
  mode: ShootingMode;
  subcategory: ScenarioSubcategory;
  label: string;
  /** Thresholds calibrated for 60s Standard difficulty runs — marked PROVISIONAL until calibrated on production distributions */
  ranks: BenchmarkRankBand[];
}

export interface BenchmarkTierConfig {
  id: BenchmarkTier;
  label: string;
  subtitle: string;
  minEnergy: number;
  maxEnergy: number;
  scenarios: BenchmarkScenarioSpec[];
}

export const BENCHMARK_CONFIG_STATUS = {
  isProvisional: true,
  calibratedForDurationSec: 60,
  notice:
    'PROVISIONAL THRESHOLDS: Calibrated for 60s Standard difficulty runs across 6 core subcategories. Subject to tuning once player score distributions are collected.',
} as const;

/**
 * Voltaic-inspired 3-tier Benchmark Suite (Novice / Intermediate / Advanced).
 * Harmonic mean across subcategory best energies prevents hiding weak areas.
 */
export const PROVISIONAL_BENCHMARK_TIERS: Record<BenchmarkTier, BenchmarkTierConfig> = {
  novice: {
    id: 'novice',
    label: 'Novice Benchmark',
    subtitle: 'Iron → Gold • Foundation Mouse Control',
    minEnergy: 100,
    maxEnergy: 400,
    scenarios: [
      {
        mode: 'sixshot',
        subcategory: 'static_clicking',
        label: 'Sixshot Precision',
        ranks: [
          { rank: 'Iron', energyValue: 100, scoreThreshold: 4200 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 6600 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 9200 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 12000 },
        ],
      },
      {
        mode: 'reading_wall',
        subcategory: 'dynamic_clicking',
        label: 'Reading Wall',
        ranks: [
          { rank: 'Iron', energyValue: 100, scoreThreshold: 3400 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 5400 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 7600 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 10000 },
        ],
      },
      {
        mode: 'smooth_precision_track',
        subcategory: 'smooth_tracking',
        label: 'Smooth Precision Track',
        ranks: [
          { rank: 'Iron', energyValue: 100, scoreThreshold: 3800 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 5400 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 7000 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 8600 },
        ],
      },
      {
        mode: 'strafe_track',
        subcategory: 'reactive_tracking',
        label: 'Strafe Track',
        ranks: [
          { rank: 'Iron', energyValue: 100, scoreThreshold: 3500 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 5000 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 6600 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 8200 },
        ],
      },
      {
        mode: 'speed_switch',
        subcategory: 'speed_switching',
        label: 'Speed Switch',
        ranks: [
          { rank: 'Iron', energyValue: 100, scoreThreshold: 3400 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 5400 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 7600 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 10000 },
        ],
      },
      {
        mode: 'evasive_switch',
        subcategory: 'evasive_switching',
        label: 'Evasive Switch',
        ranks: [
          { rank: 'Iron', energyValue: 100, scoreThreshold: 2600 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 4200 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 6000 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 8000 },
        ],
      },
    ],
  },

  intermediate: {
    id: 'intermediate',
    label: 'Intermediate Benchmark',
    subtitle: 'Platinum → Master • Competitive Standard',
    minEnergy: 400,
    maxEnergy: 800,
    scenarios: [
      {
        mode: 'microshot',
        subcategory: 'static_clicking',
        label: 'Microshot Static',
        ranks: [
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 10500 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 13200 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 16000 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 19000 },
        ],
      },
      {
        mode: 'wide_flick',
        subcategory: 'dynamic_clicking',
        label: 'Wide Flick (B180)',
        ranks: [
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 9500 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 12000 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 14600 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 17400 },
        ],
      },
      {
        mode: 'smooth_precision_track',
        subcategory: 'smooth_tracking',
        label: 'Smooth Precision Track',
        ranks: [
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 7800 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 8600 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 9300 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 9800 },
        ],
      },
      {
        mode: 'reactive_tracking',
        subcategory: 'reactive_tracking',
        label: 'Reactive Tracking',
        ranks: [
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 5800 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 6900 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 7900 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 8900 },
        ],
      },
      {
        mode: 'speed_switch',
        subcategory: 'speed_switching',
        label: 'Speed Switch',
        ranks: [
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 11200 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 13800 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 16500 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 19400 },
        ],
      },
      {
        mode: 'track_then_switch',
        subcategory: 'evasive_switching',
        label: 'Track-then-Switch',
        ranks: [
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 7400 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 9200 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 11200 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 13200 },
        ],
      },
    ],
  },

  advanced: {
    id: 'advanced',
    label: 'Advanced Benchmark',
    subtitle: 'Grandmaster → Celestial • Elite Precision',
    minEnergy: 800,
    maxEnergy: 1200,
    scenarios: [
      {
        mode: 'long_range_micro',
        subcategory: 'static_clicking',
        label: 'Long-Range Micro',
        ranks: [
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 14800 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 17600 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 20400 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 23400 },
        ],
      },
      {
        mode: 'reading_wall',
        subcategory: 'dynamic_clicking',
        label: 'Reading Wall',
        ranks: [
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 14000 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 16800 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 19600 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 22600 },
        ],
      },
      {
        mode: 'smooth_precision_track',
        subcategory: 'smooth_tracking',
        label: 'Smooth Precision Track',
        ranks: [
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 9200 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 9600 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 9950 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 10200 },
        ],
      },
      {
        mode: 'air_track',
        subcategory: 'reactive_tracking',
        label: 'Air / Vertical Track',
        ranks: [
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 7000 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 7800 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 8600 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 9300 },
        ],
      },
      {
        mode: 'speed_switch',
        subcategory: 'speed_switching',
        label: 'Speed Switch',
        ranks: [
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 21000 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 24200 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 27400 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 30800 },
        ],
      },
      {
        mode: 'track_then_switch',
        subcategory: 'evasive_switching',
        label: 'Track-then-Switch',
        ranks: [
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 14000 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 15800 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 17600 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 19400 },
        ],
      },
    ],
  },
};
