import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Bot,
  Cloud,
  Crosshair,
  HardDrive,
  HelpCircle,
  LayoutDashboard,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { SessionResult } from '../../types';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { getCategoryDefinition, getModeDefinition } from '../../engine/modes';
import { METRIC_DEFINITIONS } from '../../engine/metrics/definitions';
import { computeRatingFromSession, RATING_CONFIG_STATUS } from '../../engine/rating/thresholds';
import {
  computePersonalPercentile,
  computeSkillProfile,
  getComparabilityKey,
} from '../../engine/rating/skillProfile';
import { generateSessionInsights } from '../../engine/coach/insightEngine';
import { computeRollingBaseline } from '../../engine/baselines/computeBaselines';
import {
  buildPrescribedTrainingBlock,
  PrescribedDrillSlot,
} from '../../engine/coach/prescriptions';
import type { PlaylistStep, TrainingPlaylist } from '../../engine/playlists';
import { MODE_SKILL_MATRIX } from '../../config/analyticsConfig';
import { CoachBriefingPanel } from './CoachBriefingPanel';
import {
  ArenaHeatmapScatter,
  OverflickUnderflickBar,
  PaceBarChart5s,
  SkillRadar6Axis,
  SparklineSvg,
  TrackingErrorTraceSvg,
  TtkHistogramSvg,
} from './ResultsCharts';

type ResultsTabId = 'overview' | 'analysis' | 'progress' | 'coach';

interface ResultsScreenProps {
  result: SessionResult | null;
  history?: SessionResult[];
  bestScoreForMode?: number;
  isSyncing?: boolean;
  syncError?: string | null;
  playlistProgress?: {
    playlistName: string;
    nextModeName?: string;
    currentStep: number;
    totalSteps: number;
  } | null;
  onNextPlaylistStep?: () => void;
  onLaunchDrill?: (slot: PrescribedDrillSlot) => void;
  onStartPrescribedBlock?: (playlist: TrainingPlaylist, queue: PlaylistStep[]) => void;
  onRetrySync?: () => void;
  onRetry: () => void;
  onReturnDashboard: () => void;
  onViewHistory: () => void;
}

const MetricTooltip: React.FC<{ metricId: string }> = ({ metricId }) => {
  const def = METRIC_DEFINITIONS[metricId];
  if (!def) return null;
  return (
    <span className="relative group inline-flex items-center ml-1 align-middle">
      <button
        type="button"
        aria-label={def.definition}
        className="text-[#6B6B6B] hover:text-[#22D3EE] focus:text-[#22D3EE] focus:outline-none transition-colors"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 p-2.5 rounded bg-[#0B0B0B] border border-[#333333] text-[11px] font-mono leading-relaxed text-[#D9D9D9] shadow-xl z-30 text-left normal-case tracking-normal"
      >
        <span className="block font-semibold text-white mb-0.5">{def.label}</span>
        {def.definition}
      </span>
    </span>
  );
};

function formatDelta(
  current: number | null | undefined,
  baseline: number | null | undefined,
  higherIsBetter: boolean,
  unit: string,
  decimals = 1
): { text: string; positive: boolean } | null {
  if (
    current === null ||
    current === undefined ||
    baseline === null ||
    baseline === undefined ||
    !Number.isFinite(current) ||
    !Number.isFinite(baseline)
  ) {
    return null;
  }
  const diff = current - baseline;
  if (Math.abs(diff) < 0.05) return { text: `0${unit}`, positive: true };
  const sign = diff > 0 ? '+' : '';
  const good = higherIsBetter ? diff > 0 : diff < 0;
  return {
    text: `${sign}${diff.toFixed(decimals).replace(/\.0+$/, '')}${unit}`,
    positive: good,
  };
}

function getMedianNumber(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  result,
  history = [],
  bestScoreForMode = 0,
  isSyncing = false,
  syncError = null,
  playlistProgress = null,
  onNextPlaylistStep,
  onLaunchDrill,
  onStartPrescribedBlock,
  onRetrySync,
  onRetry,
  onReturnDashboard,
  onViewHistory,
}) => {
  const [activeTab, setActiveTab] = useState<ResultsTabId>('overview');
  const [includeOtherConfigs, setIncludeOtherConfigs] = useState(false);

  useEffect(() => {
    setActiveTab('overview');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [result?.id]);

  const normalizedHistory = useMemo(() => {
    if (!result) return history;
    const exists = history.some(
      (h) =>
        h.id === result.id ||
        (result.clientSubmissionId && h.clientSubmissionId === result.clientSubmissionId)
    );
    return exists ? history : [result, ...history];
  }, [history, result]);

  const skillProfile = useMemo(
    () => computeSkillProfile(normalizedHistory),
    [normalizedHistory]
  );

  if (!result) {
    return (
      <div className="max-w-md mx-auto text-center py-20 space-y-5 animate-fade-in">
        <div className="w-16 h-16 rounded-lg bg-[#0B0B0B] border border-[#333333] flex items-center justify-center mx-auto text-[#22D3EE]">
          <Trophy className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-display font-extrabold uppercase text-white">
            No Recent Performance Debrief
          </h2>
          <p className="text-xs text-[#9FA4AE]">
            Launch a training run in the arena to generate live telemetry and diagnostics.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={onReturnDashboard}
          icon={<Play className="w-4 h-4 fill-current" />}
        >
          Configure Session
        </Button>
      </div>
    );
  }

  const modeDef = getModeDefinition(result.config.mode);
  const categoryDef = getCategoryDefinition(modeDef.category);
  const cm = result.computedMetrics;
  const legacyMetrics = result.modeMetrics ?? {};
  const hasRichTelemetry = Boolean(cm);

  // Mode Rating (always recomputed cleanly from stored rate + accuracy + difficulty adjustments)
  const ratingInfo = computeRatingFromSession(result);
  const breakdown = ratingInfo.breakdown;
  const scoringVersion = result.scoringVersion ?? 1;

  const compKey = getComparabilityKey(result);
  const priorComparable = normalizedHistory
    .filter(
      (r) =>
        r.id !== result.id &&
        (!result.clientSubmissionId || r.clientSubmissionId !== result.clientSubmissionId) &&
        !r.interrupted &&
        getComparabilityKey(r) === compKey
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const previousComparable = priorComparable[0] ?? null;
  const sevenDayCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const sevenDayComparableScores = priorComparable
    .filter((r) => Date.parse(r.createdAt) >= sevenDayCutoff)
    .map((r) => r.score);
  const median7dScore = getMedianNumber(sevenDayComparableScores);

  const comparableBestScore = Math.max(
    bestScoreForMode > 0 && priorComparable.length === 0 ? bestScoreForMode : 0,
    ...priorComparable.map((r) => r.score)
  );
  const isPersonalBest =
    !result.interrupted &&
    result.score > 0 &&
    (priorComparable.length > 0 ? result.score >= comparableBestScore : result.score >= bestScoreForMode);

  const personalPercentile = computePersonalPercentile(result, normalizedHistory);

  const scoreDeltaPrev = previousComparable
    ? formatDelta(result.score, previousComparable.score, true, ' pts', 0)
    : null;
  const scoreDelta7d =
    median7dScore !== null ? formatDelta(result.score, median7dScore, true, ' vs 7d', 0) : null;

  // Sparkline series over chronological comparable runs (up to 10)
  const comparableChronological = [...priorComparable.slice(0, 9).reverse(), result];
  const scoreTrendSeries = comparableChronological.map((r) => r.score);
  const accTrendSeries = comparableChronological.map((r) => r.accuracy);
  const hpsTrendSeries = comparableChronological.map(
    (r) => r.computedMetrics?.hitsPerSec ?? Number((r.hits / Math.max(1, r.config.duration)).toFixed(2))
  );
  const ttkTrendSeries = comparableChronological
    .map((r) => r.computedMetrics?.medianTtkMs ?? (r.avgReactionTimeMs > 0 ? r.avgReactionTimeMs : null))
    .filter((v): v is number => v !== null);

  const sameModeAllConfigs = normalizedHistory
    .filter((r) => r.config.mode === result.config.mode)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const progressRows = includeOtherConfigs
    ? sameModeAllConfigs.slice(0, 10)
    : [result, ...priorComparable].slice(0, 10);

  const accuracyVal = cm?.accuracyPct ?? result.accuracy;
  const hitsPerSecVal = cm?.hitsPerSec ?? Number((result.hits / Math.max(1, result.config.duration)).toFixed(2));
  const medianTtkVal = cm?.medianTtkMs ?? (result.avgReactionTimeMs > 0 ? result.avgReactionTimeMs : null);
  const reactionVal = cm?.reactionTimeMs ?? null;
  const acquisitionVal = cm?.acquisitionTimeMs ?? null;
  const interHitCvVal = cm?.interHitCv ?? null;

  const shotPoints = result.telemetrySnapshot?.shotPoints ?? [];
  const ttkSamples = shotPoints
    .map((s) => s.ttkMs)
    .filter((v): v is number => typeof v === 'number' && v > 0);

  const coachSummary = generateSessionInsights(result, normalizedHistory, breakdown);
  const coachNotes = coachSummary.insights;
  const baseline30d = computeRollingBaseline(normalizedHistory, compKey, { window: '30d' });
  const prescription = buildPrescribedTrainingBlock(result, coachSummary, skillProfile);
  const modeWeights = MODE_SKILL_MATRIX[result.config.mode];

  return (
    <div className="max-w-5xl mx-auto space-y-5 animate-fade-in py-4 px-2 sm:px-0">
      {/* 1. VERDICT HEADER */}
      <section className="rounded-lg bg-[#0B0B0B]/90 border border-[#2A2D36] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2129] pb-3.5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded bg-[#1A1A1A] border border-[#333333] text-[10px] font-mono uppercase tracking-widest text-[#D9D9D9]">
                {categoryDef.label}
              </span>
              {isPersonalBest && (
                <Badge variant="emerald" size="sm">
                  PERSONAL BEST (v{scoringVersion})
                </Badge>
              )}
              <span
                title={
                  scoringVersion === 1
                    ? 'Legacy v1 scoring used target spawn-age for speed bonus (kept separate from v2).'
                    : 'v2 scoring uses active decision interval since previous kill / spawn.'
                }
                className="px-2 py-0.5 rounded bg-[#14161B] border border-[#262932] text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE]"
              >
                Scoring v{scoringVersion}
              </span>
              {result.interrupted && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1A1A1A] border border-amber-500/50 text-[10px] font-mono uppercase tracking-wider text-amber-400">
                  <AlertTriangle className="w-3 h-3" />
                  Interrupted Run
                </span>
              )}
              {personalPercentile && (
                <span className="px-2 py-0.5 rounded bg-[#22D3EE]/10 border border-[#22D3EE]/40 text-[10px] font-mono uppercase tracking-wider text-[#22D3EE]">
                  {personalPercentile.percentile}th pct ({personalPercentile.comparableCount} comparable runs)
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-wide uppercase text-white">
              {modeDef.name} <span className="text-[#6B6B6B]">Debrief</span>
            </h1>
            <p className="text-[11px] font-mono text-[#6B6B6B]">
              {result.config.duration}s • {(result.difficulty ?? result.config.difficulty ?? 'standard').toUpperCase()} • {result.config.targetShape.toUpperCase()} ({result.config.targetSize === 'custom' ? `${result.config.customSizeMm}mm` : result.config.targetSize.toUpperCase()}) • {result.config.weapon.replace('_', ' ').toUpperCase()}
              {result.isBenchmark ? ' • BENCHMARK' : ''}
            </p>
          </div>

          {/* Sync Status Pill */}
          <div className="flex items-center gap-2">
            {isSyncing ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#14161B] border border-[#22D3EE]/40 text-[10px] font-mono uppercase tracking-wider text-[#22D3EE]">
                <RefreshCw className="w-3 h-3 animate-spin" />
                Syncing
              </span>
            ) : result.syncStatus === 'synced' ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#14161B] border border-[#333333] text-[10px] font-mono uppercase tracking-wider text-[#D9D9D9]">
                <Cloud className="w-3 h-3 text-[#22D3EE]" />
                Cloud Saved
              </span>
            ) : result.syncStatus === 'pending_retry' ? (
              <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#1A1A1A] border border-rose-500/50 text-[10px] font-mono uppercase tracking-wider text-rose-400">
                <span>{syncError ?? 'Sync pending'}</span>
                {onRetrySync && (
                  <button
                    type="button"
                    onClick={onRetrySync}
                    className="text-[#22D3EE] underline underline-offset-2 hover:text-white cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#14161B] border border-[#333333] text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE]">
                <HardDrive className="w-3 h-3 text-[#6B6B6B]" />
                Guest Local Run
              </span>
            )}
          </div>
        </div>

        {/* Score + Mode Rating + Deltas Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-7 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-widest text-[#6B6B6B] flex items-center">
              <Trophy className="w-3.5 h-3.5 text-[#22D3EE] mr-1.5" />
              Official Score
              <MetricTooltip metricId="score" />
            </div>
            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="text-4xl sm:text-6xl font-display font-extrabold tracking-tight text-white">
                {result.score.toLocaleString()}
              </span>
              {scoreDeltaPrev && (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-mono px-2 py-0.5 rounded bg-[#14161B] border border-[#2A2D36] ${
                    scoreDeltaPrev.positive ? 'text-[#22D3EE]' : 'text-[#9FA4AE]'
                  }`}
                >
                  {scoreDeltaPrev.positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {scoreDeltaPrev.text} vs prev
                </span>
              )}
              {scoreDelta7d && (
                <span
                  className={`text-xs font-mono px-2 py-0.5 rounded bg-[#14161B] border border-[#2A2D36] ${
                    scoreDelta7d.positive ? 'text-[#D9D9D9]' : 'text-[#6B6B6B]'
                  }`}
                >
                  {scoreDelta7d.text}
                </span>
              )}
            </div>
            <div className="text-xs font-mono text-[#9FA4AE]">
              {modeDef.isTracking
                ? `${legacyMetrics.trackingTimeSec ?? 0}s aligned • ${result.hits} eliminations • ${(cm?.scorePerMin ?? Math.round((result.score / result.config.duration) * 60)).toLocaleString()} SPM`
                : `${result.hits} hits / ${result.totalShots} shots • ${(cm?.killsPerMin ?? Math.round((result.hits / result.config.duration) * 60))} KPM • ${(cm?.scorePerMin ?? Math.round((result.score / result.config.duration) * 60)).toLocaleString()} SPM`}
            </div>
          </div>

          {/* 0-100 Difficulty-Aware Rate Rating + Transparent Inputs */}
          <div className="md:col-span-5 rounded-lg bg-[#14161B] border border-[#2A2D36] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-[#9FA4AE]">
                    Mode Rating
                  </span>
                  <span
                    title={RATING_CONFIG_STATUS.notice}
                    className="px-1.5 py-0.5 rounded bg-[#1A1A1A] border border-[#333333] text-[9px] font-mono uppercase tracking-wider text-[#22D3EE]"
                  >
                    PROVISIONAL
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-display font-extrabold text-[#22D3EE]">
                    {ratingInfo.rating}
                  </span>
                  <span className="text-xs font-mono text-[#6B6B6B]">/ 100</span>
                  <span className="text-xs font-mono text-white font-semibold ml-1">
                    {ratingInfo.tier}
                  </span>
                </div>
              </div>
              <div className="shrink-0">
                <SparklineSvg
                  values={scoreTrendSeries}
                  width={88}
                  height={32}
                  label="Comparable score trend"
                />
              </div>
            </div>
            <div className="pt-2 border-t border-[#22252D] grid grid-cols-3 gap-2 text-[10px] font-mono">
              <div>
                <span className="block text-[#6B6B6B]">
                  {breakdown.method === 'tracking_alignment' ? 'On-Target' : 'Hits / Sec'}
                </span>
                <span className="text-[#D9D9D9] font-semibold">
                  {breakdown.method === 'tracking_alignment'
                    ? `${breakdown.observedValue.toFixed(1)}%`
                    : `${breakdown.observedValue.toFixed(2)} (${breakdown.accuracyPct.toFixed(0)}%)`}
                </span>
              </div>
              <div>
                <span className="block text-[#6B6B6B]">Diff Multiplier</span>
                <span className="text-[#D9D9D9] font-semibold">
                  {breakdown.difficultyMultiplier.toFixed(2)}x ({breakdown.targetDiameterMm}mm)
                </span>
              </div>
              <div>
                <span className="block text-[#6B6B6B]">{breakdown.adjustedLabel}</span>
                <span className="text-[#22D3EE] font-semibold">
                  {breakdown.method === 'tracking_alignment'
                    ? `${breakdown.adjustedValue.toFixed(1)}%`
                    : `${breakdown.adjustedValue.toFixed(2)}/s`}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. KPI STRIP */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          {
            id: 'accuracyPct',
            label: modeDef.isTracking ? 'Tracking' : 'Accuracy',
            value: accuracyVal !== null ? `${accuracyVal.toFixed(1)}%` : '---',
            sub:
              accuracyVal === null
                ? 'Low sample (<1)'
                : modeDef.isTracking
                  ? `${legacyMetrics.trackingTimeSec ?? 0}s aligned`
                  : `${result.hits}/${result.totalShots} shots`,
            delta: previousComparable
              ? formatDelta(accuracyVal, previousComparable.accuracy, true, '%', 1)
              : null,
            series: accTrendSeries,
          },
          {
            id: 'hitsPerSec',
            label: 'Hits / Sec',
            value: hitsPerSecVal.toFixed(2),
            sub: `${cm?.killsPerMin ?? Math.round(hitsPerSecVal * 60)} KPM`,
            delta: previousComparable
              ? formatDelta(
                  hitsPerSecVal,
                  previousComparable.computedMetrics?.hitsPerSec ??
                    previousComparable.hits / Math.max(1, previousComparable.config.duration),
                  true,
                  '',
                  2
                )
              : null,
            series: hpsTrendSeries,
          },
          {
            id: 'medianTtkMs',
            label: 'Median TTK',
            value: medianTtkVal !== null ? `${medianTtkVal}ms` : '---',
            sub: medianTtkVal === null ? 'Need timed kills' : `Mean ${cm?.meanTtkMs ?? medianTtkVal}ms`,
            delta: previousComparable
              ? formatDelta(
                  medianTtkVal,
                  previousComparable.computedMetrics?.medianTtkMs ??
                    (previousComparable.avgReactionTimeMs > 0
                      ? previousComparable.avgReactionTimeMs
                      : null),
                  false,
                  'ms',
                  0
                )
              : null,
            series: ttkTrendSeries,
          },
          {
            id: reactionVal !== null ? 'reactionTimeMs' : 'acquisitionTimeMs',
            label: 'Reaction / Acq',
            value:
              reactionVal !== null
                ? `${reactionVal}ms`
                : acquisitionVal !== null
                  ? `${acquisitionVal}ms`
                  : '---',
            sub:
              acquisitionVal !== null
                ? `Acq ${acquisitionVal}ms`
                : cm
                  ? 'Low sample (<2)'
                  : 'Telemetry n/a',
            delta: previousComparable
              ? formatDelta(
                  reactionVal,
                  previousComparable.computedMetrics?.reactionTimeMs ?? null,
                  false,
                  'ms',
                  0
                )
              : null,
            series: [] as number[],
          },
          {
            id: 'interHitCv',
            label: 'Split CV',
            value: interHitCvVal !== null ? interHitCvVal.toFixed(2) : '---',
            sub:
              cm?.medianHitIntervalMs !== null && cm?.medianHitIntervalMs !== undefined
                ? `Split ${cm.medianHitIntervalMs}ms`
                : cm
                  ? 'Low sample (<3 hits)'
                  : 'Telemetry n/a',
            delta: previousComparable
              ? formatDelta(
                  interHitCvVal,
                  previousComparable.computedMetrics?.interHitCv ?? null,
                  false,
                  '',
                  2
                )
              : null,
            series: [] as number[],
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-lg bg-[#0B0B0B]/85 border border-[#262932] p-3.5 flex flex-col justify-between space-y-2"
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE]">
              <span className="flex items-center">
                {kpi.label}
                <MetricTooltip metricId={kpi.id} />
              </span>
              {kpi.delta && (
                <span className={kpi.delta.positive ? 'text-[#22D3EE]' : 'text-[#6B6B6B]'}>
                  {kpi.delta.text}
                </span>
              )}
            </div>
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-xl sm:text-2xl font-display font-bold text-white">
                  {kpi.value}
                </div>
                <div className="text-[10px] font-mono text-[#6B6B6B]">{kpi.sub}</div>
              </div>
              {kpi.series.length >= 2 && (
                <SparklineSvg values={kpi.series} width={54} height={22} accent={false} />
              )}
            </div>
          </div>
        ))}
      </section>

      {/* Legacy Notice when old row lacks Stage 3 telemetry */}
      {!hasRichTelemetry && (
        <div className="rounded-lg bg-[#14161B] border border-[#333333] px-4 py-3 flex items-center gap-3 text-xs font-mono text-[#9FA4AE]">
          <ShieldAlert className="w-4 h-4 text-[#6B6B6B] shrink-0" />
          <span>
            <strong className="text-[#D9D9D9]">Limited telemetry — legacy run.</strong> Score, accuracy, and basic counters are shown; sub-target offsets, cursor paths, and heatmaps are recorded for runs completed on metrics v3+.
          </span>
        </div>
      )}

      {/* 3. TAB SWITCHER */}
      <nav aria-label="Results sections" className="flex items-center gap-1.5 border-b border-[#22252D] pb-2 overflow-x-auto">
        {(
          [
            { id: 'overview', label: 'Overview', icon: BarChart3 },
            { id: 'analysis', label: 'Analysis', icon: Crosshair },
            { id: 'progress', label: 'Progress', icon: TrendingUp },
            { id: 'coach', label: 'Coach', icon: Bot },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer ${
                isActive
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

      {/* 4. TAB CONTENT */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Pace Chart & Summary Cards */}
          <div className="lg:col-span-7 space-y-4">
            <Card className="bg-[#0B0B0B]/85 border-[#262932]">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-white flex items-center">
                    <Activity className="w-3.5 h-3.5 text-[#22D3EE] mr-1.5" />
                    5-Second Pace Curve
                    <MetricTooltip metricId="firstVsLastThirdPaceDeltaPct" />
                  </div>
                  <p className="text-[10px] font-mono text-[#6B6B6B]">
                    Eliminations/sec per 5s active window (cyan bar marks peak split)
                  </p>
                </div>
                {cm?.firstVsLastThirdPaceDeltaPct !== null &&
                  cm?.firstVsLastThirdPaceDeltaPct !== undefined && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#14161B] border border-[#262932] text-[#D9D9D9]">
                      Endurance Δ {cm.firstVsLastThirdPaceDeltaPct > 0 ? '+' : ''}
                      {cm.firstVsLastThirdPaceDeltaPct.toFixed(1)}%
                    </span>
                  )}
              </div>
              <PaceBarChart5s buckets={cm?.paceBuckets5s ?? []} />
            </Card>

            {/* Session Counters & Category Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-lg bg-[#0B0B0B]/85 border border-[#262932]">
                <div className="text-[10px] font-mono uppercase text-[#6B6B6B]">Hits / Misses</div>
                <div className="text-lg font-display font-bold text-white mt-0.5">
                  {result.hits} <span className="text-[#6B6B6B] text-sm">/ {result.misses}</span>
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-[#0B0B0B]/85 border border-[#262932]">
                <div className="text-[10px] font-mono uppercase text-[#6B6B6B]">Best Streak</div>
                <div className="text-lg font-display font-bold text-[#22D3EE] mt-0.5">
                  {cm?.bestStreak ?? legacyMetrics.peakStreak ?? 0}
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-[#0B0B0B]/85 border border-[#262932]">
                <div className="text-[10px] font-mono uppercase text-[#6B6B6B]">First Shot</div>
                <div className="text-lg font-display font-bold text-[#D9D9D9] mt-0.5">
                  {cm?.timeToFirstShotMs !== null && cm?.timeToFirstShotMs !== undefined
                    ? `${cm.timeToFirstShotMs}ms`
                    : '---'}
                </div>
              </div>
            </div>
          </div>

          {/* 6-Axis Skill Profile + Quick Coach Preview */}
          <div className="lg:col-span-5 space-y-4">
            <Card className="bg-[#0B0B0B]/85 border-[#262932]">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-white flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-[#22D3EE]" />
                    6-Axis Skill Profile
                  </div>
                  <p className="text-[10px] font-mono text-[#6B6B6B]">
                    {skillProfile.hasEnoughDataForOverall
                      ? `14-day best per mode • Overall ${skillProfile.overallRating}/100 (${skillProfile.overallTier})`
                      : `Not enough data yet (${skillProfile.overallReadinessHint})`}
                  </p>
                </div>
              </div>
              <SkillRadar6Axis profile={skillProfile} modeHighlightAxes={modeWeights} />
              {skillProfile.weakestAxis && (
                <div className="mt-2 pt-2 border-t border-[#1E2129] flex items-center justify-between text-[11px] font-mono">
                  <span className="text-[#6B6B6B]">Weakest axis:</span>
                  <span className="text-[#D9D9D9]">
                    {skillProfile.weakestAxis.label} ({skillProfile.weakestAxis.rating}/100)
                  </span>
                </div>
              )}
            </Card>

            {/* Quick Coach Card */}
            <Card className="bg-[#0B0B0B]/85 border-[#262932]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-white flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5 text-[#22D3EE]" />
                  Key Takeaways
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('coach')}
                  className="text-[10px] font-mono uppercase text-[#22D3EE] hover:underline cursor-pointer"
                >
                  Open Coach &rarr;
                </button>
              </div>
              <ul className="space-y-2">
                {coachNotes.slice(0, 2).map((n) => (
                  <li key={n.title} className="text-[11px] font-mono border-l-2 border-[#333333] pl-2.5">
                    <span className="block text-white font-semibold">{n.title}</span>
                    <span className="text-[#9FA4AE]">{n.detail}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      {activeTab === 'analysis' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {modeDef.isTracking ? (
            <>
              <div className="lg:col-span-7 space-y-4">
                <Card className="bg-[#0B0B0B]/85 border-[#262932] space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-white flex items-center">
                      <Activity className="w-3.5 h-3.5 text-[#22D3EE] mr-1.5" />
                      {categoryDef.label} Mechanics & Error Trace
                    </div>
                    {cm?.onTargetPct !== null && cm?.onTargetPct !== undefined && (
                      <span className="text-[10px] font-mono text-[#22D3EE]">
                        {cm.onTargetPct.toFixed(1)}% On-Target
                      </span>
                    )}
                  </div>
                  <TrackingErrorTraceSvg trace={result.telemetrySnapshot?.trackingTrace ?? []} />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#1E2129] text-[11px] font-mono">
                    <div>
                      <span className="block text-[#6B6B6B]">On-Target</span>
                      <span className="text-white font-bold">
                        {cm?.onTargetPct !== null && cm?.onTargetPct !== undefined
                          ? `${cm.onTargetPct.toFixed(1)}%`
                          : '---'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#6B6B6B]">Reacquisition</span>
                      <span className="text-white font-bold">
                        {cm?.reacquisitionTimeMs !== null && cm?.reacquisitionTimeMs !== undefined
                          ? `${cm.reacquisitionTimeMs}ms`
                          : '---'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#6B6B6B]">Lead / Lag Bias</span>
                      <span className="text-white font-bold">
                        {cm?.leadLagBias !== null && cm?.leadLagBias !== undefined
                          ? `${cm.leadLagBias >= 0 ? '+' : ''}${cm.leadLagBias.toFixed(3)}`
                          : '---'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#6B6B6B]">Mean Error NDC</span>
                      <span className="text-white font-bold">
                        {cm?.meanErrorNdc !== null && cm?.meanErrorNdc !== undefined
                          ? cm.meanErrorNdc.toFixed(3)
                          : '---'}
                      </span>
                    </div>
                  </div>
                </Card>
              </div>
              <div className="lg:col-span-5 space-y-4">
                <Card className="bg-[#0B0B0B]/85 border-[#262932] space-y-3">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-white">
                    Motion Smoothness & Endurance
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-[11px] font-mono">
                    <div className="p-3 rounded bg-[#14161B] border border-[#262932]">
                      <span className="block text-[#6B6B6B]">
                        Smoothness
                        <MetricTooltip metricId="jerkSmoothnessScore" />
                      </span>
                      <span className="text-lg font-display font-bold text-[#22D3EE]">
                        {cm?.jerkSmoothnessScore !== null && cm?.jerkSmoothnessScore !== undefined
                          ? `${cm.jerkSmoothnessScore}/100`
                          : '---'}
                      </span>
                    </div>
                    <div className="p-3 rounded bg-[#14161B] border border-[#262932]">
                      <span className="block text-[#6B6B6B]">Correction Freq</span>
                      <span className="text-lg font-display font-bold text-white">
                        {cm?.correctionFreqHz !== null && cm?.correctionFreqHz !== undefined
                          ? `${cm.correctionFreqHz.toFixed(1)} Hz`
                          : '---'}
                      </span>
                    </div>
                    <div className="p-3 rounded bg-[#14161B] border border-[#262932]">
                      <span className="block text-[#6B6B6B]">Aligned Time</span>
                      <span className="text-lg font-display font-bold text-white">
                        {legacyMetrics.trackingTimeSec ?? 0}s
                      </span>
                    </div>
                    <div className="p-3 rounded bg-[#14161B] border border-[#262932]">
                      <span className="block text-[#6B6B6B]">Tracking Breaks</span>
                      <span className="text-lg font-display font-bold text-white">
                        {legacyMetrics.trackingBreaks ?? 0}
                      </span>
                    </div>
                  </div>
                </Card>
              </div>
            </>
          ) : (
            <>
              <div className="lg:col-span-6 space-y-4">
                <Card className="bg-[#0B0B0B]/85 border-[#262932]">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-white mb-2 flex items-center">
                    <Crosshair className="w-3.5 h-3.5 text-[#22D3EE] mr-1.5" />
                    Shot Scatter & Quadrant Miss Map
                  </div>
                  {shotPoints.length > 0 ? (
                    <ArenaHeatmapScatter
                      shotPoints={shotPoints}
                      missesByQuadrant={cm?.missesByQuadrant}
                    />
                  ) : (
                    <div className="h-44 flex items-center justify-center text-xs font-mono text-[#6B6B6B] border border-dashed border-[#262932] rounded">
                      No shot coordinates recorded for this run.
                    </div>
                  )}
                </Card>

                <Card className="bg-[#0B0B0B]/85 border-[#262932] space-y-3">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-white">
                    Flick Deceleration Breakdown
                    <MetricTooltip metricId="overflickRatePct" />
                  </div>
                  <OverflickUnderflickBar
                    overflickPct={cm?.overflickRatePct ?? null}
                    underflickPct={cm?.underflickRatePct ?? null}
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-[#1E2129]">
                    <div>
                      <div className="text-[10px] font-mono text-[#6B6B6B]">
                        Center Offset
                        <MetricTooltip metricId="meanCenterOffsetPct" />
                      </div>
                      <div className="text-sm font-mono font-bold text-white">
                        {cm?.meanCenterOffsetPct !== null && cm?.meanCenterOffsetPct !== undefined
                          ? `${cm.meanCenterOffsetPct.toFixed(1)}%`
                          : '---'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono text-[#6B6B6B]">
                        Bullseye
                        <MetricTooltip metricId="centerHitRatePct" />
                      </div>
                      <div className="text-sm font-mono font-bold text-[#22D3EE]">
                        {cm?.centerHitRatePct !== null && cm?.centerHitRatePct !== undefined
                          ? `${cm.centerHitRatePct.toFixed(1)}%`
                          : '---'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono text-[#6B6B6B]">
                        Path Eff.
                        <MetricTooltip metricId="pathEfficiency" />
                      </div>
                      <div className="text-sm font-mono font-bold text-white">
                        {cm?.pathEfficiency !== null && cm?.pathEfficiency !== undefined
                          ? `${cm.pathEfficiency.toFixed(0)}%`
                          : '---'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono text-[#6B6B6B]">
                        Smoothness
                        <MetricTooltip metricId="jerkSmoothnessScore" />
                      </div>
                      <div className="text-sm font-mono font-bold text-white">
                        {cm?.jerkSmoothnessScore !== null && cm?.jerkSmoothnessScore !== undefined
                          ? `${cm.jerkSmoothnessScore}/100`
                          : '---'}
                      </div>
                    </div>
                  </div>
                </Card>
              </div>

              <div className="lg:col-span-6 space-y-4">
                <Card className="bg-[#0B0B0B]/85 border-[#262932]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-white flex items-center">
                      TTK Distribution
                      <MetricTooltip metricId="medianTtkMs" />
                    </span>
                    {medianTtkVal !== null && (
                      <span className="text-[10px] font-mono text-[#22D3EE]">
                        Median: {medianTtkVal}ms
                      </span>
                    )}
                  </div>
                  <TtkHistogramSvg ttksMs={ttkSamples} medianMs={medianTtkVal} />
                </Card>

                {/* Category-Specific Diagnostics */}
                <Card className="bg-[#0B0B0B]/85 border-[#262932] space-y-3">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-white">
                    {categoryDef.label} Mechanics
                  </div>

                  {categoryDef.id === 'switching' && (
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                  <div>
                    <span className="block text-[#6B6B6B]">Switch Time</span>
                    <span className="text-white font-bold">
                      {cm?.switchTimeMs !== null && cm?.switchTimeMs !== undefined
                        ? `${cm.switchTimeMs}ms`
                        : '---'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#6B6B6B]">
                      1st-Shot Switch
                      <MetricTooltip metricId="firstShotSwitchAccPct" />
                    </span>
                    <span className="text-[#22D3EE] font-bold">
                      {cm?.firstShotSwitchAccPct !== null && cm?.firstShotSwitchAccPct !== undefined
                        ? `${cm.firstShotSwitchAccPct.toFixed(1)}%`
                        : '---'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#6B6B6B]">Wrong Picks</span>
                    <span className="text-white font-bold">{legacyMetrics.wrongSelections ?? 0}</span>
                  </div>
                </div>
              )}

              {categoryDef.id === 'reaction' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                  <div>
                    <span className="block text-[#6B6B6B]">
                      Click Median
                      <MetricTooltip metricId="reactionMedianMs" />
                    </span>
                    <span className="text-[#22D3EE] font-bold">
                      {cm?.reactionMedianMs !== null && cm?.reactionMedianMs !== undefined
                        ? `${cm.reactionMedianMs}ms`
                        : '---'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#6B6B6B]">Spread (IQR)</span>
                    <span className="text-white font-bold">
                      {cm?.reactionIqrMs !== null && cm?.reactionIqrMs !== undefined
                        ? `${cm.reactionIqrMs}ms`
                        : '---'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#6B6B6B]">Anticipations</span>
                    <span className="text-white font-bold">{cm?.anticipationCount ?? 0}</span>
                  </div>
                  <div>
                    <span className="block text-[#6B6B6B]">Slow Lapses</span>
                    <span className="text-white font-bold">{cm?.lapseCount ?? 0}</span>
                  </div>
                </div>
              )}

              {categoryDef.id === 'survival' && (
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                  <div>
                    <span className="block text-[#6B6B6B]">Survival Time</span>
                    <span className="text-white font-bold">
                      {cm?.survivalSec !== null && cm?.survivalSec !== undefined
                        ? `${cm.survivalSec.toFixed(1)}s`
                        : `${result.config.duration}s`}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#6B6B6B]">
                      Pressure Acc
                      <MetricTooltip metricId="accuracyUnderPressurePct" />
                    </span>
                    <span className="text-[#22D3EE] font-bold">
                      {cm?.accuracyUnderPressurePct !== null &&
                      cm?.accuracyUnderPressurePct !== undefined
                        ? `${cm.accuracyUnderPressurePct.toFixed(1)}%`
                        : '---'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#6B6B6B]">Escaped</span>
                    <span className="text-white font-bold">{legacyMetrics.targetsEscaped ?? 0}</span>
                  </div>
                </div>
              )}

              {categoryDef.id === 'flick' && (
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                  <div>
                    <span className="block text-[#6B6B6B]">Dispersion (NDC)</span>
                    <span className="text-white font-bold">
                      {cm?.shotDispersionNdc !== null && cm?.shotDispersionNdc !== undefined
                        ? cm.shotDispersionNdc.toFixed(3)
                        : '---'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#6B6B6B]">Corrections / Kill</span>
                    <span className="text-white font-bold">
                      {cm?.directionReversalsPerKill !== null &&
                      cm?.directionReversalsPerKill !== undefined
                        ? cm.directionReversalsPerKill.toFixed(1)
                        : '---'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#6B6B6B]">Mean Overshoot</span>
                    <span className="text-white font-bold">
                      {cm?.meanOvershootMag !== null && cm?.meanOvershootMag !== undefined
                        ? cm.meanOvershootMag.toFixed(3)
                        : '---'}
                    </span>
                  </div>
                </div>
              )}
            </Card>
          </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'progress' && (
        <Card className="bg-[#0B0B0B]/85 border-[#262932] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-white">
                Session Comparability Log
              </div>
              <p className="text-[11px] font-mono text-[#6B6B6B]">
                Matched by mode ({result.config.mode}), duration ({result.config.duration}s), shape, diameter & preset.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-[11px] font-mono text-[#9FA4AE] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeOtherConfigs}
                onChange={(e) => setIncludeOtherConfigs(e.target.checked)}
                className="accent-[#22D3EE]"
              />
              Show other durations/configs
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-[#22252D] text-[#6B6B6B] uppercase text-[10px]">
                  <th className="py-2 pr-3">Run</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Rating</th>
                  <th className="py-2 pr-3">Accuracy</th>
                  <th className="py-2 pr-3">Hits/s</th>
                  <th className="py-2 pr-3">Config</th>
                </tr>
              </thead>
              <tbody>
                {progressRows.map((row) => {
                  const isCurrent = row.id === result.id;
                  const sameConfig = getComparabilityKey(row) === compKey;
                  const rInfo = computeRatingFromSession(row);
                  const hps =
                    row.computedMetrics?.hitsPerSec ??
                    Number((row.hits / Math.max(1, row.config.duration)).toFixed(2));
                  const rowSv = row.scoringVersion ?? 1;
                  return (
                    <tr
                      key={row.id}
                      className={`border-b border-[#191C23] ${
                        isCurrent ? 'bg-[#14161B] text-white' : 'text-[#D9D9D9]'
                      }`}
                    >
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {isCurrent ? (
                          <span className="text-[#22D3EE] font-semibold">Current Run</span>
                        ) : (
                          new Date(row.createdAt).toLocaleDateString()
                        )}
                      </td>
                      <td className="py-2 pr-3 font-bold">
                        {row.score.toLocaleString()}{' '}
                        <span className="text-[10px] font-normal text-[#6B6B6B]">v{rowSv}</span>
                      </td>
                      <td className="py-2 pr-3">
                        {rInfo.rating} <span className="text-[#6B6B6B]">({rInfo.tier})</span>
                      </td>
                      <td className="py-2 pr-3">{row.accuracy}%</td>
                      <td className="py-2 pr-3">{hps.toFixed(2)}</td>
                      <td className="py-2 pr-3">
                        {sameConfig ? (
                          <span className="text-[#6B6B6B]">Exact match</span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-[#1A1A1A] border border-[#333333] text-[10px] text-amber-300">
                            Different config ({row.config.duration}s)
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {activeTab === 'coach' && (
        <CoachBriefingPanel
          result={result}
          ratingBreakdown={breakdown}
          skillProfile={skillProfile}
          baseline30d={baseline30d}
          metricsVersionLabel={`v${result.metricsVersion ?? cm?.metricsVersion ?? 'Legacy'}`}
          coachSummary={coachSummary}
          prescription={prescription}
          onLaunchDrill={onLaunchDrill}
          onStartPrescribedBlock={onStartPrescribedBlock}
        />
      )}

      {/* 5. ACTION FOOTER */}
      <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
        {playlistProgress && playlistProgress.nextModeName && onNextPlaylistStep && (
          <Button
            variant="primary"
            size="lg"
            icon={<ArrowRight className="w-5 h-5" />}
            iconPosition="right"
            onClick={onNextPlaylistStep}
            className="w-full sm:w-auto"
          >
            Next ({playlistProgress.currentStep + 1}/{playlistProgress.totalSteps}): {playlistProgress.nextModeName}
          </Button>
        )}
        <Button
          variant={playlistProgress?.nextModeName ? 'secondary' : 'primary'}
          size="lg"
          icon={<RotateCcw className="w-5 h-5" />}
          onClick={onRetry}
          className="w-full sm:w-auto"
        >
          Retry Session
        </Button>
        <Button
          variant="secondary"
          size="lg"
          icon={<LayoutDashboard className="w-5 h-5" />}
          onClick={onReturnDashboard}
          className="w-full sm:w-auto"
        >
          Return to Dashboard
        </Button>
        <Button
          variant="outline"
          size="lg"
          onClick={onViewHistory}
          className="w-full sm:w-auto"
        >
          View History
        </Button>
      </div>
    </div>
  );
};
