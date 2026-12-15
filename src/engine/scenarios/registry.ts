import type { DifficultyPreset, ShootingMode, TrainingCategory } from '../../types';
import { SCENARIO_CATALOG } from './catalog';
import type {
  DifficultyModifiers,
  ScenarioDefinition,
  ScenarioSubcategory,
} from './types';

const SCENARIO_MAP = new Map<ShootingMode, ScenarioDefinition>(
  SCENARIO_CATALOG.map((s) => [s.id, s])
);

export function getAllScenarios(): readonly ScenarioDefinition[] {
  return SCENARIO_CATALOG;
}

export function getScenarioDefinition(id: ShootingMode): ScenarioDefinition {
  return SCENARIO_MAP.get(id) ?? SCENARIO_MAP.get('static_practice')!;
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
