import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowDown,
  Award,
  Code2,
  Crosshair,
  Flame,
  GitBranch,
  Grid3x3,
  MoveHorizontal,
  Radar,
  ShieldAlert,
  Target,
  Zap,
} from 'lucide-react';
import {
  DifficultyPreset,
  SessionConfig,
  ShootingMode,
  TrainingCategory,
} from '../../../types';
import {
  DifficultyTier,
  getCategoryDefinition,
  getModeDefinition,
  getModesByCategory,
  TRAINING_CATEGORIES,
  TRAINING_MODES,
} from '../../../engine/modes';
import {
  SCENARIO_SUBCATEGORIES,
  ScenarioSubcategory,
} from '../../../engine/scenarios/types';
import { getScenarioDefinition, getScenarioModifiers } from '../../../engine/scenarios/registry';
import { InteractiveParticleObject } from '../../../components/three/InteractiveParticleObject';
import { StationHeader } from './StationHeader';

interface StationDrillProps {
  config: SessionConfig;
  selectedCategory: TrainingCategory;
  onSelectCategory: (cat: TrainingCategory) => void;
  onSelectMode: (mode: ShootingMode) => void;
  onSelectDifficulty?: (difficulty: DifficultyPreset) => void;
  onOpenBenchmarks?: () => void;
  onOpenInspector?: () => void;
  bestScoresByMode: Partial<Record<ShootingMode, number>>;
  effectiveScaledMm: number;
}

function CategoryIcon({ id }: { id: TrainingCategory }) {
  switch (id) {
    case 'flick':
      return <Crosshair className="w-3.5 h-3.5" />;
    case 'tracking':
      return <Activity className="w-3.5 h-3.5" />;
    case 'switching':
      return <GitBranch className="w-3.5 h-3.5" />;
    case 'reaction':
      return <Zap className="w-3.5 h-3.5" />;
    case 'survival':
      return <Flame className="w-3.5 h-3.5" />;
  }
}

function ModeIcon({ id }: { id: ShootingMode }) {
  switch (id) {
    case 'gridshot':
      return <Grid3x3 className="w-4 h-4" />;
    case 'strafeshot':
      return <MoveHorizontal className="w-4 h-4" />;
    case 'motionshot':
    case 'reactive_tracking':
      return <Activity className="w-4 h-4" />;
    case 'sequential_switching':
    case 'multi_target_switching':
    case 'priority_switching':
      return <GitBranch className="w-4 h-4" />;
    case 'reactionshot':
    case 'reflexshot':
    case 'popup_reaction':
      return <Zap className="w-4 h-4" />;
    case 'survivalshot':
      return <ShieldAlert className="w-4 h-4" />;
    case 'falling_targets':
      return <ArrowDown className="w-4 h-4" />;
    case 'incoming_targets':
      return <Radar className="w-4 h-4" />;
    default:
      return <Target className="w-4 h-4" />;
  }
}

function categoryTitleClass(id: TrainingCategory): string {
  switch (id) {
    case 'flick':
      return 'title-flick';
    case 'tracking':
      return 'title-tracking';
    case 'switching':
      return 'title-switching';
    case 'reaction':
      return 'title-reaction';
    case 'survival':
      return 'title-survival';
    default:
      return 'title-cyan-chrome';
  }
}

function difficultyBadgeClass(tier: DifficultyTier): string {
  switch (tier) {
    case 'Extreme':
      return 'text-console-bright border-console-bright/60 bg-console-raised/70';
    case 'High Speed':
      return 'text-console-bright border-console-muted bg-console-raised/45';
    case 'Precision':
      return 'text-console-text border-console-muted/80 bg-console-base';
    default:
      return 'text-console-text border-console-raised bg-console-base';
  }
}

/**
 * Station 01 — Drill Selection.
 * Preserves all 5 category tabs, 17 modes, PB readouts, and point-cloud weapon preview,
 * eliminating card dead space, duplicate bottom descriptions, and stretched preview voids.
 */
export const StationDrill: React.FC<StationDrillProps> = ({
  config,
  selectedCategory,
  onSelectCategory,
  onSelectMode,
  onSelectDifficulty,
  onOpenBenchmarks,
  onOpenInspector,
  bestScoresByMode,
  effectiveScaledMm,
}) => {
  const [selectedSubcategory, setSelectedSubcategory] = useState<ScenarioSubcategory | 'all'>('all');

  useEffect(() => {
    setSelectedSubcategory('all');
  }, [selectedCategory]);

  const activeModeDef = getModeDefinition(config.mode);
  const activeScenario = getScenarioDefinition(config.mode);
  const activeDifficulty = config.difficulty ?? 'standard';
  const activeMods = getScenarioModifiers(activeScenario, activeDifficulty);
  const effectiveWithPresetMm = Math.round(effectiveScaledMm * activeMods.sizeMult);
  const categoryDef = getCategoryDefinition(selectedCategory);
  const allCategoryModes = getModesByCategory(selectedCategory);
  const categorySubcats = SCENARIO_SUBCATEGORIES.filter(
    (sub) =>
      sub.parentCategory === selectedCategory &&
      allCategoryModes.some((m) => m.subcategory === sub.id)
  );
  const categoryModes =
    selectedSubcategory === 'all'
      ? allCategoryModes
      : allCategoryModes.filter((m) => m.subcategory === selectedSubcategory);

  return (
    <div className="lab-panel console-panel rounded-lg overflow-hidden">
      <StationHeader
        eyebrow="01 / DRILL SELECTION"
        title="Training Mode Library"
        titleClassName={categoryTitleClass(selectedCategory)}
        description={`Browse 5 training disciplines and ${TRAINING_MODES.length} real-time 3D shooting scenarios.`}
        statusLabel="ACTIVE DRILL"
        statusValue={`${activeModeDef.name}${activeDifficulty !== 'standard' ? ` • ${activeDifficulty.toUpperCase()}` : ''}`}
      />

      <div className="p-5 space-y-5">
        {/* 5 Compact Category Tabs */}
        <div
          role="tablist"
          aria-label="Training categories"
          className="grid grid-cols-2 sm:grid-cols-5 gap-2"
        >
          {TRAINING_CATEGORIES.map((cat) => {
            const isCatActive = selectedCategory === cat.id;
            const hasSelectedMode = activeModeDef.category === cat.id;
            const modeCount = getModesByCategory(cat.id).length;

            return (
              <button
                key={cat.id}
                role="tab"
                aria-selected={isCatActive}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`group interactive-tile px-3 py-2.5 rounded-md text-left cursor-pointer flex items-center justify-between gap-2 console-focus ${
                  isCatActive
                    ? 'console-card-selected text-console-bright shadow-[0_0_18px_rgba(0,240,255,0.14)]'
                    : 'console-card text-console-text hover:border-console-muted hover:text-console-bright'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`symbol-interactive shrink-0 ${
                      isCatActive ? 'text-console-cyan symbol-active-spring' : 'text-console-text'
                    }`}
                  >
                    <CategoryIcon id={cat.id} />
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`font-display font-bold text-[11px] uppercase tracking-wider truncate ${
                        isCatActive ? categoryTitleClass(cat.id) : 'text-console-bright'
                      }`}
                    >
                      {cat.label}
                    </div>
                    <div className="text-[10px] font-mono text-console-text/75">
                      {modeCount} drills
                    </div>
                  </div>
                </div>
                {hasSelectedMode && (
                  <span
                    className="w-2 h-2 rounded-full bg-console-cyan shrink-0 animate-pulse shadow-[0_0_8px_rgba(0,240,255,0.8)]"
                    title="Active drill category"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Compact Subcategory Filter + Difficulty Preset + Benchmarks/Playlists Toolbar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 p-2.5 rounded-md console-well">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedSubcategory('all')}
              className={`px-2.5 py-1 rounded text-[10px] font-mono uppercase cursor-pointer border transition-colors ${
                selectedSubcategory === 'all'
                  ? 'bg-console-panel border-console-cyan/60 text-console-cyan font-semibold'
                  : 'bg-console-base border-console-raised text-console-text/80 hover:text-console-bright'
              }`}
            >
              All ({allCategoryModes.length})
            </button>
            {categorySubcats.map((sub) => {
              const active = selectedSubcategory === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubcategory(sub.id)}
                  className={`px-2.5 py-1 rounded text-[10px] font-mono uppercase cursor-pointer border transition-colors ${
                    active
                      ? 'bg-console-panel border-console-cyan/60 text-console-cyan font-semibold'
                      : 'bg-console-base border-console-raised text-console-text/80 hover:text-console-bright'
                  }`}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSelectDifficulty && (
              <div
                role="group"
                aria-label="Scenario difficulty preset"
                className="inline-flex items-center p-0.5 rounded bg-console-base border border-console-raised"
              >
                {(['easy', 'standard', 'hard'] as DifficultyPreset[]).map((preset) => {
                  const active = activeDifficulty === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onSelectDifficulty(preset)}
                      className={`px-2 py-1 rounded-sm text-[10px] font-mono uppercase cursor-pointer transition-colors ${
                        active
                          ? 'bg-console-panel text-console-cyan border border-console-cyan/50 font-bold'
                          : 'text-console-text/80 hover:text-console-bright border border-transparent'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            )}

            {onOpenBenchmarks && (
              <button
                type="button"
                onClick={onOpenBenchmarks}
                className="tactile-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-console-panel hover:bg-console-raised/70 border border-console-cyan/45 hover:border-console-cyan text-[10px] font-mono uppercase text-console-cyan font-semibold cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Benchmarks &amp; Playlists</span>
              </button>
            )}

            {import.meta.env.DEV && onOpenInspector && (
              <button
                type="button"
                onClick={onOpenInspector}
                title="Dev Scenario Inspector"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-console-base border border-console-raised hover:border-console-cyan/50 text-[10px] font-mono uppercase text-console-text/80 hover:text-console-cyan cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Inspector</span>
              </button>
            )}
          </div>
        </div>

        {/* Content Grid + Fixed-Aspect Selected Scenario Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Scenario Grid: 2 cols medium, 3 cols wide; cards are pure content-height */}
          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
              <span className={`text-xs font-display font-extrabold uppercase tracking-wider ${categoryTitleClass(selectedCategory)}`}>
                {categoryDef.label}
              </span>
              <span className="text-[11px] font-mono text-console-text/80">
                {categoryDef.tagline}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 items-start">
              {categoryModes.map((mode) => {
                const isSelected = config.mode === mode.id;
                const pb = bestScoresByMode[mode.id];

                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onSelectMode(mode.id)}
                    aria-pressed={isSelected}
                    className={`group interactive-tile p-4 rounded-lg text-left flex flex-col gap-3 cursor-pointer console-focus ${
                      isSelected
                        ? 'console-card-selected shadow-[0_0_20px_rgba(0,240,255,0.14)]'
                        : 'console-card hover:border-console-muted'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`symbol-interactive p-1.5 rounded border shrink-0 ${
                            isSelected
                              ? 'bg-console-base border-console-cyan/70 text-console-cyan symbol-active-spring'
                              : 'bg-console-base border-console-raised text-console-text group-hover:border-console-muted group-hover:text-console-bright'
                          }`}
                        >
                          <ModeIcon id={mode.id} />
                        </span>
                        <span
                          className={`font-display font-bold text-xs sm:text-sm uppercase tracking-wide truncate ${
                            isSelected ? categoryTitleClass(mode.category) : 'title-chrome'
                          }`}
                        >
                          {mode.name}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded border font-mono text-[9px] uppercase tracking-wider shrink-0 ${difficultyBadgeClass(
                          mode.difficulty
                        )}`}
                      >
                        {mode.difficulty}
                      </span>
                    </div>

                    <p className="text-xs text-console-text/85 leading-relaxed">
                      {mode.shortDesc}
                    </p>

                    <div className="pt-2 border-t border-console-raised flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="text-console-text/80">
                        {pb !== undefined ? `PB ${pb.toLocaleString()}` : 'UNRANKED'}
                      </span>
                      {isSelected ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-console-bright text-console-base font-bold uppercase shadow-[0_0_10px_rgba(0,240,255,0.28)]">
                          <span className="w-1.5 h-1.5 rounded-full bg-console-cyan animate-pulse" />
                          ACTIVE
                        </span>
                      ) : (
                        <span className="text-console-text/75 uppercase group-hover:text-console-cyan transition-colors">
                          Select
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Scenario Detail Panel + Natural-Aspect Point-Cloud Weapon Bay */}
          <div className="lg:col-span-4 lg:sticky lg:top-20 space-y-3.5">
            <div className="p-4 rounded-lg console-card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className={`font-display font-extrabold text-sm uppercase tracking-wide ${categoryTitleClass(activeModeDef.category)}`}>
                  {activeModeDef.name}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-console-base border border-console-raised text-console-text font-mono text-[9px] uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-console-cyan animate-pulse" />
                  SELECTED
                </span>
              </div>

              <p className="text-xs text-console-text/90 leading-relaxed">
                {activeModeDef.objective}
              </p>

              <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                <div className="p-2.5 rounded console-well">
                  <span className="text-console-text/70 block uppercase">BEHAVIOUR</span>
                  <span className="text-console-bright mt-0.5 block">
                    {activeModeDef.targetBehavior}
                  </span>
                </div>
                <div className="p-2.5 rounded console-well">
                  <span className="text-console-text/70 block uppercase">EFFECTIVE SIZE</span>
                  <span className="text-console-bright mt-0.5 block">
                    {effectiveWithPresetMm}mm ({activeModeDef.radiusScale}x{activeDifficulty !== 'standard' ? ` · ${activeDifficulty}` : ''})
                  </span>
                </div>
              </div>

              <div className="p-2.5 rounded console-well space-y-1.5 text-[10px] font-mono">
                <span className="text-console-text/70 block uppercase">TRAINING FOCUS</span>
                <span className="text-console-text/90 block leading-relaxed">
                  {activeModeDef.goodFor}
                </span>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {activeModeDef.skillTags.map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded bg-console-base border border-console-raised text-[9px] uppercase text-console-cyan/90"
                    >
                      {tag.replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Natural-Aspect Point-Cloud Weapon Preview (Expanded to fill bay cleanly without clipping) */}
            <div className="rounded-lg console-well overflow-hidden flex flex-col">
              <div className="w-full aspect-[2/1] relative overflow-hidden">
                <InteractiveParticleObject
                  variant="weapon"
                  scale={1.07}
                  className="absolute inset-0 w-full h-full"
                />
              </div>
              <div className="px-4 py-2 border-t border-console-raised flex items-center justify-between text-[10px] font-mono uppercase tracking-widest">
                <span className="text-console-text/80">MK-X RAIL CARBINE</span>
                <span className="text-console-bright">DRAG TO INSPECT</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
