import { RANKED_STANDARD_DIAMETER_MM, type DifficultyPreset, type ShootingMode, type TrainingCategory } from '../../types';
import { SCENARIO_CATALOG } from './catalog';
import {
  DEFAULT_PRESETS,
  DifficultyModifiers,
  ScenarioDefinition,
  ScenarioSubcategory,
} from './types';

const LEGACY_STATIC_PRACTICE: ScenarioDefinition = {
  id: 'static_practice',
  name: 'Static Practice (Legacy)',
  category: 'flick',
  subcategory: 'static_clicking',
  skillTags: ['precision_clicking', 'speed_clicking'],
  skillWeights: { precision_clicking: 0.5, speed_clicking: 0.5 },
  difficulty: 'Standard',
  shortDesc: 'Archived legacy static drill (preserved for historical run compatibility).',
  objective: 'Consistent baseline flicking with speed bonus scoring.',
  targetBehavior: '3 randomized static targets across the arena wall.',
  goodFor: 'Legacy record compatibility.',
  hudHint: 'CLICK TARGETS = HIT • CLICK WALL = MISS',
  isTracking: false,
  isLegacyPreserved: true,
  isBenchmarkEligible: false,
  recommendedDuration: 60,
  radiusScale: 1.0,
  baseCount: 3,
  spawnPattern: 'random_region',
  behavior: 'static',
  spawnBounds: { xBound: 3.7, yMin: -1.9, yMax: 1.85, z: 0 },
  speedRange: [0, 0],
  respawn: { type: 'instant', avoidLastKill: true },
  scoring: { baseHitPoints: 100, speedBonusMax: 150, missPenalty: 0, decoyPenalty: 0, wrongPenalty: 0 },
  endConditions: [{ type: 'timer' }],
  presets: DEFAULT_PRESETS,
};

const SCENARIO_MAP = new Map<ShootingMode, ScenarioDefinition>([
  ...SCENARIO_CATALOG.map((s) => [s.id, s] as const),
  ['static_practice', LEGACY_STATIC_PRACTICE],
]);

export function getAllScenarios(): readonly ScenarioDefinition[] {
  return SCENARIO_CATALOG;
}

export function getScenarioDefinition(id: ShootingMode): ScenarioDefinition {
  return SCENARIO_MAP.get(id) ?? SCENARIO_MAP.get('gridshot')!;
}

export function getDrillDefaultDiameterMm(id: ShootingMode): number {
  const s = getScenarioDefinition(id);
  return s.defaultDiameterMm ?? RANKED_STANDARD_DIAMETER_MM;
}

export function getScenariosByCategory(category: TrainingCategory): ScenarioDefinition[] {
  return SCENARIO_CATALOG.filter((s) => s.category === category);
}

export function getScenariosBySubcategory(
  subcategory: ScenarioSubcategory
): ScenarioDefinition[] {
  return SCENARIO_CATALOG.filter((s) => s.subcategory === subcategory);
}

export function getBenchmarkEligibleScenarios(): ScenarioDefinition[] {
  return SCENARIO_CATALOG.filter((s) => s.isBenchmarkEligible);
}

export function getScenarioModifiers(
  scenario: ScenarioDefinition,
  preset: DifficultyPreset = 'standard'
): DifficultyModifiers {
  return scenario.presets[preset] ?? scenario.presets.standard;
}
