import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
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
import { PageFrame } from '../../components/ui/PageFrame';
import { InstrumentPanel } from '../../components/ui/InstrumentPanel';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { BracketChip } from '../../components/ui/BracketChip';
import { TelemetryReadout } from '../../components/ui/TelemetryReadout';
import { TabStrip } from '../../components/ui/TabStrip';
import { ChartFrame } from '../../components/ui/ChartFrame';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonPanel } from '../../components/ui/SkeletonPanel';
import { Button } from '../../components/ui/Button';
import {
  getCategoryDefinition,
  getModeDefinition,
  getModesByCategory,
  TRAINING_CATEGORIES,
  TRAINING_MODES,
} from '../../engine/modes';
import { METRIC_DEFINITIONS } from '../../engine/metrics/definitions';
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
    <PageFrame tier="standard" className="space-y-5 animate-fade-in pb-8">
      {/* Header Hero */}
      <InstrumentPanel variant="hero" className="p-5 sm:p-6">
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isCloudUser && summary && summary.total_sessions > 0
              ? 'lab-header-ruler pb-4 border-b border-lab-rule'
              : ''
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <BracketChip tone="cyan" dot>
                {isCloudUser ? 'CLOUD ARCHIVE' : 'LOCAL SANDBOX'}
              </BracketChip>
              <span className="text-xs font-mono text-lab-label uppercase tracking-wider">
                {isCloudUser ? 'SUPABASE RLS ARCHIVE' : 'BROWSER SESSION LOG'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold uppercase tracking-wide text-lab-peak pt-1">
              Progress &amp; Session Archive
            </h1>
            <p className="text-xs font-sans text-lab-label">
              Rolling baselines matched strictly by mode, duration, shape, diameter &amp; difficulty.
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4">
            <TelemetryReadout
              label={`Recorded Sessions (${summary.window_days}d)`}
              value={summary.total_sessions}
            />
            <TelemetryReadout
              label="Overall Accuracy"
              value={summary.overall_avg_accuracy !== null ? `${summary.overall_avg_accuracy}%` : '---'}
              accent
            />
            <TelemetryReadout
              label={METRIC_DEFINITIONS.meanTimeToKillLegacy.label}
              tooltipTitle={METRIC_DEFINITIONS.meanTimeToKillLegacy.label}
              tooltipContent={METRIC_DEFINITIONS.meanTimeToKillLegacy.definition}
              value={summary.overall_avg_reaction_ms !== null ? summary.overall_avg_reaction_ms : '---'}
              unit={summary.overall_avg_reaction_ms !== null ? 'ms' : undefined}
            />
          </div>
        )}
      </InstrumentPanel>

      {/* Discipline & Mode Filters */}
      {(onChangeCategoryFilter || onChangeModeFilter) && (
        <InstrumentPanel variant="surface" className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-lab-label mr-1">
              <Filter className="w-3.5 h-3.5 text-console-cyan" />
              Filter:
            </span>
            <button
              type="button"
              onClick={() => onChangeCategoryFilter?.('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono uppercase cursor-pointer border transition-colors ${
                categoryFilter === 'all'
                  ? 'bg-console-surface border-console-cyan/70 text-console-cyan'
                  : 'bg-console-well border-lab-rule text-lab-label hover:text-lab-peak hover:border-lab-bevel'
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
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono uppercase cursor-pointer border transition-colors ${
                    active
                      ? 'bg-console-surface border-console-cyan/70 text-console-cyan'
                      : 'bg-console-well border-lab-rule text-lab-label hover:text-lab-peak hover:border-lab-bevel'
                  }`}
                >
                  {cat.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="history-mode-filter" className="text-[11px] font-mono uppercase text-lab-label">
              Drill:
            </label>
            <select
              id="history-mode-filter"
              value={modeFilter}
              onChange={(e) => onChangeModeFilter?.(e.target.value as ShootingMode | 'all')}
              className="bg-console-well border border-lab-bevel focus:border-console-cyan rounded-md px-2.5 py-1.5 text-xs font-mono text-lab-peak outline-none cursor-pointer console-focus"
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
                className="text-xs font-mono text-console-cyan hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </InstrumentPanel>
      )}

      {/* Sub-view Switcher */}
      <TabStrip
        ariaLabel="Progress and history views"
        activeId={subTab}
        onChange={(id) => setSubTab(id as HistorySubTab)}
        items={[
          { id: 'trends', label: 'Trends & Baselines', icon: <BarChart3 className="w-3.5 h-3.5" /> },
          { id: 'compare', label: 'Compare Runs', icon: <ArrowLeftRight className="w-3.5 h-3.5" /> },
          { id: 'log', label: 'Session Log', badge: displayTotal, icon: <History className="w-3.5 h-3.5" /> },
          ...(import.meta.env.DEV
            ? [{ id: 'calibration', label: 'Calibration (Dev)', icon: <Sliders className="w-3.5 h-3.5" /> }]
            : []),
        ]}
      />

      {/* Main Content */}
      {isLoading ? (
        <SkeletonPanel rows={5} className="p-6" />
      ) : visibleHistory.length === 0 ? (
        <EmptyState
          icon={<Crosshair className="w-6 h-6" />}
          title={hasActiveFilter ? 'No Matching Sessions' : 'No Practice Records Yet'}
          description={
            hasActiveFilter
              ? 'No recorded drills match the active category or mode filter.'
              : 'Complete a session in the 3D training arena to start building your rolling baselines and skill history.'
          }
          action={
            hasActiveFilter ? (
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
            )
          }
        />
      ) : (
        <>
          {/* VIEW 1: TRENDS & ROLLING BASELINES */}
          {subTab === 'trends' && rollingBaseline && (
            <div className="space-y-4">
              <InstrumentPanel variant="surface" className="p-5 space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-lab-rule pb-4 lab-header-ruler">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
                    <label
                      htmlFor="baseline-config-select"
                      className="text-[11px] font-mono uppercase tracking-wider text-lab-label shrink-0"
                    >
                      Comparable Config:
                    </label>
                    <select
                      id="baseline-config-select"
                      value={activeCompKey}
                      onChange={(e) => setSelectedCompKey(e.target.value)}
                      className="bg-console-well border border-lab-bevel focus:border-console-cyan rounded-md px-3 py-1.5 text-xs font-mono text-lab-peak outline-none cursor-pointer max-w-full console-focus"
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
                        className={`px-3 py-1.5 rounded-md text-[11px] font-mono uppercase cursor-pointer border transition-colors ${
                          windowRange === w
                            ? 'bg-console-surface border-console-cyan/70 text-console-cyan'
                            : 'bg-console-well border-lab-rule text-lab-label hover:text-lab-peak hover:border-lab-bevel'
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
                    <BracketChip
                      tone={
                        rollingBaseline.confidence === 'high'
                          ? 'cyan'
                          : rollingBaseline.confidence === 'low'
                            ? 'neutral'
                            : 'warn'
                      }
                      dot
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {rollingBaseline.confidenceLabel}
                    </BracketChip>

                    {rollingBaseline.trendDirection !== 'insufficient' && (
                      <BracketChip
                        tone={
                          rollingBaseline.trendDirection === 'improving'
                            ? 'ok'
                            : rollingBaseline.trendDirection === 'declining'
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {rollingBaseline.trendDirection === 'improving' ? (
                          <TrendingUp className="w-3.5 h-3.5" />
                        ) : rollingBaseline.trendDirection === 'declining' ? (
                          <TrendingDown className="w-3.5 h-3.5" />
                        ) : (
                          <Activity className="w-3.5 h-3.5" />
                        )}
                        Trend: {rollingBaseline.trendDirection}
                        {rollingBaseline.trendDeltaPct !== null
                          ? ` (${rollingBaseline.trendDeltaPct > 0 ? '+' : ''}${rollingBaseline.trendDeltaPct}%)`
                          : ''}
                      </BracketChip>
                    )}

                    {rollingBaseline.excludedInterruptedCount > 0 && (
                      <span className="text-[11px] font-mono text-lab-label">
                        ({rollingBaseline.excludedInterruptedCount} interrupted excluded)
                      </span>
                    )}
                  </div>

                  {/* Metric Selector Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {METRIC_OPTIONS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMetric(m.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono uppercase cursor-pointer border transition-colors ${
                          selectedMetric === m.id
                            ? 'bg-console-cyan/10 border-console-cyan/60 text-console-cyan'
                            : 'bg-console-well border-lab-rule text-lab-label hover:text-lab-peak'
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
                    <TelemetryReadout
                      label="Rolling Median"
                      value={formatMetricSummary(activeSummaryStats.median, selectedMetric)}
                    />
                    <TelemetryReadout
                      label="Typical Range (IQR)"
                      value={
                        activeSummaryStats.q1 !== null && activeSummaryStats.q3 !== null
                          ? `${formatMetricSummary(activeSummaryStats.q1, selectedMetric)} – ${formatMetricSummary(activeSummaryStats.q3, selectedMetric)}`
                          : '---'
                      }
                    />
                    <TelemetryReadout
                      label="Window Peak (PB)"
                      value={formatMetricSummary(activeSummaryStats.best, selectedMetric)}
                      accent
                    />
                    <TelemetryReadout
                      label="Latest Run"
                      value={formatMetricSummary(activeSummaryStats.latest, selectedMetric)}
                    />
                  </div>
                )}

                <ChartFrame
                  title="Rolling Baseline Trajectory"
                  subtitle="Matched by scenario, duration, shape, diameter & scoring engine"
                >
                  <BaselineTrendChartSvg
                    points={rollingBaseline.points}
                    metric={selectedMetric}
                    baseline={activeSummaryStats!}
                  />
                </ChartFrame>
              </InstrumentPanel>

              {/* 6-Axis Skill Profile + Discipline Volume */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <InstrumentPanel variant="surface" className="lg:col-span-5 p-5 space-y-3">
                  <SectionHeader
                    eyebrow="RADAR COMPOSITE"
                    title={`6-Axis Skill Profile (${windowRange.toUpperCase()})`}
                    description={
                      skillProfileWindow.hasEnoughDataForOverall
                        ? `Overall Aim Rating: ${skillProfileWindow.overallRating}/100 (${skillProfileWindow.overallTier})`
                        : `Not enough data yet (${skillProfileWindow.overallReadinessHint})`
                    }
                    ruler
                    className="-mx-5 -mt-5"
                  />
                  <SkillRadar6Axis profile={skillProfileWindow} />
                  {skillProfileWindow.weakestAxis ? (
                    <div className="pt-3 border-t border-lab-rule flex items-center justify-between text-xs font-mono">
                      <span className="text-lab-label">Priority growth axis:</span>
                      <span className="text-lab-peak">
                        {skillProfileWindow.weakestAxis.label} ({skillProfileWindow.weakestAxis.rating}/100 &bull;{' '}
                        {skillProfileWindow.weakestAxis.confidence})
                      </span>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-lab-rule text-xs font-mono text-lab-label">
                      Play across 4+ scenarios &amp; 3+ skill axes to unlock Overall Aim Rating.
                    </div>
                  )}
                </InstrumentPanel>

                <InstrumentPanel variant="surface" className="lg:col-span-7 p-5 space-y-4">
                  <SectionHeader
                    eyebrow="VOLUME BREAKDOWN"
                    title={`Discipline Volume & Peak Ratings (${windowRange.toUpperCase()})`}
                    description="Active non-interrupted runs grouped by aim training category"
                    ruler
                    className="-mx-5 -mt-5"
                  />
                  <DisciplineSummaryBars sessions={windowSessions} />
                </InstrumentPanel>
              </div>
            </div>
          )}

          {/* VIEW 2: SIDE-BY-SIDE COMPARE RUNS */}
          {subTab === 'compare' && (
            <InstrumentPanel variant="surface" className="p-5 space-y-5">
              {visibleHistory.length < 2 || !comparison ? (
                <EmptyState
                  title="Comparison Unavailable"
                  description="Record at least 2 sessions to unlock side-by-side Run A vs Run B comparison."
                />
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="compare-run-a"
                        className="block text-[11px] font-mono uppercase tracking-wider text-console-cyan mb-1.5"
                      >
                        Run A (Subject)
                      </label>
                      <select
                        id="compare-run-a"
                        value={resolvedRunA?.id ?? ''}
                        onChange={(e) => setCompareRunAId(e.target.value)}
                        className="w-full bg-console-well border border-lab-bevel focus:border-console-cyan rounded-md px-3 py-2 text-xs font-mono text-lab-peak outline-none console-focus"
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
                        className="block text-[11px] font-mono uppercase tracking-wider text-lab-label mb-1.5"
                      >
                        Run B (Baseline)
                      </label>
                      <select
                        id="compare-run-b"
                        value={resolvedRunB?.id ?? ''}
                        onChange={(e) => setCompareRunBId(e.target.value)}
                        className="w-full bg-console-well border border-lab-bevel focus:border-console-cyan rounded-md px-3 py-2 text-xs font-mono text-lab-peak outline-none console-focus"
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
                    <div className="rounded-md bg-console-well border border-signal-warn/40 px-4 py-3 flex items-start gap-2.5 text-xs font-mono text-signal-warn">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold uppercase">Different Config Warning:</span>{' '}
                        {comparison.configDifferences.join(' • ')}. Raw scores are not directly equivalent.
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-md bg-console-well border border-console-cyan/35 px-4 py-2.5 text-xs font-mono text-console-cyan flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      Exact comparable configuration matched (same mode, duration, shape, diameter &amp; preset).
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono border-collapse">
                      <thead>
                        <tr className="border-b border-lab-rule text-lab-label uppercase text-[11px]">
                          <th className="py-2.5 pr-3">Metric</th>
                          <th className="py-2.5 px-3 text-right text-console-cyan">Run A</th>
                          <th className="py-2.5 px-3 text-right">Run B</th>
                          <th className="py-2.5 pl-3 text-right">Delta (A vs B)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {comparison.rows.map((r) => {
                          const fmtVal = (v: number | null) =>
                            v === null ? '---' : `${v.toLocaleString()}${r.unit ? ` ${r.unit}` : ''}`;
                          return (
                            <tr key={r.id} className="border-b border-lab-rule/60 text-lab-ink">
                              <td className="py-2.5 pr-3 font-semibold text-lab-peak">{r.label}</td>
                              <td className="py-2.5 px-3 text-right font-bold tabular-nums">{fmtVal(r.valA)}</td>
                              <td className="py-2.5 px-3 text-right text-lab-label tabular-nums">{fmtVal(r.valB)}</td>
                              <td className="py-2.5 pl-3 text-right tabular-nums">
                                {r.delta === null ? (
                                  <span className="text-lab-muted">---</span>
                                ) : (
                                  <span
                                    className={
                                      r.status === 'improved'
                                        ? 'text-signal-ok font-semibold'
                                        : r.status === 'regressed'
                                          ? 'text-signal-danger font-semibold'
                                          : 'text-lab-label'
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
            </InstrumentPanel>
          )}

          {/* VIEW 3: ENHANCED SESSION LOG */}
          {subTab === 'log' && (
            <InstrumentPanel variant="surface" className="p-5 space-y-4">
              <SectionHeader
                eyebrow="ARCHIVE LEDGER"
                title="Recorded Practice Sessions"
                description={`Showing ${visibleHistory.length} of ${displayTotal} completed session${displayTotal === 1 ? '' : 's'}`}
                ruler
                className="-mx-5 -mt-5"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-console-well text-lab-label uppercase tracking-wider border-b border-lab-rule text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Date &amp; Time</th>
                      <th className="py-3 px-4">Mode &amp; Config</th>
                      <th className="py-3 px-4 text-right">Score / Rating</th>
                      <th className="py-3 px-4 text-right">Accuracy</th>
                      <th className="py-3 px-4 text-center">Hits / Miss</th>
                      <th className="py-3 px-4 text-right">Key Metric</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-lab-rule/60 text-lab-ink">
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
                        <tr key={item.id} className="hover:bg-console-surface/70 transition-colors">
                          <td className="py-3.5 px-4 text-lab-label whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-3.5 h-3.5 text-lab-muted" />
                              <span>{dateStr}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-display font-semibold uppercase text-lab-peak">
                                {modeDef.name}
                              </span>
                              {item.difficulty && item.difficulty !== 'standard' && (
                                <BracketChip tone="cyan">{item.difficulty}</BracketChip>
                              )}
                              {item.interrupted && <BracketChip tone="warn">Interrupted</BracketChip>}
                            </div>
                            <div className="text-[11px] text-lab-label mt-0.5">
                              {catDef.shortLabel} &bull; {item.config.duration}s &bull; {item.config.targetShape} ({item.config.targetSize})
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums">
                            <div className="font-bold text-lab-peak text-sm">
                              {item.score.toLocaleString()}{' '}
                              <span className="text-[11px] font-normal text-lab-label">v{rowSv}</span>
                            </div>
                            <div className="text-[11px] text-console-cyan">
                              {ratingInfo.rating}/100 ({ratingInfo.tier})
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold tabular-nums">
                            {item.accuracy}%
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap tabular-nums">
                            <span className="text-signal-ok">{item.hits}</span> /{' '}
                            <span className="text-signal-danger">{item.misses}</span>
                          </td>
                          <td className="py-3.5 px-4 text-right text-lab-ink font-bold whitespace-nowrap tabular-nums">
                            {keyMetric}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {onInspectSession && (
                                <button
                                  type="button"
                                  onClick={() => onInspectSession(item)}
                                  title="Open full Results debrief"
                                  className="px-2.5 py-1 rounded-md bg-console-well border border-lab-bevel hover:border-console-cyan text-[11px] text-lab-ink hover:text-console-cyan inline-flex items-center gap-1 cursor-pointer transition-colors"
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
                                className="px-2 py-1 rounded-md bg-console-well border border-lab-bevel hover:border-console-cyan text-[11px] text-lab-label hover:text-console-cyan cursor-pointer transition-colors"
                              >
                                Compare
                              </button>
                              {item.syncStatus === 'synced' ? (
                                <span
                                  title="Stored in Supabase Cloud"
                                  className="inline-flex items-center text-console-cyan"
                                >
                                  <Cloud className="w-3.5 h-3.5" />
                                </span>
                              ) : (
                                <span
                                  title="Guest browser storage"
                                  className="inline-flex items-center text-lab-label"
                                >
                                  <HardDrive className="w-3.5 h-3.5" />
                                </span>
                              )}
                              {isCloudUser && item.syncStatus === 'synced' && onDeleteSession && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteSession(item.id)}
                                  title="Delete session record"
                                  className="p-1 rounded text-lab-label hover:text-signal-danger hover:bg-signal-danger/10 transition-colors cursor-pointer"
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
                <div className="pt-4 border-t border-lab-rule flex justify-center">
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
            </InstrumentPanel>
          )}

          {/* VIEW 4: DEV-ONLY CALIBRATION SANDBOX */}
          {import.meta.env.DEV && subTab === 'calibration' && (
            <CalibrationPanel sessions={visibleHistory} />
          )}
        </>
      )}
    </PageFrame>
  );
};
