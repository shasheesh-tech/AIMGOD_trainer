import React, { useMemo, useState } from 'react';
import {
  Award,
  ListChecks,
  Play,
  Plus,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import {
  DifficultyPreset,
  SessionConfig,
  SessionDuration,
  ShootingMode,
} from '../../../types';
import {
  BENCHMARK_CONFIG_STATUS,
  BenchmarkTier,
  PROVISIONAL_BENCHMARK_TIERS,
} from '../../../engine/benchmarks/thresholds';
import { evaluateBenchmarkTier } from '../../../engine/benchmarks/scorer';
import {
  BUILTIN_PLAYLISTS,
  TrainingPlaylist,
  PlaylistStep,
  buildPlaylistQueue,
  getPlaylistTotalMinutes,
  loadCustomPlaylists,
  saveCustomPlaylists,
} from '../../../engine/playlists';
import { getModeDefinition, TRAINING_MODES } from '../../../engine/modes';
import { Button } from '../../../components/ui/Button';

interface BenchmarkPlaylistModalProps {
  open: boolean;
  onClose: () => void;
  bestScoresByMode: Partial<Record<ShootingMode, number>>;
  onStartBenchmark: (mode: ShootingMode) => void;
  onStartPlaylist: (playlist: TrainingPlaylist, queue: PlaylistStep[]) => void;
  activeDifficulty: DifficultyPreset;
}

export const BenchmarkPlaylistModal: React.FC<BenchmarkPlaylistModalProps> = ({
  open,
  onClose,
  bestScoresByMode,
  onStartBenchmark,
  onStartPlaylist,
  activeDifficulty,
}) => {
  const [tab, setTab] = useState<'benchmarks' | 'playlists'>('benchmarks');
  const [tier, setTier] = useState<BenchmarkTier>('novice');
  const [shuffleOrder, setShuffleOrder] = useState<boolean>(false);
  const [customLists, setCustomLists] = useState<TrainingPlaylist[]>(() =>
    loadCustomPlaylists()
  );

  // Custom playlist creator state
  const [creatingCustom, setCreatingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customSteps, setCustomSteps] = useState<PlaylistStep[]>([
    { mode: 'gridshot', duration: 60, difficulty: activeDifficulty },
    { mode: 'strafe_track', duration: 60, difficulty: activeDifficulty },
  ]);

  const evaluation = useMemo(
    () => evaluateBenchmarkTier(tier, bestScoresByMode),
    [tier, bestScoresByMode]
  );

  if (!open) return null;

  const tierMeta = PROVISIONAL_BENCHMARK_TIERS[tier];
  const allPlaylists = [...BUILTIN_PLAYLISTS, ...customLists];

  const handleSaveCustomPlaylist = () => {
    const cleanName = customName.trim();
    if (!cleanName || customSteps.length === 0) return;
    const nextList: TrainingPlaylist = {
      id: `custom_${Date.now().toString(36)}`,
      name: cleanName,
      tagline: `${customSteps.length} custom drill${customSteps.length === 1 ? '' : 's'} curated by user.`,
      isCustom: true,
      steps: customSteps,
    };
    const updated = [...customLists, nextList];
    setCustomLists(updated);
    saveCustomPlaylists(updated);
    setCreatingCustom(false);
    setCustomName('');
  };

  const handleDeleteCustom = (id: string) => {
    const updated = customLists.filter((p) => p.id !== id);
    setCustomLists(updated);
    saveCustomPlaylists(updated);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Benchmarks and Training Routines"
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] rounded-lg console-panel border border-console-raised flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-console-raised flex items-center justify-between gap-4 bg-[#0D0E12]">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-console-cyan">
              ASSESSMENT &amp; ROUTINES
            </div>
            <h2 className="text-lg sm:text-xl font-display font-extrabold uppercase tracking-wide title-cyan-chrome">
              Benchmarks &amp; Training Playlists
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex p-0.5 rounded bg-console-base border border-console-raised">
              <button
                type="button"
                onClick={() => setTab('benchmarks')}
                className={`px-3 py-1.5 rounded-sm text-xs font-display font-bold uppercase cursor-pointer flex items-center gap-1.5 ${
                  tab === 'benchmarks'
                    ? 'bg-console-panel text-console-cyan border border-console-cyan/50'
                    : 'text-console-text hover:text-console-bright'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                Benchmarks
              </button>
              <button
                type="button"
                onClick={() => setTab('playlists')}
                className={`px-3 py-1.5 rounded-sm text-xs font-display font-bold uppercase cursor-pointer flex items-center gap-1.5 ${
                  tab === 'playlists'
                    ? 'bg-console-panel text-console-cyan border border-console-cyan/50'
                    : 'text-console-text hover:text-console-bright'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5" />
                Routines
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded bg-console-base border border-console-raised text-console-text hover:text-console-bright cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {tab === 'benchmarks' ? (
            <>
              {/* Tier Switcher + Provisional Disclaimer */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  {(['novice', 'intermediate', 'advanced'] as BenchmarkTier[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTier(t)}
                      className={`px-3 py-1.5 rounded text-xs font-mono uppercase cursor-pointer border transition-colors ${
                        tier === t
                          ? 'bg-console-panel border-console-cyan/60 text-console-cyan font-bold'
                          : 'bg-console-base border-console-raised text-console-text hover:text-console-bright'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <span className="px-2.5 py-1 rounded bg-console-base border border-brand-amber/40 text-[10px] font-mono text-brand-amber uppercase">
                  Provisional Thresholds • 60s Standard
                </span>
              </div>

              <p className="text-[11px] font-mono text-console-text/80 bg-console-base border border-console-raised rounded px-3.5 py-2.5">
                {BENCHMARK_CONFIG_STATUS.notice}
              </p>

              {/* Overall Harmonic Mean Rank Summary */}
              <div className="p-4 rounded-lg console-well flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-console-text/75">
                    {tierMeta.label} • {tierMeta.subtitle}
                  </div>
                  <div className="text-2xl font-display font-extrabold uppercase title-cyan-chrome mt-0.5">
                    {evaluation.overallRank}
                  </div>
                </div>
                <div className="flex items-center gap-5 font-mono">
                  <div className="text-right">
                    <div className="text-[10px] text-console-text/75 uppercase">Harmonic Energy</div>
                    <div className="text-xl font-bold text-console-cyan tabular-nums">
                      {evaluation.harmonicEnergy}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-console-text/75 uppercase">Coverage</div>
                    <div className="text-xl font-bold text-console-bright tabular-nums">
                      {evaluation.completedSubcategories}/{evaluation.totalSubcategories}
                    </div>
                  </div>
                </div>
              </div>

              {/* 6 Subcategory Benchmark Rows */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {evaluation.subcategories.map((sub) => {
                  const maxTierEnergy = tierMeta.maxEnergy;
                  const pct = Math.min(100, Math.round((sub.energy / maxTierEnergy) * 100));
                  return (
                    <div
                      key={`${tier}_${sub.mode}`}
                      className="p-3.5 rounded-lg console-card flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-mono uppercase text-console-cyan/85">
                            {sub.subcategory.replace('_', ' ')}
                          </div>
                          <div className="text-sm font-display font-bold uppercase text-console-bright">
                            {sub.label}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-console-base border border-console-raised text-[10px] font-mono uppercase text-console-cyan">
                          {sub.rank} • {sub.energy}E
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-mono text-console-text/80">
                          <span>Best Score: {sub.bestScore > 0 ? sub.bestScore.toLocaleString() : '—'}</span>
                          <span>{pct}% of {tierMeta.id} cap</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-console-base overflow-hidden">
                          <div
                            className="h-full bg-console-cyan transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Play className="w-3.5 h-3.5 fill-current" />}
                        onClick={() => {
                          onStartBenchmark(sub.mode);
                          onClose();
                        }}
                      >
                        Run 60s Benchmark
                      </Button>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              {/* Routines Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-mono text-console-text cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={shuffleOrder}
                    onChange={(e) => setShuffleOrder(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#00F0FF]"
                  />
                  <Shuffle className="w-3.5 h-3.5 text-console-cyan" />
                  <span>Rotate / Shuffle Scenario Order (anti-memorization)</span>
                </label>

                <Button
                  variant="outline"
                  size="sm"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setCreatingCustom((v) => !v)}
                >
                  {creatingCustom ? 'Cancel Builder' : 'Custom Playlist'}
                </Button>
              </div>

              {/* Inline Custom Playlist Creator */}
              {creatingCustom && (
                <div className="p-4 rounded-lg console-well border border-console-cyan/40 space-y-3">
                  <div className="text-xs font-display font-bold uppercase text-console-cyan">
                    Build Custom Routine
                  </div>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Routine name (e.g. Valorant Crisp Warmup)"
                    className="w-full bg-console-base border border-console-raised focus:border-console-cyan rounded px-3 py-2 text-xs font-mono text-console-bright outline-none"
                  />

                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {customSteps.map((step, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                        <select
                          value={step.mode}
                          onChange={(e) => {
                            const next = [...customSteps];
                            next[idx] = { ...step, mode: e.target.value as ShootingMode };
                            setCustomSteps(next);
                          }}
                          className="col-span-6 bg-console-base border border-console-raised rounded px-2 py-1.5 text-xs font-mono text-console-bright"
                        >
                          {TRAINING_MODES.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={step.duration}
                          onChange={(e) => {
                            const next = [...customSteps];
                            next[idx] = {
                              ...step,
                              duration: Number(e.target.value) as SessionDuration,
                            };
                            setCustomSteps(next);
                          }}
                          className="col-span-2 bg-console-base border border-console-raised rounded px-2 py-1.5 text-xs font-mono text-console-bright"
                        >
                          {([15, 30, 60, 90, 120, 180] as SessionDuration[]).map((d) => (
                            <option key={d} value={d}>
                              {d}s
                            </option>
                          ))}
                        </select>
                        <select
                          value={step.difficulty}
                          onChange={(e) => {
                            const next = [...customSteps];
                            next[idx] = {
                              ...step,
                              difficulty: e.target.value as DifficultyPreset,
                            };
                            setCustomSteps(next);
                          }}
                          className="col-span-3 bg-console-base border border-console-raised rounded px-2 py-1.5 text-xs font-mono text-console-bright"
                        >
                          <option value="easy">Easy</option>
                          <option value="standard">Standard</option>
                          <option value="hard">Hard</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setCustomSteps((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="col-span-1 p-1.5 text-console-text hover:text-brand-rose cursor-pointer"
                          aria-label="Remove step"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() =>
                        setCustomSteps((prev) => [
                          ...prev,
                          { mode: 'sixshot', duration: 60, difficulty: activeDifficulty },
                        ])
                      }
                    >
                      Add Drill Step
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!customName.trim() || customSteps.length === 0}
                      onClick={handleSaveCustomPlaylist}
                    >
                      Save Custom Playlist
                    </Button>
                  </div>
                </div>
              )}

              {/* Built-in + Custom Playlists */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {allPlaylists.map((pl) => (
                  <div
                    key={pl.id}
                    className="p-4 rounded-lg console-card flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm uppercase text-console-bright">
                          {pl.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-console-base border border-console-raised text-[10px] font-mono text-console-cyan">
                            {pl.steps.length} drills • ~{getPlaylistTotalMinutes(pl)}m
                          </span>
                          {pl.isCustom && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCustom(pl.id)}
                              className="p-1 text-console-text hover:text-brand-rose cursor-pointer"
                              title="Delete custom playlist"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-console-text/80">{pl.tagline}</p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {pl.steps.slice(0, 6).map((s, idx) => (
                          <span
                            key={idx}
                            className="px-1.5 py-0.5 rounded bg-console-base border border-console-raised text-[9px] font-mono text-console-text/85"
                          >
                            {getModeDefinition(s.mode).name}
                          </span>
                        ))}
                        {pl.steps.length > 6 && (
                          <span className="px-1.5 py-0.5 text-[9px] font-mono text-console-text/70">
                            +{pl.steps.length - 6} more
                          </span>
                        )}
                      </div>
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      icon={<Play className="w-3.5 h-3.5 fill-current" />}
                      onClick={() => {
                        const queue = buildPlaylistQueue(pl, shuffleOrder);
                        onStartPlaylist(pl, queue);
                        onClose();
                      }}
                    >
                      Start Routine
                    </Button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export type { SessionConfig };
