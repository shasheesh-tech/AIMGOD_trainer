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
  Trophy,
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
import { computeSkillProfile, getComparabilityKey } from '../../engine/rating/skillProfile';
import { getWeaponDefinition } from '../../engine/weapons';
import { getArenaThemeDefinition } from '../../engine/arenas';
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

const CATEGORY_TEXT_CLASS: Record<TrainingCategory, string> = {
  flick: 'title-flick',
  tracking: 'title-tracking',
  switching: 'title-switching',
  reaction: 'title-reaction',
  survival: 'title-survival',
};

const CATEGORY_ACCENT_BAR: Record<TrainingCategory, string> = {
  flick: 'bg-cyan-400',
  tracking: 'bg-emerald-400',
  switching: 'bg-blue-400',
  reaction: 'bg-amber-400',
  survival: 'bg-rose-400',
};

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
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);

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

  // Aggregate highlights computed cleanly across visibleHistory (with Cloud summary fallback)
  const overviewStats = useMemo(() => {
    const valid = visibleHistory.filter((s) => !s.interrupted);
    const totalRuns = isCloudUser && summary && summary.total_sessions > 0
      ? summary.total_sessions
      : visibleHistory.length;

    const avgAcc = isCloudUser && summary?.overall_avg_accuracy !== null && summary?.overall_avg_accuracy !== undefined
      ? summary.overall_avg_accuracy
      : valid.length > 0
        ? Number((valid.reduce((acc, s) => acc + s.accuracy, 0) / valid.length).toFixed(1))
        : null;

    const ttkVals = valid
      .map((s) => s.computedMetrics?.medianTtkMs ?? (s.avgReactionTimeMs > 0 ? s.avgReactionTimeMs : null))
      .filter((v): v is number => v !== null);
    const avgTtk = isCloudUser && summary?.overall_avg_reaction_ms !== null && summary?.overall_avg_reaction_ms !== undefined
      ? summary.overall_avg_reaction_ms
      : ttkVals.length > 0
        ? Math.round(ttkVals.reduce((a, b) => a + b, 0) / ttkVals.length)
        : null;

    const avgHps =
      valid.length > 0
        ? Number(
            (
              valid.reduce(
                (acc, s) =>
                  acc +
                  (s.computedMetrics?.hitsPerSec ??
                    s.hits / Math.max(1, s.config?.duration ?? 30)),
                0
              ) / valid.length
            ).toFixed(2)
          )
        : null;

    let bestRating = 0;
    let bestTier = 'Unranked';
    let bestModeName = '';
    const bestByCompKey = new Map<string, number>();

    for (const s of valid) {
      const ck = getComparabilityKey(s);
      const prev = bestByCompKey.get(ck) ?? -1;
      if (s.score > prev) bestByCompKey.set(ck, s.score);
      const rInfo = computeRatingFromSession(s);
      if (rInfo.rating > bestRating) {
        bestRating = rInfo.rating;
        bestTier = rInfo.tier;
        bestModeName = getModeDefinition(s.config?.mode ?? 'static_practice').name;
      }
    }

    return {
      totalRuns,
      avgAcc,
      avgTtk,
      avgHps,
      bestRating,
      bestTier,
      bestModeName,
      uniqueConfigs: bestByCompKey.size,
      bestByCompKey,
    };
  }, [visibleHistory, isCloudUser, summary]);

  // Precompute per-session Personal Best status & delta vs previous comparable run
  const sessionEnrichment = useMemo(() => {
    const map = new Map<
      string,
      { isPb: boolean; deltaScore: number | null; deltaAcc: number | null }
    >();
    const byCompKey = new Map<string, SessionResult[]>();
    for (const s of visibleHistory) {
      if (s.interrupted) continue;
      const ck = getComparabilityKey(s);
      const list = byCompKey.get(ck) ?? [];
      list.push(s);
      byCompKey.set(ck, list);
    }

    for (const [, list] of byCompKey) {
      list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      const maxScore = Math.max(...list.map((r) => r.score));
      let pbAssigned = false;
      for (let i = 0; i < list.length; i++) {
        const cur = list[i];
        const prev = list[i + 1] ?? null;
        const isPb = !pbAssigned && cur.score === maxScore && cur.score > 0;
        if (isPb) pbAssigned = true;
        map.set(cur.id, {
          isPb,
          deltaScore: prev ? cur.score - prev.score : null,
          deltaAcc: prev ? Number((cur.accuracy - prev.accuracy).toFixed(1)) : null,
        });
      }
    }
    return map;
  }, [visibleHistory]);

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
    () =>
      computeSkillProfile(
        windowSessions,
        Date.now(),
        windowRange === '7d' ? 7 : windowRange === '30d' ? 30 : 3650
      ),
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
      {/* 1. HEADER HERO + PERFORMANCE SNAPSHOT STRIP */}
      <InstrumentPanel variant="hero" className="p-5 sm:p-6">
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            overviewStats.totalRuns > 0 ? 'lab-header-ruler pb-4 border-b border-lab-rule' : ''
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
            <p className="text-[13px] font-sans text-lab-label">
              Track historical trends, compare comparable runs, and inspect expandable session telemetry.
            </p>
          </div>

          <Button
            variant="primary"
            size="md"
            icon={<Play className="w-4 h-4 fill-current" />}
            onClick={onStartNewSession}
            className="apple-hover shrink-0"
          >
            New Training Run
          </Button>
        </div>

        {/* Performance Summary Strip (Cloud & Guest Sessions) */}
        {overviewStats.totalRuns > 0 && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
            <TelemetryReadout
              label={
                isCloudUser && summary
                  ? `Recorded Sessions (${summary.window_days}d)`
                  : 'Recorded Sessions'
              }
              value={overviewStats.totalRuns}
              sub={`${overviewStats.uniqueConfigs} comparable config${overviewStats.uniqueConfigs === 1 ? '' : 's'}`}
            />
            <TelemetryReadout
              label="Peak Mode Rating"
              value={overviewStats.bestRating > 0 ? overviewStats.bestRating : '---'}
              unit={overviewStats.bestRating > 0 ? '/ 100' : undefined}
              sub={
                overviewStats.bestModeName
                  ? `${overviewStats.bestTier} · ${overviewStats.bestModeName}`
                  : 'Play a scored drill'
              }
              accent
            />
            <TelemetryReadout
              label="Mean Accuracy & Pace"
              value={overviewStats.avgAcc !== null ? `${overviewStats.avgAcc}%` : '---'}
              sub={overviewStats.avgHps !== null ? `${overviewStats.avgHps.toFixed(2)} hits/s avg` : undefined}
            />
            <TelemetryReadout
              label={METRIC_DEFINITIONS.meanTimeToKillLegacy.label}
              tooltipTitle={METRIC_DEFINITIONS.meanTimeToKillLegacy.label}
              tooltipContent={METRIC_DEFINITIONS.meanTimeToKillLegacy.definition}
              value={overviewStats.avgTtk !== null ? overviewStats.avgTtk : '---'}
              unit={overviewStats.avgTtk !== null ? 'ms' : undefined}
              sub="Across valid recorded runs"
            />
          </div>
        )}
      </InstrumentPanel>

      {/* 2. DISCIPLINE & DRILL FILTER BAR */}
      {(onChangeCategoryFilter || onChangeModeFilter) && (
        <InstrumentPanel
          variant="surface"
          className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-lab-label mr-1">
              <Filter className="w-3.5 h-3.5 text-console-cyan" />
              Discipline:
            </span>
            <button
              type="button"
              onClick={() => onChangeCategoryFilter?.('all')}
              className={`apple-hover px-2.5 py-1 rounded-sm text-[11px] font-mono uppercase cursor-pointer border ${
                categoryFilter === 'all'
                  ? 'apple-tab-shiny text-console-cyan font-semibold'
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
                  className={`apple-hover cat-card-${cat.id} px-2.5 py-1 rounded-sm text-[11px] font-mono uppercase cursor-pointer border ${
                    active
                      ? 'apple-tab-shiny font-semibold'
                      : 'bg-console-well border-lab-rule text-lab-label hover:text-lab-peak hover:border-lab-bevel'
                  }`}
                >
                  <span className={active ? CATEGORY_TEXT_CLASS[cat.id] : ''}>
                    {cat.shortLabel}
                  </span>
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
              className="bg-console-well border border-lab-bevel focus:border-console-cyan rounded-sm px-2.5 py-1.5 text-xs font-mono text-lab-peak outline-none cursor-pointer console-focus"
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

      {/* 3. SUB-VIEW SWITCHER */}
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

      {/* 4. MAIN CONTENT */}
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
                      className="bg-console-well border border-lab-bevel focus:border-console-cyan rounded-sm px-3 py-1.5 text-xs font-mono text-lab-peak outline-none cursor-pointer max-w-full console-focus"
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
                        className={`apple-hover px-3 py-1.5 rounded-sm text-[11px] font-mono uppercase cursor-pointer border ${
                          windowRange === w
                            ? 'apple-tab-shiny text-console-cyan font-semibold'
                            : 'bg-console-well border-lab-rule text-lab-label hover:text-lab-peak hover:border-lab-bevel'
                        }`}
                      >
                        {w.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Confidence + Trend Indicators */}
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
                        dot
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
                        className={`apple-hover px-2.5 py-1 rounded-sm text-[11px] font-mono uppercase cursor-pointer border ${
                          selectedMetric === m.id
                            ? 'apple-tab-shiny text-console-cyan font-semibold'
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
                        className="w-full bg-console-well border border-lab-bevel focus:border-console-cyan rounded-sm px-3 py-2 text-xs font-mono text-lab-peak outline-none console-focus"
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
                        className="w-full bg-console-well border border-lab-bevel focus:border-console-cyan rounded-sm px-3 py-2 text-xs font-mono text-lab-peak outline-none console-focus"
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

          {/* VIEW 3: STRUCTURED EXPANDABLE SESSION LOG */}
          {subTab === 'log' && (
            <InstrumentPanel variant="surface" className="p-5 space-y-4">
              <SectionHeader
                eyebrow="ARCHIVE LEDGER"
                title="Recorded Practice Sessions"
                description={`Showing ${visibleHistory.length} of ${displayTotal} completed session${displayTotal === 1 ? '' : 's'} — click any entry to expand deep telemetry`}
                ruler
                className="-mx-5 -mt-5"
              />

              <div className="space-y-3">
                {visibleHistory.map((item) => {
                  const dateStr = new Date(item.createdAt).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  const modeDef = getModeDefinition(item.config?.mode ?? 'static_practice');
                  const catDef = getCategoryDefinition(item.category ?? modeDef.category);
                  const weaponDef = getWeaponDefinition(item.config?.weapon);
                  const arenaMeta = getArenaThemeDefinition(item.config?.arenaTheme);
                  const cm = item.computedMetrics;
                  const metrics = item.modeMetrics ?? {};
                  const ratingInfo = computeRatingFromSession(item);
                  const rowSv = item.scoringVersion ?? 1;
                  const enrich = sessionEnrichment.get(item.id);
                  const isExpanded = expandedSessionId === item.id;

                  const hitsPerSec = (
                    cm?.hitsPerSec ?? item.hits / Math.max(1, item.config.duration)
                  ).toFixed(2);

                  let keyMetric = item.avgReactionTimeMs > 0 ? `${item.avgReactionTimeMs}ms` : '---';
                  if (cm?.medianTtkMs) {
                    keyMetric = `${cm.medianTtkMs}ms TTK`;
                  } else if (modeDef.isTracking && metrics.trackingTimeSec !== undefined) {
                    keyMetric = `${metrics.trackingTimeSec}s aligned`;
                  } else if (catDef.id === 'survival' && metrics.targetsEscaped !== undefined) {
                    keyMetric = `${metrics.targetsEscaped} escaped`;
                  } else if (catDef.id === 'switching' && metrics.wrongSelections !== undefined) {
                    keyMetric = `${metrics.wrongSelections} wrong`;
                  } else if (catDef.id === 'reaction' && metrics.fastestReactionMs) {
                    keyMetric = `${metrics.fastestReactionMs}ms best`;
                  }

                  return (
                    <div
                      key={item.id}
                      className={`group rounded-md border overflow-hidden transition-all duration-200 ${
                        isExpanded
                          ? 'bg-lab-chassis/90 border-console-cyan/60 shadow-[0_8px_28px_rgba(0,0,0,0.5)]'
                          : `cat-card-${catDef.id} bg-console-well/95 border-lab-rule hover:border-lab-bevel`
                      }`}
                    >
                      {/* Compact Scannable Card Summary Row */}
                      <div className="relative p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                        <span
                          aria-hidden="true"
                          className={`absolute left-0 top-0 bottom-0 w-1 ${CATEGORY_ACCENT_BAR[catDef.id]}`}
                        />

                        {/* Left: Mode Identity, Config & Badges */}
                        <div className="pl-2.5 min-w-0 space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`font-display font-bold text-base uppercase tracking-wide ${CATEGORY_TEXT_CLASS[catDef.id]}`}
                            >
                              {modeDef.name}
                            </span>

                            {enrich?.isPb && (
                              <BracketChip tone="ok" dot>
                                <Trophy className="w-3 h-3" /> PB
                              </BracketChip>
                            )}

                            {item.difficulty && item.difficulty !== 'standard' && (
                              <BracketChip tone="cyan">{item.difficulty}</BracketChip>
                            )}

                            {item.interrupted && <BracketChip tone="warn">Interrupted</BracketChip>}

                            {item.syncStatus === 'synced' ? (
                              <span
                                title="Synced in Supabase Cloud"
                                className="inline-flex items-center gap-1 text-[11px] font-mono text-console-cyan"
                              >
                                <Cloud className="w-3.5 h-3.5" />
                              </span>
                            ) : (
                              <span
                                title="Local guest browser storage"
                                className="inline-flex items-center gap-1 text-[11px] font-mono text-lab-label"
                              >
                                <HardDrive className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-lab-label">
                            <span className="inline-flex items-center gap-1.5 text-lab-ink">
                              <Calendar className="w-3.5 h-3.5 text-lab-muted" />
                              {dateStr}
                            </span>
                            <span>
                              {catDef.shortLabel} &bull; {item.config.duration}s &bull;{' '}
                              {item.config.targetShape} ({item.config.targetSize})
                            </span>
                          </div>
                        </div>

                        {/* Middle: Highlighted Performance Numbers & Trend Delta */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5 pl-2.5 xl:pl-0 font-mono tabular-nums shrink-0">
                          <div>
                            <div className="text-[11px] uppercase text-lab-label">Score</div>
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-base font-display font-bold text-lab-peak">
                                {item.score.toLocaleString()}
                              </span>
                              <span className="text-[11px] text-lab-label">v{rowSv}</span>
                            </div>
                            {enrich?.deltaScore !== null && enrich?.deltaScore !== undefined && (
                              <div
                                className={`text-[11px] font-semibold inline-flex items-center gap-0.5 ${
                                  enrich.deltaScore > 0
                                    ? 'text-signal-ok'
                                    : enrich.deltaScore < 0
                                      ? 'text-signal-danger'
                                      : 'text-lab-label'
                                }`}
                              >
                                {enrich.deltaScore > 0 ? '+' : ''}
                                {enrich.deltaScore.toLocaleString()}
                              </div>
                            )}
                          </div>

                          <div>
                            <div className="text-[11px] uppercase text-lab-label">Rating</div>
                            <div className="text-sm font-bold text-console-cyan">
                              {ratingInfo.rating}
                              <span className="text-lab-label font-normal">/100</span>
                            </div>
                            <div className="text-[11px] text-lab-ink">{ratingInfo.tier}</div>
                          </div>

                          <div>
                            <div className="text-[11px] uppercase text-lab-label">Accuracy</div>
                            <div className="text-sm font-bold text-lab-peak">{item.accuracy}%</div>
                            <div className="mt-1 h-1.5 w-16 rounded-full bg-lab-void border border-lab-rule overflow-hidden">
                              <div
                                style={{ width: `${Math.min(100, Math.max(0, item.accuracy))}%` }}
                                className={`h-full ${
                                  item.accuracy >= 90
                                    ? 'bg-signal-ok'
                                    : item.accuracy >= 75
                                      ? 'bg-console-cyan'
                                      : 'bg-signal-warn'
                                }`}
                              />
                            </div>
                          </div>

                          <div>
                            <div className="text-[11px] uppercase text-lab-label">Pace / Speed</div>
                            <div className="text-sm font-bold text-lab-peak">{hitsPerSec}/s</div>
                            <div className="text-[11px] text-lab-label">{keyMetric}</div>
                          </div>
                        </div>

                        {/* Right: Clean Actions + Expand Toggle */}
                        <div className="pl-2.5 xl:pl-0 flex items-center justify-end gap-1.5 shrink-0 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSessionId((prev) => (prev === item.id ? null : item.id))
                            }
                            aria-expanded={isExpanded}
                            className="apple-hover px-2.5 py-1.5 rounded-sm bg-lab-void border border-lab-rule hover:border-lab-bevel text-[11px] font-mono uppercase text-lab-ink hover:text-lab-peak inline-flex items-center gap-1 cursor-pointer console-focus"
                          >
                            <span>Details</span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                isExpanded ? 'rotate-180 text-console-cyan' : ''
                              }`}
                            />
                          </button>

                          {onInspectSession && (
                            <button
                              type="button"
                              onClick={() => onInspectSession(item)}
                              title="Open full Results debrief"
                              className="apple-hover px-2.5 py-1.5 rounded-sm bg-lab-void border border-console-cyan/45 hover:border-console-cyan text-[11px] font-mono uppercase text-console-cyan inline-flex items-center gap-1 cursor-pointer console-focus"
                            >
                              <Eye className="w-3.5 h-3.5" />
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
                            className="apple-hover px-2.5 py-1.5 rounded-sm bg-lab-void border border-lab-rule hover:border-lab-bevel text-[11px] font-mono uppercase text-lab-label hover:text-lab-peak cursor-pointer console-focus"
                          >
                            Compare
                          </button>

                          {isCloudUser && item.syncStatus === 'synced' && onDeleteSession && (
                            <button
                              type="button"
                              onClick={() => onDeleteSession(item.id)}
                              title="Delete session record"
                              className="p-1.5 rounded-sm text-lab-label hover:text-signal-danger hover:bg-signal-danger/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expandable Session Details Drawer */}
                      {isExpanded && (
                        <div className="px-5 py-4 border-t border-lab-rule bg-lab-void/90 space-y-3 animate-fade-in">
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs font-mono tabular-nums">
                            <div className="p-2.5 rounded-sm console-well">
                              <span className="block text-[11px] text-lab-label uppercase">Hits / Miss</span>
                              <span className="mt-0.5 block font-bold">
                                <span className="text-signal-ok">{item.hits}</span>
                                <span className="text-lab-label"> / </span>
                                <span className="text-signal-danger">{item.misses}</span>
                              </span>
                            </div>

                            <div className="p-2.5 rounded-sm console-well">
                              <span className="block text-[11px] text-lab-label uppercase">Weapon</span>
                              <span className="mt-0.5 block font-semibold text-lab-peak truncate">
                                {weaponDef.shortName}
                              </span>
                            </div>

                            <div className="p-2.5 rounded-sm console-well">
                              <span className="block text-[11px] text-lab-label uppercase">Range</span>
                              <span className="mt-0.5 block font-semibold text-lab-peak truncate">
                                {arenaMeta.label}
                              </span>
                            </div>

                            <div className="p-2.5 rounded-sm console-well">
                              <span className="block text-[11px] text-lab-label uppercase">Move React / Acq</span>
                              <span className="mt-0.5 block font-semibold text-lab-peak">
                                {cm?.reactionTimeMs !== null && cm?.reactionTimeMs !== undefined
                                  ? `${cm.reactionTimeMs}ms`
                                  : '---'}{' '}
                                {cm?.acquisitionTimeMs ? `/ ${cm.acquisitionTimeMs}ms` : ''}
                              </span>
                            </div>

                            <div className="p-2.5 rounded-sm console-well">
                              <span className="block text-[11px] text-lab-label uppercase">Overflick / Path</span>
                              <span className="mt-0.5 block font-semibold text-lab-peak">
                                {cm?.overflickRatePct !== null && cm?.overflickRatePct !== undefined
                                  ? `${cm.overflickRatePct.toFixed(0)}%`
                                  : '---'}{' '}
                                {cm?.pathEfficiency !== null && cm?.pathEfficiency !== undefined
                                  ? `/ ${cm.pathEfficiency.toFixed(0)}%`
                                  : ''}
                              </span>
                            </div>

                            <div className="p-2.5 rounded-sm console-well">
                              <span className="block text-[11px] text-lab-label uppercase">Split CV / Streak</span>
                              <span className="mt-0.5 block font-semibold text-console-cyan">
                                {cm?.interHitCv !== null && cm?.interHitCv !== undefined
                                  ? cm.interHitCv.toFixed(2)
                                  : '---'}{' '}
                                {cm?.bestStreak ? `(${cm.bestStreak}x)` : ''}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-lab-label pt-1">
                            <span>
                              {cm
                                ? `Telemetry ${cm.metricsVersion} · Effective rate ${ratingInfo.breakdown.adjustedValue.toFixed(2)}${ratingInfo.breakdown.method === 'tracking_alignment' ? '%' : '/s'} (${ratingInfo.breakdown.difficultyMultiplier.toFixed(2)}x diff)`
                                : 'Legacy run — core counters preserved cleanly.'}
                            </span>
                            {onInspectSession && (
                              <button
                                type="button"
                                onClick={() => onInspectSession(item)}
                                className="text-console-cyan hover:underline cursor-pointer"
                              >
                                Open full Results &amp; AIMY Coach debrief &rarr;
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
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
