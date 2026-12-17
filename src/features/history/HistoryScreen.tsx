import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Award,
  BarChart3,
  Calendar,
  ChevronDown,
  Cloud,
  Crosshair,
  Eye,
  Filter,
  HardDrive,
  History,
  Play,
  ShieldCheck,
  Sliders,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { SessionResult, ShootingMode, TrainingCategory, TrainingSummary } from '../../types';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import {
  getCategoryDefinition,
  getModeDefinition,
  getModesByCategory,
  TRAINING_CATEGORIES,
  TRAINING_MODES,
} from '../../engine/modes';
import {
  BaselineMetricKey,
  BaselineWindow,
  compareTwoSessions,
  computeRollingBaseline,
  filterSessionsByWindow,
  listComparableConfigs,
} from '../../engine/baselines/computeBaselines';
import { computeRatingFromSession } from '../../engine/rating/thresholds';
import { computeSkillProfile } from '../../engine/rating/skillProfile';
import { BaselineTrendChartSvg, DisciplineSummaryBars } from './ProgressCharts';
import { SkillRadar6Axis } from '../results/ResultsCharts';
import { CalibrationPanel } from '../calibration/CalibrationPanel';

type HistorySubTab = 'trends' | 'compare' | 'log' | 'calibration';

interface HistoryScreenProps {
  history: SessionResult[];
  totalCount?: number;
  hasMore?: boolean;
  isLoading?: boolean;
  isLoadingMore?: boolean;
  isCloudUser?: boolean;
  summary?: TrainingSummary | null;
  categoryFilter?: TrainingCategory | 'all';
  modeFilter?: ShootingMode | 'all';
  onChangeCategoryFilter?: (cat: TrainingCategory | 'all') => void;
  onChangeModeFilter?: (mode: ShootingMode | 'all') => void;
  onLoadMore?: () => void;
  onDeleteSession?: (sessionId: string) => void;
  onInspectSession?: (session: SessionResult) => void;
  onStartNewSession: () => void;
}

const METRIC_OPTIONS: { id: BaselineMetricKey; label: string }[] = [
  { id: 'score', label: 'Score' },
  { id: 'rating', label: 'Rating (0-100)' },
  { id: 'accuracy', label: 'Accuracy %' },
  { id: 'hitsPerSec', label: 'Hits / Sec' },
  { id: 'medianTtkMs', label: 'Median TTK' },
];

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  history,
  totalCount,
  hasMore = false,
  isLoading = false,
  isLoadingMore = false,
  isCloudUser = false,
  summary = null,
  categoryFilter = 'all',
  modeFilter = 'all',
  onChangeCategoryFilter,
  onChangeModeFilter,
  onLoadMore,
  onDeleteSession,
  onInspectSession,
  onStartNewSession,
}) => {
  const [subTab, setSubTab] = useState<HistorySubTab>('trends');
  const [windowRange, setWindowRange] = useState<BaselineWindow>('30d');
  const [selectedMetric, setSelectedMetric] = useState<BaselineMetricKey>('score');
  const [selectedCompKey, setSelectedCompKey] = useState<string>('');
  const [compareRunAId, setCompareRunAId] = useState<string>('');
  const [compareRunBId, setCompareRunBId] = useState<string>('');

  // For guest local sessions, apply client-side filtering; cloud users already query filtered rows from Postgres
  const visibleHistory = useMemo(
    () =>
      isCloudUser
        ? history
        : history.filter((item) => {
            const modeDef = getModeDefinition(item.config?.mode ?? 'static_practice');
            const cat = item.category ?? modeDef.category;
            if (categoryFilter !== 'all' && cat !== categoryFilter) return false;
            if (modeFilter !== 'all' && item.config?.mode !== modeFilter) return false;
            return true;
          }),
    [isCloudUser, history, categoryFilter, modeFilter]
  );

  const displayTotal = isCloudUser ? (totalCount ?? visibleHistory.length) : visibleHistory.length;
  const availableModes =
    categoryFilter === 'all' ? TRAINING_MODES : getModesByCategory(categoryFilter);
  const hasActiveFilter = categoryFilter !== 'all' || modeFilter !== 'all';

  const comparableConfigs = useMemo(
    () => listComparableConfigs(visibleHistory),
    [visibleHistory]
  );

  const activeCompKey =
    comparableConfigs.some((c) => c.comparabilityKey === selectedCompKey)
      ? selectedCompKey
      : (comparableConfigs[0]?.comparabilityKey ?? '');

  const rollingBaseline = useMemo(
    () =>
      activeCompKey
        ? computeRollingBaseline(visibleHistory, activeCompKey, { window: windowRange })
        : null,
    [visibleHistory, activeCompKey, windowRange]
  );

  const windowSessions = useMemo(
    () => filterSessionsByWindow(visibleHistory, windowRange),
    [visibleHistory, windowRange]
  );

  const skillProfileWindow = useMemo(
    () => computeSkillProfile(windowSessions, Date.now(), windowRange === '7d' ? 7 : windowRange === '30d' ? 30 : 3650),
    [windowSessions, windowRange]
  );

  // Side-by-side comparison defaults (latest run vs previous run)
  const resolvedRunA =
    visibleHistory.find((s) => s.id === compareRunAId) ?? visibleHistory[0] ?? null;
  const resolvedRunB =
    visibleHistory.find((s) => s.id === compareRunBId) ??
    visibleHistory.find((s) => s.id !== resolvedRunA?.id) ??
    null;

  const comparison = useMemo(() => {
    if (!resolvedRunA || !resolvedRunB) return null;
    return compareTwoSessions(resolvedRunA, resolvedRunB);
  }, [resolvedRunA, resolvedRunB]);

  const formatMetricSummary = (val: number | null, metric: BaselineMetricKey) => {
    if (val === null) return '---';
    if (metric === 'accuracy') return `${val.toFixed(1)}%`;
    if (metric === 'hitsPerSec') return val.toFixed(2);
    if (metric === 'medianTtkMs') return `${Math.round(val)}ms`;
    return Math.round(val).toLocaleString();
  };

  const activeSummaryStats = rollingBaseline ? rollingBaseline[selectedMetric] : null;

  return (
    <div className="space-y-5 animate-fade-in max-w-5xl mx-auto pb-8 px-2 sm:px-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#262932]">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="cyan">{isCloudUser ? 'CLOUD ARCHIVE' : 'LOCAL SANDBOX'}</Badge>
            <span className="text-xs font-mono text-[#9FA4AE]">
              {isCloudUser ? 'SUPABASE RLS ARCHIVE' : 'BROWSER SESSION LOG'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold uppercase tracking-wide mt-1 text-white">
            Progress & Session Archive
          </h1>
          <p className="text-xs text-[#9FA4AE]">
            Rolling baselines matched strictly by mode, duration, shape, diameter & difficulty.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          icon={<Play className="w-4 h-4 fill-current" />}
          onClick={onStartNewSession}
        >
          New Training Run
        </Button>
      </div>

      {/* Compact Cloud Summary Strip (when available) */}
      {isCloudUser && summary && summary.total_sessions > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-lg bg-[#0B0B0B]/85 border border-[#262932]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE]">
              Recorded Sessions ({summary.window_days}d)
            </div>
            <div className="text-2xl font-display font-bold text-white mt-0.5 tabular-nums">
              {summary.total_sessions}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-[#0B0B0B]/85 border border-[#262932]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE]">
              Overall Accuracy
            </div>
            <div className="text-2xl font-display font-bold text-[#22D3EE] mt-0.5 tabular-nums">
              {summary.overall_avg_accuracy !== null ? `${summary.overall_avg_accuracy}%` : '---'}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-[#0B0B0B]/85 border border-[#262932]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE]">
              Mean Reaction Speed
            </div>
            <div className="text-2xl font-display font-bold text-white mt-0.5 tabular-nums">
              {summary.overall_avg_reaction_ms !== null ? `${summary.overall_avg_reaction_ms}ms` : '---'}
            </div>
          </div>
        </div>
      )}

      {/* Discipline & Mode Filters */}
      {(onChangeCategoryFilter || onChangeModeFilter) && (
        <div className="p-3 rounded-lg bg-[#0B0B0B]/85 border border-[#262932] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE] mr-1">
              <Filter className="w-3.5 h-3.5 text-[#22D3EE]" />
              Filter:
            </span>
            <button
              type="button"
              onClick={() => onChangeCategoryFilter?.('all')}
              className={`px-2.5 py-1 rounded text-[11px] font-mono uppercase cursor-pointer border transition-colors ${
                categoryFilter === 'all'
                  ? 'bg-[#1A1A1A] border-[#22D3EE]/60 text-[#22D3EE]'
                  : 'bg-[#0B0B0B] border-[#333333] text-[#9FA4AE] hover:text-white'
              }`}
            >
              All
            </button>
            {TRAINING_CATEGORIES.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onChangeCategoryFilter?.(cat.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono uppercase cursor-pointer border transition-colors ${
                    active
                      ? 'bg-[#1A1A1A] border-[#22D3EE]/60 text-[#22D3EE]'
                      : 'bg-[#0B0B0B] border-[#333333] text-[#9FA4AE] hover:text-white'
                  }`}
                >
                  {cat.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="history-mode-filter" className="text-[10px] font-mono uppercase text-[#9FA4AE]">
              Drill:
            </label>
            <select
              id="history-mode-filter"
              value={modeFilter}
              onChange={(e) => onChangeModeFilter?.(e.target.value as ShootingMode | 'all')}
              className="bg-[#0B0B0B] border border-[#333333] focus:border-[#22D3EE] rounded px-2.5 py-1.5 text-xs font-mono text-white outline-none cursor-pointer"
            >
              <option value="all">All Drills ({availableModes.length})</option>
              {availableModes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  onChangeCategoryFilter?.('all');
                  onChangeModeFilter?.('all');
                }}
                className="text-[11px] font-mono text-[#22D3EE] hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sub-view Switcher */}
      <nav aria-label="Progress and history views" className="flex items-center gap-1.5 border-b border-[#22252D] pb-2 overflow-x-auto">
        {[
          { id: 'trends' as const, label: 'Trends & Baselines', icon: BarChart3 },
          { id: 'compare' as const, label: 'Compare Runs', icon: ArrowLeftRight },
          { id: 'log' as const, label: `Session Log (${displayTotal})`, icon: History },
          ...(import.meta.env.DEV
            ? [{ id: 'calibration' as const, label: 'Calibration (Dev)', icon: Sliders }]
            : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#1A1A1A] border border-[#22D3EE]/60 text-[#22D3EE]'
                  : 'bg-transparent border border-transparent text-[#9FA4AE] hover:text-white hover:bg-[#14161B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Main Content */}
      {isLoading ? (
        <Card className="text-center py-14 px-6">
          <div className="w-8 h-8 rounded-full border-2 border-[#22D3EE]/30 border-t-[#22D3EE] animate-spin mx-auto mb-3" />
          <p className="text-xs font-mono text-[#9FA4AE]">
            Loading paginated training records from Supabase...
          </p>
        </Card>
      ) : visibleHistory.length === 0 ? (
        <Card className="text-center py-16 px-6">
          <div className="max-w-md mx-auto space-y-4">
            <div className="w-16 h-16 rounded-lg bg-[#050608]/70 border border-[#333333] flex items-center justify-center mx-auto text-[#22D3EE]">
              <Crosshair className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-display font-extrabold uppercase text-white">
                {hasActiveFilter ? 'No Matching Sessions' : 'No Practice Records Yet'}
              </h3>
              <p className="text-xs text-[#9FA4AE]">
                {hasActiveFilter
                  ? 'No recorded drills match the active category or mode filter.'
                  : 'Complete a session in the 3D training arena to start building your rolling baselines and skill history.'}
              </p>
            </div>
            {hasActiveFilter ? (
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  onChangeCategoryFilter?.('all');
                  onChangeModeFilter?.('all');
                }}
              >
                Clear Filters
              </Button>
            ) : (
              <Button
                variant="primary"
                size="md"
                icon={<Play className="w-4 h-4 fill-current" />}
                onClick={onStartNewSession}
              >
                Start First Session
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <>
          {/* VIEW 1: TRENDS & ROLLING BASELINES */}
          {subTab === 'trends' && rollingBaseline && (
            <div className="space-y-4">
              {/* Controls Row: Config Picker + Time Window + Metric */}
              <Card className="bg-[#0B0B0B]/85 border-[#262932] space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#1E2129] pb-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1">
                    <label
                      htmlFor="baseline-config-select"
                      className="text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE] shrink-0"
                    >
                      Comparable Config:
                    </label>
                    <select
                      id="baseline-config-select"
                      value={activeCompKey}
                      onChange={(e) => setSelectedCompKey(e.target.value)}
                      className="bg-[#14161B] border border-[#333333] focus:border-[#22D3EE] rounded px-3 py-1.5 text-xs font-mono text-white outline-none cursor-pointer max-w-full"
                    >
                      {comparableConfigs.map((c) => {
                        const modeName = getModeDefinition(c.mode).name;
                        return (
                          <option key={c.comparabilityKey} value={c.comparabilityKey}>
                            {modeName} • {c.duration}s • {c.diameterMm}mm {c.targetShape} ({c.difficulty}, v{c.scoringVersion}) [{c.validRuns} runs]
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Window Selector */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(['7d', '30d', 'all'] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setWindowRange(w)}
                        className={`px-2.5 py-1 rounded text-[11px] font-mono uppercase cursor-pointer border ${
                          windowRange === w
                            ? 'bg-[#1A1A1A] border-[#22D3EE]/60 text-[#22D3EE]'
                            : 'bg-[#0B0B0B] border-[#333333] text-[#9FA4AE] hover:text-white'
                        }`}
                      >
                        {w.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Confidence + Trend Badges */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono uppercase border ${
                        rollingBaseline.confidence === 'high'
                          ? 'bg-[#22D3EE]/10 border-[#22D3EE]/50 text-[#22D3EE]'
                          : rollingBaseline.confidence === 'low'
                            ? 'bg-[#1A1A1A] border-[#333333] text-[#D9D9D9]'
                            : 'bg-[#1A1A1A] border-amber-500/40 text-amber-300'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {rollingBaseline.confidenceLabel}
                    </span>

                    {rollingBaseline.trendDirection !== 'insufficient' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#14161B] border border-[#262932] text-[10px] font-mono uppercase text-[#D9D9D9]">
                        {rollingBaseline.trendDirection === 'improving' ? (
                          <TrendingUp className="w-3.5 h-3.5 text-[#22D3EE]" />
                        ) : rollingBaseline.trendDirection === 'declining' ? (
                          <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
                        ) : (
                          <Activity className="w-3.5 h-3.5 text-[#6B6B6B]" />
                        )}
                        Trend: {rollingBaseline.trendDirection}
                        {rollingBaseline.trendDeltaPct !== null
                          ? ` (${rollingBaseline.trendDeltaPct > 0 ? '+' : ''}${rollingBaseline.trendDeltaPct}%)`
                          : ''}
                      </span>
                    )}

                    {rollingBaseline.excludedInterruptedCount > 0 && (
                      <span className="text-[10px] font-mono text-[#6B6B6B]">
                        ({rollingBaseline.excludedInterruptedCount} interrupted excluded)
                      </span>
                    )}
                  </div>

                  {/* Metric Selector Pills */}
                  <div className="flex items-center gap-1 flex-wrap">
                    {METRIC_OPTIONS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMetric(m.id)}
                        className={`px-2 py-1 rounded text-[10px] font-mono uppercase cursor-pointer border ${
                          selectedMetric === m.id
                            ? 'bg-[#22D3EE]/15 border-[#22D3EE]/60 text-[#22D3EE]'
                            : 'bg-[#14161B] border-[#262932] text-[#9FA4AE] hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Rolling Stat Summary Strip */}
                {activeSummaryStats && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded bg-[#14161B] border border-[#262932]">
                      <div className="text-[10px] font-mono uppercase text-[#6B6B6B]">
                        Rolling Median
                      </div>
                      <div className="text-lg font-display font-bold text-white mt-0.5">
                        {formatMetricSummary(activeSummaryStats.median, selectedMetric)}
                      </div>
                    </div>
                    <div className="p-3 rounded bg-[#14161B] border border-[#262932]">
                      <div className="text-[10px] font-mono uppercase text-[#6B6B6B]">
                        Typical Range (IQR)
                      </div>
                      <div className="text-sm font-mono font-bold text-[#D9D9D9] mt-1">
                        {activeSummaryStats.q1 !== null && activeSummaryStats.q3 !== null
                          ? `${formatMetricSummary(activeSummaryStats.q1, selectedMetric)} – ${formatMetricSummary(activeSummaryStats.q3, selectedMetric)}`
                          : '---'}
                      </div>
                    </div>
                    <div className="p-3 rounded bg-[#14161B] border border-[#262932]">
                      <div className="text-[10px] font-mono uppercase text-[#6B6B6B]">
                        Window Peak (PB)
                      </div>
                      <div className="text-lg font-display font-bold text-[#22D3EE] mt-0.5">
                        {formatMetricSummary(activeSummaryStats.best, selectedMetric)}
                      </div>
                    </div>
                    <div className="p-3 rounded bg-[#14161B] border border-[#262932]">
                      <div className="text-[10px] font-mono uppercase text-[#6B6B6B]">
                        Latest Run
                      </div>
                      <div className="text-lg font-display font-bold text-white mt-0.5">
                        {formatMetricSummary(activeSummaryStats.latest, selectedMetric)}
                      </div>
                    </div>
                  </div>
                )}

                <BaselineTrendChartSvg
                  points={rollingBaseline.points}
                  metric={selectedMetric}
                  baseline={activeSummaryStats!}
                />
              </Card>

              {/* 6-Axis Skill Profile + Discipline Volume */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <Card className="lg:col-span-5 bg-[#0B0B0B]/85 border-[#262932]">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-white flex items-center gap-1.5 mb-1">
                    <Award className="w-3.5 h-3.5 text-[#22D3EE]" />
                    6-Axis Skill Profile ({windowRange.toUpperCase()})
                  </div>
                  <p className="text-[10px] font-mono text-[#6B6B6B] mb-2">
                    {skillProfileWindow.hasEnoughDataForOverall ? (
                      <>
                        Overall Aim Rating:{' '}
                        <span className="text-[#22D3EE]">{skillProfileWindow.overallRating}/100</span>{' '}
                        ({skillProfileWindow.overallTier})
                      </>
                    ) : (
                      <span>Not enough data yet ({skillProfileWindow.overallReadinessHint})</span>
                    )}
                  </p>
                  <SkillRadar6Axis profile={skillProfileWindow} />
                  {skillProfileWindow.weakestAxis ? (
                    <div className="mt-2 pt-2 border-t border-[#1E2129] flex items-center justify-between text-[11px] font-mono">
                      <span className="text-[#6B6B6B]">Priority growth axis:</span>
                      <span className="text-[#D9D9D9]">
                        {skillProfileWindow.weakestAxis.label} ({skillProfileWindow.weakestAxis.rating}/100 • {skillProfileWindow.weakestAxis.confidence})
                      </span>
                    </div>
                  ) : (
                    <div className="mt-2 pt-2 border-t border-[#1E2129] text-[10px] font-mono text-[#6B6B6B]">
                      Play across 4+ scenarios & 3+ skill axes to unlock Overall Aim Rating.
                    </div>
                  )}
                </Card>

                <Card className="lg:col-span-7 bg-[#0B0B0B]/85 border-[#262932] space-y-3">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-white">
                    Discipline Volume & Peak Ratings ({windowRange.toUpperCase()})
                  </div>
                  <DisciplineSummaryBars sessions={windowSessions} />
                </Card>
              </div>
            </div>
          )}

          {/* VIEW 2: SIDE-BY-SIDE COMPARE RUNS */}
          {subTab === 'compare' && (
            <Card className="bg-[#0B0B0B]/85 border-[#262932] space-y-4">
              {visibleHistory.length < 2 || !comparison ? (
                <div className="py-10 text-center text-xs font-mono text-[#6B6B6B]">
                  Record at least 2 sessions to unlock side-by-side Run A vs Run B comparison.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="compare-run-a"
                        className="block text-[10px] font-mono uppercase text-[#22D3EE] mb-1"
                      >
                        Run A (Subject)
                      </label>
                      <select
                        id="compare-run-a"
                        value={resolvedRunA?.id ?? ''}
                        onChange={(e) => setCompareRunAId(e.target.value)}
                        className="w-full bg-[#14161B] border border-[#333333] focus:border-[#22D3EE] rounded px-2.5 py-2 text-xs font-mono text-white outline-none"
                      >
                        {visibleHistory.map((s) => (
                          <option key={s.id} value={s.id}>
                            {getModeDefinition(s.config.mode).name} • {s.score.toLocaleString()} pts ({s.config.duration}s) —{' '}
                            {new Date(s.createdAt).toLocaleString()}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="compare-run-b"
                        className="block text-[10px] font-mono uppercase text-[#9FA4AE] mb-1"
                      >
                        Run B (Baseline)
                      </label>
                      <select
                        id="compare-run-b"
                        value={resolvedRunB?.id ?? ''}
                        onChange={(e) => setCompareRunBId(e.target.value)}
                        className="w-full bg-[#14161B] border border-[#333333] focus:border-[#22D3EE] rounded px-2.5 py-2 text-xs font-mono text-white outline-none"
                      >
                        {visibleHistory.map((s) => (
                          <option key={s.id} value={s.id}>
                            {getModeDefinition(s.config.mode).name} • {s.score.toLocaleString()} pts ({s.config.duration}s) —{' '}
                            {new Date(s.createdAt).toLocaleString()}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {!comparison.sameComparabilityKey ? (
                    <div className="rounded bg-[#1A1A1A] border border-amber-500/40 px-3.5 py-2.5 flex items-start gap-2.5 text-xs font-mono text-amber-300">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold uppercase">Different Config Warning:</span>{' '}
                        {comparison.configDifferences.join(' • ')}. Raw scores are not directly equivalent.
                      </div>
                    </div>
                  ) : (
                    <div className="rounded bg-[#14161B] border border-[#22D3EE]/30 px-3.5 py-2 text-[11px] font-mono text-[#22D3EE] flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4" />
                      Exact comparable configuration matched (same mode, duration, shape, diameter & preset).
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono border-collapse">
                      <thead>
                        <tr className="border-b border-[#22252D] text-[#6B6B6B] uppercase text-[10px]">
                          <th className="py-2 pr-3">Metric</th>
                          <th className="py-2 px-3 text-right text-[#22D3EE]">Run A</th>
                          <th className="py-2 px-3 text-right">Run B</th>
                          <th className="py-2 pl-3 text-right">Delta (A vs B)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {comparison.rows.map((r) => {
                          const fmtVal = (v: number | null) =>
                            v === null ? '---' : `${v.toLocaleString()}${r.unit ? ` ${r.unit}` : ''}`;
                          return (
                            <tr key={r.id} className="border-b border-[#191C23] text-[#D9D9D9]">
                              <td className="py-2 pr-3 font-semibold text-white">{r.label}</td>
                              <td className="py-2 px-3 text-right font-bold">{fmtVal(r.valA)}</td>
                              <td className="py-2 px-3 text-right text-[#9FA4AE]">{fmtVal(r.valB)}</td>
                              <td className="py-2 pl-3 text-right">
                                {r.delta === null ? (
                                  <span className="text-[#6B6B6B]">---</span>
                                ) : (
                                  <span
                                    className={
                                      r.status === 'improved'
                                        ? 'text-[#22D3EE] font-semibold'
                                        : r.status === 'regressed'
                                          ? 'text-rose-400'
                                          : 'text-[#6B6B6B]'
                                    }
                                  >
                                    {r.delta > 0 ? '+' : ''}
                                    {r.delta}
                                    {r.unit ? ` ${r.unit}` : ''}
                                    {r.deltaPct !== null ? ` (${r.deltaPct > 0 ? '+' : ''}${r.deltaPct}%)` : ''}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Card>
          )}

          {/* VIEW 3: ENHANCED SESSION LOG */}
          {subTab === 'log' && (
            <Card
              title="Recorded Practice Sessions"
              subtitle={`Showing ${visibleHistory.length} of ${displayTotal} completed session${displayTotal === 1 ? '' : 's'}`}
              icon={<History className="w-4 h-4" />}
            >
              <div className="overflow-x-auto -mx-4 -my-2">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-[#050608]/70 text-[#9FA4AE] uppercase tracking-wider border-b border-[#35383E]/70">
                    <tr>
                      <th className="py-3 px-4">Date & Time</th>
                      <th className="py-3 px-4">Mode & Config</th>
                      <th className="py-3 px-4 text-right">Score / Rating</th>
                      <th className="py-3 px-4 text-right">Accuracy</th>
                      <th className="py-3 px-4 text-center">Hits / Miss</th>
                      <th className="py-3 px-4 text-right">Key Metric</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#35383E]/55 text-[#E4E2E3]">
                    {visibleHistory.map((item) => {
                      const dateStr = new Date(item.createdAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });

                      const modeDef = getModeDefinition(item.config?.mode ?? 'static_practice');
                      const catDef = getCategoryDefinition(item.category ?? modeDef.category);
                      const metrics = item.modeMetrics ?? {};
                      const ratingInfo = computeRatingFromSession(item);
                      const rowSv = item.scoringVersion ?? 1;

                      let keyMetric = item.avgReactionTimeMs > 0 ? `${item.avgReactionTimeMs}ms` : '---';
                      if (item.computedMetrics?.medianTtkMs) {
                        keyMetric = `${item.computedMetrics.medianTtkMs}ms TTK`;
                      } else if (modeDef.isTracking && metrics.trackingTimeSec !== undefined) {
                        keyMetric = `${metrics.trackingTimeSec}s on tgt`;
                      } else if (catDef.id === 'survival' && metrics.targetsEscaped !== undefined) {
                        keyMetric = `${metrics.targetsEscaped} escaped`;
                      } else if (catDef.id === 'switching' && metrics.wrongSelections !== undefined) {
                        keyMetric = `${metrics.wrongSelections} wrong`;
                      } else if (catDef.id === 'reaction' && metrics.fastestReactionMs) {
                        keyMetric = `${metrics.fastestReactionMs}ms best`;
                      }

                      return (
                        <tr key={item.id} className="hover:bg-[#1F2023]/40 transition-colors">
                          <td className="py-3.5 px-4 text-[#9FA4AE] whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-3.5 h-3.5 text-[#BEC7D7]" />
                              <span>{dateStr}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-display font-semibold uppercase text-white">
                                {modeDef.name}
                              </span>
                              {item.difficulty && item.difficulty !== 'standard' && (
                                <span className="px-1 py-0.2 rounded bg-[#0B0B0B] border border-[#22D3EE]/40 text-[9px] font-mono uppercase text-[#22D3EE]">
                                  {item.difficulty}
                                </span>
                              )}
                              {item.interrupted && (
                                <span className="px-1 py-0.2 rounded bg-[#1A1A1A] border border-amber-500/40 text-[9px] font-mono uppercase text-amber-300">
                                  Interrupted
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#9FA4AE]">
                              {catDef.shortLabel} &bull; {item.config.duration}s &bull; {item.config.targetShape} ({item.config.targetSize})
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="font-bold text-white text-sm">
                              {item.score.toLocaleString()}{' '}
                              <span className="text-[10px] font-normal text-[#6B6B6B]">v{rowSv}</span>
                            </div>
                            <div className="text-[10px] text-[#22D3EE]">
                              {ratingInfo.rating}/100 ({ratingInfo.tier})
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold">
                            {item.accuracy}%
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="text-[#22D3EE]">{item.hits}</span> /{' '}
                            <span className="text-rose-400">{item.misses}</span>
                          </td>
                          <td className="py-3.5 px-4 text-right text-[#D9D9D9] font-bold whitespace-nowrap">
                            {keyMetric}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {onInspectSession && (
                                <button
                                  type="button"
                                  onClick={() => onInspectSession(item)}
                                  title="Open full Results debrief"
                                  className="px-2 py-1 rounded bg-[#14161B] border border-[#333333] hover:border-[#22D3EE] text-[10px] text-[#D9D9D9] hover:text-[#22D3EE] inline-flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Eye className="w-3 h-3" />
                                  Debrief
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setCompareRunAId(item.id);
                                  setSubTab('compare');
                                }}
                                title="Set as Run A in Compare view"
                                className="px-1.5 py-1 rounded bg-[#14161B] border border-[#333333] hover:border-[#22D3EE] text-[10px] text-[#9FA4AE] hover:text-[#22D3EE] cursor-pointer"
                              >
                                Compare
                              </button>
                              {item.syncStatus === 'synced' ? (
                                <span
                                  title="Stored in Supabase Cloud"
                                  className="inline-flex items-center text-[#22D3EE]"
                                >
                                  <Cloud className="w-3.5 h-3.5" />
                                </span>
                              ) : (
                                <span
                                  title="Guest browser storage"
                                  className="inline-flex items-center text-[#6B6B6B]"
                                >
                                  <HardDrive className="w-3.5 h-3.5" />
                                </span>
                              )}
                              {isCloudUser && item.syncStatus === 'synced' && onDeleteSession && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteSession(item.id)}
                                  title="Delete session record"
                                  className="p-1 rounded text-[#9FA4AE] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {hasMore && onLoadMore && (
                <div className="pt-4 mt-2 border-t border-[#35383E]/50 flex justify-center">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<ChevronDown className="w-4 h-4" />}
                    disabled={isLoadingMore}
                    onClick={onLoadMore}
                  >
                    {isLoadingMore ? 'Loading More...' : 'Load Older Sessions'}
                  </Button>
                </div>
              )}
            </Card>
          )}

          {/* VIEW 4: DEV-ONLY CALIBRATION SANDBOX */}
          {import.meta.env.DEV && subTab === 'calibration' && (
            <CalibrationPanel sessions={visibleHistory} />
          )}
        </>
      )}
    </div>
  );
};
