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
          { rank: 'Iron', energyValue: 100, scoreThreshold: 4500 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 7200 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 10200 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 13500 },
        ],
      },
      {
        mode: 'reading_wall',
        subcategory: 'dynamic_clicking',
        label: 'Reading Wall',
        ranks: [
          { rank: 'Iron', energyValue: 100, scoreThreshold: 3800 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 6200 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 8800 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 11800 },
        ],
      },
      {
        mode: 'smooth_precision_track',
        subcategory: 'smooth_tracking',
        label: 'Smooth Precision Track',
        ranks: [
          { rank: 'Iron', energyValue: 100, scoreThreshold: 4200 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 6000 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 7800 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 9300 },
        ],
      },
      {
        mode: 'strafe_track',
        subcategory: 'reactive_tracking',
        label: 'Strafe Track',
        ranks: [
          { rank: 'Iron', energyValue: 100, scoreThreshold: 3800 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 5400 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 7100 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 8600 },
        ],
      },
      {
        mode: 'speed_switch',
        subcategory: 'speed_switching',
        label: 'Speed Switch',
        ranks: [
          { rank: 'Iron', energyValue: 100, scoreThreshold: 5500 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 8500 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 11800 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 15200 },
        ],
      },
      {
        mode: 'evasive_switch',
        subcategory: 'evasive_switching',
        label: 'Evasive Switch',
        ranks: [
          { rank: 'Iron', energyValue: 100, scoreThreshold: 4200 },
          { rank: 'Bronze', energyValue: 200, scoreThreshold: 6800 },
          { rank: 'Silver', energyValue: 300, scoreThreshold: 9600 },
          { rank: 'Gold', energyValue: 400, scoreThreshold: 12600 },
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
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 11500 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 14500 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 17500 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 21000 },
        ],
      },
      {
        mode: 'wide_flick',
        subcategory: 'dynamic_clicking',
        label: 'Wide Flick (B180)',
        ranks: [
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 10500 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 13200 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 16200 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 19200 },
        ],
      },
      {
        mode: 'smooth_precision_track',
        subcategory: 'smooth_tracking',
        label: 'Smooth Precision Track',
        ranks: [
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 8400 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 9200 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 9800 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 10300 },
        ],
      },
      {
        mode: 'reactive_tracking',
        subcategory: 'reactive_tracking',
        label: 'Reactive Tracking',
        ranks: [
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 6400 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 7600 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 8600 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 9600 },
        ],
      },
      {
        mode: 'speed_switch',
        subcategory: 'speed_switching',
        label: 'Speed Switch',
        ranks: [
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 16500 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 19800 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 23200 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 26800 },
        ],
      },
      {
        mode: 'track_then_switch',
        subcategory: 'evasive_switching',
        label: 'Track-then-Switch',
        ranks: [
          { rank: 'Platinum', energyValue: 500, scoreThreshold: 10800 },
          { rank: 'Diamond', energyValue: 600, scoreThreshold: 13200 },
          { rank: 'Jade', energyValue: 700, scoreThreshold: 15800 },
          { rank: 'Master', energyValue: 800, scoreThreshold: 18500 },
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
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 18000 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 21500 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 25000 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 28800 },
        ],
      },
      {
        mode: 'reading_wall',
        subcategory: 'dynamic_clicking',
        label: 'Reading Wall',
        ranks: [
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 16500 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 19500 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 22600 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 26000 },
        ],
      },
      {
        mode: 'smooth_precision_track',
        subcategory: 'smooth_tracking',
        label: 'Smooth Precision Track',
        ranks: [
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 9600 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 10000 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 10300 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 10450 },
        ],
      },
      {
        mode: 'air_track',
        subcategory: 'reactive_tracking',
        label: 'Air / Vertical Track',
        ranks: [
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 7600 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 8500 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 9300 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 10000 },
        ],
      },
      {
        mode: 'speed_switch',
        subcategory: 'speed_switching',
        label: 'Speed Switch',
        ranks: [
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 28500 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 32500 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 36500 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 40500 },
        ],
      },
      {
        mode: 'track_then_switch',
        subcategory: 'evasive_switching',
        label: 'Track-then-Switch',
        ranks: [
          { rank: 'Grandmaster', energyValue: 900, scoreThreshold: 19500 },
          { rank: 'Nova', energyValue: 1000, scoreThreshold: 22500 },
          { rank: 'Astra', energyValue: 1100, scoreThreshold: 25500 },
          { rank: 'Celestial', energyValue: 1200, scoreThreshold: 28500 },
        ],
      },
    ],
  },
};
