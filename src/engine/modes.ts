import type { ShootingMode, TrainingCategory } from '../types';
import { SCENARIO_CATALOG } from './scenarios/catalog';
import { getScenarioDefinition } from './scenarios/registry';
import type { DifficultyTier, ScenarioSubcategory, SkillTag } from './scenarios/types';

export type { DifficultyTier };

export interface CategoryDefinition {
  id: TrainingCategory;
  label: string;
  shortLabel: string;
  tagline: string;
}

export interface ModeDefinition {
  id: ShootingMode;
  category: TrainingCategory;
  subcategory: ScenarioSubcategory;
  skillTags: SkillTag[];
  name: string;
  shortDesc: string;
  objective: string;
  targetBehavior: string;
  goodFor: string;
  difficulty: DifficultyTier;
  /** Multiplier applied on top of the user's selected virtual target radius */
  radiusScale: number;
  /** True when the mode uses continuous crosshair-alignment tracking */
  isTracking?: boolean;
  isLegacyPreserved: boolean;
  isBenchmarkEligible: boolean;
  /** Hint shown in HUD footer */
  hudHint: string;
}

export const TRAINING_CATEGORIES: CategoryDefinition[] = [
  {
    id: 'flick',
    label: 'Flick Training',
    shortLabel: 'Flick',
    tagline: 'Static clicking, dynamic reads, wide sweeps, and micro-precision',
  },
  {
    id: 'tracking',
    label: 'Tracking Training',
    shortLabel: 'Tracking',
    tagline: 'Smooth rotational control, horizontal strafes, aerial arcs, and reactive jukes',
  },
  {
    id: 'switching',
    label: 'Target Switching',
    shortLabel: 'Switching',
    tagline: 'Speed transfers, sequential discipline, priority marks, and track-then-switch',
  },
  {
    id: 'reaction',
    label: 'Reaction Training',
    shortLabel: 'Reaction',
    tagline: 'Raw reflex timing, Go/No-Go cognition, peripheral scan, and flash windows',
  },
  {
    id: 'survival',
    label: 'Survival Challenges',
    shortLabel: 'Survival',
    tagline: 'Cover peek duels, escalating pressure waves, shrinking windows, and streak focus',
  },
];

export const TRAINING_MODES: ModeDefinition[] = SCENARIO_CATALOG.map((s) => ({
  id: s.id,
  category: s.category,
  subcategory: s.subcategory,
  skillTags: s.skillTags,
  name: s.name,
  shortDesc: s.shortDesc,
  objective: s.objective,
  targetBehavior: s.targetBehavior,
  goodFor: s.goodFor,
  difficulty: s.difficulty,
  radiusScale: s.radiusScale,
  isTracking: s.isTracking,
  isLegacyPreserved: s.isLegacyPreserved,
  isBenchmarkEligible: s.isBenchmarkEligible,
  hudHint: s.hudHint,
}));

export function getModeDefinition(mode: ShootingMode): ModeDefinition {
  const s = getScenarioDefinition(mode);
  return {
    id: s.id,
    category: s.category,
    subcategory: s.subcategory,
    skillTags: s.skillTags,
    name: s.name,
    shortDesc: s.shortDesc,
    objective: s.objective,
    targetBehavior: s.targetBehavior,
    goodFor: s.goodFor,
    difficulty: s.difficulty,
    radiusScale: s.radiusScale,
    isTracking: s.isTracking,
    isLegacyPreserved: s.isLegacyPreserved,
    isBenchmarkEligible: s.isBenchmarkEligible,
    hudHint: s.hudHint,
  };
}

export function getCategoryDefinition(category: TrainingCategory): CategoryDefinition {
  return (
    TRAINING_CATEGORIES.find((c) => c.id === category) ??
    TRAINING_CATEGORIES[0]
  );
}

export function getModesByCategory(category: TrainingCategory): ModeDefinition[] {
  return TRAINING_MODES.filter((m) => m.category === category);
}
