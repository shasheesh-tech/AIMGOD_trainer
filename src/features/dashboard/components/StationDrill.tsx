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
import { MODE_SKILL_MATRIX, SKILL_AXIS_LABELS, SkillAxisId } from '../../../config/analyticsConfig';
import { InteractiveParticleObject } from '../../../components/three/InteractiveParticleObject';
import { InstrumentPanel } from '../../../components/ui/InstrumentPanel';
import { BracketChip, SignalTone } from '../../../components/ui/BracketChip';
import { audioEngine } from '../../../audio/audioEngine';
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

function difficultyTone(tier: DifficultyTier): SignalTone {
  switch (tier) {
    case 'Extreme':
      return 'danger';
    case 'High Speed':
      return 'warn';
    case 'Precision':
      return 'cyan';
    default:
      return 'neutral';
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
  }
}

function categoryIconClass(id: TrainingCategory): string {
  switch (id) {
    case 'flick':
      return 'text-cyan-400';
    case 'tracking':
      return 'text-emerald-400';
    case 'switching':
      return 'text-blue-400';
    case 'reaction':
      return 'text-amber-400';
    case 'survival':
      return 'text-rose-400';
  }
}

function categoryIconHoverClass(id: TrainingCategory): string {
  switch (id) {
    case 'flick':
      return 'text-lab-label group-hover:text-cyan-400';
    case 'tracking':
      return 'text-lab-label group-hover:text-emerald-400';
    case 'switching':
      return 'text-lab-label group-hover:text-blue-400';
    case 'reaction':
      return 'text-lab-label group-hover:text-amber-400';
    case 'survival':
      return 'text-lab-label group-hover:text-rose-400';
  }
}

function categoryCardShade(id: TrainingCategory): string {
  return `cat-card-${id}`;
}

function categorySkillBarClass(id: TrainingCategory): string {
  switch (id) {
    case 'flick':
      return 'bg-cyan-400';
    case 'tracking':
      return 'bg-emerald-400';
    case 'switching':
      return 'bg-blue-400';
    case 'reaction':
      return 'bg-amber-400';
    case 'survival':
      return 'bg-rose-400';
  }
}

function getTopSkillEmphasis(mode: ShootingMode): { short: string; pct: number }[] {
  const row = MODE_SKILL_MATRIX[mode];
  if (!row) return [];
  return (Object.entries(row) as [SkillAxisId, number][])
    .filter(([, weight]) => weight > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([axis, weight]) => ({
      short: SKILL_AXIS_LABELS[axis].short,
      pct: Math.round(weight * 100),
    }));
}

/**
 * Station 01 — Drill Selection.
 * Equal-height drill cards, full untruncated discipline & drill names, compact skill-emphasis indicators,
 * corner lock-on brackets on selection, and calibrated selected-drill breakdown + 3D carbine preview.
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
    <InstrumentPanel variant="surface" className="overflow-hidden">
      <StationHeader
        eyebrow="01 / DRILL SELECTION"
        title="Training Mode Library"
        titleClassName={categoryTitleClass(selectedCategory)}
        description={`Browse 5 training disciplines and ${TRAINING_MODES.length} real-time 3D shooting scenarios.`}
        statusLabel="ACTIVE DRILL"
        statusValue={`${activeModeDef.name}${activeDifficulty !== 'standard' ? ` · ${activeDifficulty.toUpperCase()}` : ''}`}
      />

      <div className="p-5 space-y-5">
        {/* 5 Interactive Category Tabs with Category Color Shades + Apple Glass Hover */}
        <div
          role="tablist"
          aria-label="Training categories"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5"
        >
          {TRAINING_CATEGORIES.map((cat) => {
            const isCatActive = selectedCategory === cat.id;
            const modeCount = getModesByCategory(cat.id).length;

            return (
              <button
                key={cat.id}
                role="tab"
                aria-selected={isCatActive}
                type="button"
                onClick={() => {
                  if (selectedCategory !== cat.id) {
                    audioEngine.playUiSelect();
                  }
                  onSelectCategory(cat.id);
                }}
                className={`group lock-on-card apple-hover ${categoryCardShade(cat.id)} px-3 py-2.5 rounded-sm text-left cursor-pointer flex items-center justify-between gap-2 console-focus ${
                  isCatActive
                    ? 'apple-tab-shiny'
                    : 'console-card hover:border-lab-bevel'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`mt-0.5 shrink-0 symbol-interactive ${
                      isCatActive
                        ? `${categoryIconClass(cat.id)} symbol-active-spring`
                        : categoryIconHoverClass(cat.id)
                    }`}
                  >
                    <CategoryIcon id={cat.id} />
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`font-display font-bold text-xs uppercase tracking-wider leading-snug ${
                        isCatActive ? categoryTitleClass(cat.id) : `${categoryTitleClass(cat.id)} opacity-85 group-hover:opacity-100`
                      }`}
                    >
                      {cat.label}
                    </div>
                    <div className="text-[11px] font-mono text-lab-label tabular-nums">
                      {modeCount} drills
                    </div>
                  </div>
                </div>
                {isCatActive && (
                  <span
                    className="w-2 h-2 rounded-full bg-console-cyan shrink-0 shadow-[0_0_8px_rgba(0,240,255,0.85)]"
                    title="Active category"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Subcategory Filter + Difficulty Preset + Benchmarks/Playlists Toolbar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 p-3 rounded-sm console-well">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedSubcategory('all')}
              className={`apple-hover px-2.5 py-1 rounded-sm text-[11px] font-mono uppercase cursor-pointer border ${
                selectedSubcategory === 'all'
                  ? 'apple-tab-shiny text-console-cyan font-semibold'
                  : 'bg-lab-void border-lab-rule text-lab-label hover:text-lab-peak'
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
                  className={`apple-hover px-2.5 py-1 rounded-sm text-[11px] font-mono uppercase cursor-pointer border ${
                    active
                      ? 'apple-tab-shiny text-console-cyan font-semibold'
                      : 'bg-lab-void border-lab-rule text-lab-label hover:text-lab-peak'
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
                className="inline-flex items-center p-0.5 rounded-sm bg-lab-void border border-lab-rule"
              >
                {(['easy', 'standard', 'hard'] as DifficultyPreset[]).map((preset) => {
                  const active = activeDifficulty === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onSelectDifficulty(preset)}
                      className={`apple-hover px-2.5 py-1 rounded-sm text-[11px] font-mono uppercase cursor-pointer ${
                        active
                          ? 'apple-tab-shiny text-console-cyan border font-semibold'
                          : 'text-lab-label hover:text-lab-peak border border-transparent'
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
                className="tactile-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-lab-chassis hover:bg-lab-bevel/60 border border-console-cyan/45 hover:border-console-cyan text-[11px] font-mono uppercase text-console-cyan font-semibold cursor-pointer console-focus"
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
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-lab-void border border-lab-rule hover:border-lab-bevel text-[11px] font-mono uppercase text-lab-label hover:text-lab-peak cursor-pointer console-focus"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Inspector</span>
              </button>
            )}
          </div>
        </div>

        {/* Equal-Height Scenario Grid + Selected Scenario Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
              <span className={`text-xs font-display font-extrabold uppercase tracking-wider ${categoryTitleClass(selectedCategory)}`}>
                {categoryDef.label}
              </span>
              <span className="text-[13px] font-sans text-lab-label">
                {categoryDef.tagline}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 items-stretch">
              {categoryModes.map((mode) => {
                const isSelected = config.mode === mode.id;
                const pb = bestScoresByMode[mode.id];
                const topAxes = getTopSkillEmphasis(mode.id);

                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onSelectMode(mode.id)}
                    aria-pressed={isSelected}
                    className={`group lock-on-card apple-hover ${categoryCardShade(mode.category)} h-full p-4 rounded-md text-left flex flex-col justify-between gap-3 cursor-pointer console-focus ${
                      isSelected
                        ? 'console-card-selected apple-tab-shiny'
                        : 'console-card hover:border-lab-bevel'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`symbol-interactive mt-0.5 p-1.5 rounded-sm border shrink-0 transition-colors ${
                              isSelected
                                ? `bg-lab-void border-console-cyan/60 ${categoryIconClass(mode.category)} symbol-active-spring`
                                : `bg-lab-void border-lab-rule ${categoryIconHoverClass(mode.category)}`
                            }`}
                          >
                            <ModeIcon id={mode.id} />
                          </span>
                          <span
                            className={`font-display font-bold text-sm uppercase tracking-wide leading-snug break-words ${
                              isSelected ? categoryTitleClass(mode.category) : `${categoryTitleClass(mode.category)} opacity-90 group-hover:opacity-100`
                            }`}
                          >
                            {mode.name}
                          </span>
                        </div>
                        <BracketChip tone={difficultyTone(mode.difficulty)} className="shrink-0">
                          {mode.difficulty}
                        </BracketChip>
                      </div>

                      <p className="text-[13px] font-sans text-lab-ink/85 leading-relaxed">
                        {mode.shortDesc}
                      </p>
                    </div>

                    <div className="space-y-2.5 pt-2">
                      {/* Compact Skill-Emphasis Indicators from MODE_SKILL_MATRIX */}
                      {topAxes.length > 0 && (
                        <div className="flex items-center gap-3 text-[11px] font-mono text-lab-label">
                          {topAxes.map((ax) => (
                            <span key={ax.short} className="inline-flex items-center gap-1.5">
                              <span>{ax.short}</span>
                              <span className="w-10 h-1 rounded-full bg-lab-rule overflow-hidden">
                                <span
                                  className={`block h-full transition-colors ${
                                    isSelected ? categorySkillBarClass(mode.category) : 'bg-lab-ink/70 group-hover:bg-lab-peak'
                                  }`}
                                  style={{ width: `${Math.min(100, ax.pct)}%` }}
                                />
                              </span>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="pt-2 border-t border-lab-rule flex items-center justify-between gap-2 text-[11px] font-mono">
                        {pb !== undefined ? (
                          <BracketChip tone="ok">PB {pb.toLocaleString()}</BracketChip>
                        ) : (
                          <span className="text-lab-label">NO PB</span>
                        )}
                        {isSelected ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-lab-peak text-lab-void font-semibold uppercase">
                            <span className="w-1.5 h-1.5 rounded-full bg-console-cyan" />
                            Active
                          </span>
                        ) : (
                          <span className="text-lab-label uppercase group-hover:text-console-cyan transition-colors">
                            Select
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Scenario Detail Panel + Natural-Aspect Point-Cloud Weapon Bay */}
          <div className="lg:col-span-4 lg:sticky lg:top-20 space-y-3.5">
            <InstrumentPanel variant="surface" className="p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-lab-rule">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-lab-label">
                    Selected Specification
                  </div>
                  <h3 className={`font-display font-extrabold text-base uppercase tracking-wide mt-0.5 ${categoryTitleClass(activeModeDef.category)}`}>
                    {activeModeDef.name}
                  </h3>
                </div>
                <BracketChip tone="cyan" dot>
                  Selected
                </BracketChip>
              </div>

              <p className="text-[13px] font-sans text-lab-ink/90 leading-relaxed">
                {activeModeDef.objective}
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-sm console-well">
                  <span className="text-[11px] font-mono text-lab-label block uppercase">
                    Behaviour
                  </span>
                  <span className="text-[13px] font-sans text-lab-peak mt-0.5 block leading-snug">
                    {activeModeDef.targetBehavior}
                  </span>
                </div>
                <div className="p-2.5 rounded-sm console-well">
                  <span className="text-[11px] font-mono text-lab-label block uppercase">
                    Effective Size
                  </span>
                  <span className="text-xs font-mono font-semibold text-lab-peak mt-0.5 block tabular-nums">
                    {effectiveWithPresetMm}mm ({activeModeDef.radiusScale}x
                    {activeDifficulty !== 'standard' ? ` · ${activeDifficulty}` : ''})
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-sm console-well space-y-2">
                <span className="text-[11px] font-mono text-lab-label block uppercase">
                  Training Focus
                </span>
                <span className="text-[13px] font-sans text-lab-ink/90 block leading-relaxed">
                  {activeModeDef.goodFor}
                </span>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {activeModeDef.skillTags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-sm bg-lab-void border border-lab-rule text-[11px] font-mono uppercase text-console-cyan/90"
                    >
                      {tag.replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
              </div>
            </InstrumentPanel>

            {/* Point-Cloud Weapon Preview */}
            <div className="rounded-md console-well overflow-hidden flex flex-col">
              <div className="w-full aspect-[2/1] relative overflow-hidden">
                <InteractiveParticleObject
                  variant="weapon"
                  scale={1.07}
                  className="absolute inset-0 w-full h-full"
                />
              </div>
              <div className="px-4 py-2 border-t border-lab-rule flex items-center justify-between text-[11px] font-mono uppercase tracking-wider">
                <span className="text-lab-label">MK-X Rail Carbine</span>
                <span className="text-lab-ink">Drag to Inspect</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </InstrumentPanel>
  );
};
