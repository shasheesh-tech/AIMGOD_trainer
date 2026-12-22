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
import { Button } from '../../components/ui/Button';
import { PageFrame } from '../../components/ui/PageFrame';
import { InstrumentPanel } from '../../components/ui/InstrumentPanel';
import { BracketChip, SignalTone } from '../../components/ui/BracketChip';
import { StyledTooltip } from '../../components/ui/StyledTooltip';
import { TelemetryReadout } from '../../components/ui/TelemetryReadout';
import { TabStrip } from '../../components/ui/TabStrip';
import { ChartFrame } from '../../components/ui/ChartFrame';
import { EmptyState } from '../../components/ui/EmptyState';
import { getCategoryDefinition, getModeDefinition } from '../../engine/modes';
import { isSessionRankedEligible } from '../../engine/ranked';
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
import { RunDiagnosticsSection } from './RunDiagnosticsSection';
import { SessionReplayViewer } from './SessionReplayViewer';
import {
  CoachServiceResponse,
  requestAiCoachBriefingOrChat,
} from '../../services/coachService';
import {
  ArenaHeatmapScatter,
  ModeRatingGauge,
  OverflickUnderflickBar,
  PaceBarChart5s,
  SkillRadar6Axis,
  SparklineSvg,
  TrackingErrorTraceSvg,
  TtkHistogramSvg,
} from './ResultsCharts';

type ResultsTabId = 'overview' | 'analysis' | 'replay' | 'progress' | 'coach';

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
  return <StyledTooltip label={def.label} content={def.definition} />;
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
  const [enhancedState, setEnhancedState] = useState<CoachServiceResponse | null>(null);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [restingBanner, setRestingBanner] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab('overview');
    setEnhancedState(null);
    setRestingBanner(null);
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
      <PageFrame tier="briefing" className="py-12 animate-fade-in">
        <EmptyState
          icon={<Trophy className="w-6 h-6 text-console-cyan" />}
          title="No Recent Performance Debrief"
          description="Launch a training run in the arena to generate telemetry diagnostics, mode ratings, and AI coaching."
          action={
            <Button
              variant="primary"
              onClick={onReturnDashboard}
              icon={<Play className="w-4 h-4 fill-current" />}
            >
              Configure Session
            </Button>
          }
        />
      </PageFrame>
    );
  }

  const modeDef = getModeDefinition(result.config.mode);
  const categoryDef = getCategoryDefinition(modeDef.category);
  const cm = result.computedMetrics;
  const legacyMetrics = result.modeMetrics ?? {};
  const hasRichTelemetry = Boolean(cm);

  const ratingInfo = computeRatingFromSession(result);
  const breakdown = ratingInfo.breakdown;
  const scoringVersion = result.scoringVersion ?? 1;
  const isRankedRun = isSessionRankedEligible(result);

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

  const handleEnhanceBriefing = async () => {
    if (isEnhancing) return;
    setIsEnhancing(true);
    try {
      const res = await requestAiCoachBriefingOrChat({
        requestType: 'briefing',
        result,
        ratingBreakdown: breakdown,
        coachSummary,
        prescription,
        skillProfile,
        baseline30d,
      });
      setEnhancedState(res);
      if (res.resting && res.restingMessage) {
        setRestingBanner(res.restingMessage);
      }
    } finally {
      setIsEnhancing(false);
    }
  };

  const kpiCards: {
    id: string;
    label: string;
    value: string;
    unit?: string;
    sub: string;
    delta: { text: string; positive: boolean } | null;
    series: number[];
  }[] = [
    {
      id: 'accuracyPct',
      label: modeDef.isTracking ? 'Tracking' : 'Accuracy',
      value: accuracyVal !== null ? accuracyVal.toFixed(1) : '---',
      unit: accuracyVal !== null ? '%' : undefined,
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
      unit: '/s',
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
      value: medianTtkVal !== null ? `${medianTtkVal}` : '---',
      unit: medianTtkVal !== null ? 'ms' : undefined,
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
          ? `${reactionVal}`
          : acquisitionVal !== null
            ? `${acquisitionVal}`
            : '---',
      unit: reactionVal !== null || acquisitionVal !== null ? 'ms' : undefined,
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
      series: [],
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
      series: [],
    },
  ];

  const deltaTone = (delta: { text: string; positive: boolean } | null): SignalTone =>
    delta ? (delta.positive ? 'ok' : 'neutral') : 'neutral';

  return (
    <PageFrame tier="standard" className="space-y-5 animate-fade-in pb-8">
      {/* 1. HERO VERDICT INSTRUMENT */}
      <InstrumentPanel variant="hero" className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-lab-rule pb-4 lab-header-ruler">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <BracketChip tone="neutral">{categoryDef.label}</BracketChip>
              <BracketChip tone={isRankedRun ? 'ok' : 'warn'} dot>
                {isRankedRun ? 'Ranked Eligible' : 'Unranked Run'}
              </BracketChip>
              {isPersonalBest && (
                <BracketChip tone="ok" dot>
                  Personal Best (v{scoringVersion})
                </BracketChip>
              )}
              <span className="inline-flex items-center text-[11px] font-mono text-lab-label">
                Scoring v{scoringVersion}
                <StyledTooltip
                  placement="bottom"
                  label={`Scoring Engine v${scoringVersion}`}
                  content={
                    scoringVersion === 1
                      ? 'Legacy v1 scoring used target spawn-age for speed bonus (kept separate from v2+).'
                      : scoringVersion === 4
                        ? 'v4 uses true First-Person Pointer Lock camera aiming mechanics (isolated from legacy fixed-camera runs).'
                        : `v${scoringVersion} measures active decision interval since previous kill or spawn.`
                  }
                />
              </span>
              {result.interrupted && (
                <BracketChip tone="warn" dot>
                  <AlertTriangle className="w-3 h-3" /> Interrupted Run
                </BracketChip>
              )}
              {personalPercentile && (
                <BracketChip tone="cyan">
                  {personalPercentile.percentile}th pct ({personalPercentile.comparableCount} runs)
                </BracketChip>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-wide uppercase text-lab-peak">
              {modeDef.name} <span className="text-lab-muted">Debrief</span>
            </h1>
            <p className="text-xs font-mono text-lab-label">
              {result.config.duration}s &bull; {(result.difficulty ?? result.config.difficulty ?? 'standard').toUpperCase()} &bull;{' '}
              {result.config.targetShape.toUpperCase()} (
              {result.config.targetSize === 'custom'
                ? `${result.config.customSizeMm}mm`
                : result.config.targetSize.toUpperCase()}
              ) &bull; {result.config.weapon.replace('_', ' ').toUpperCase()}
              {result.isBenchmark ? ' • BENCHMARK' : ''}
            </p>
          </div>

          {/* Top Action & Sync Dock (keeps primary controls visible without scrolling) */}
          <div className="flex flex-wrap items-center gap-2.5">
            {isSyncing ? (
              <BracketChip tone="cyan">
                <RefreshCw className="w-3 h-3 animate-spin" /> Syncing
              </BracketChip>
            ) : result.syncStatus === 'synced' ? (
              <BracketChip tone="ok">
                <Cloud className="w-3 h-3" /> Cloud Saved
              </BracketChip>
            ) : result.syncStatus === 'pending_retry' ? (
              <BracketChip tone="danger">
                <span>{syncError ?? 'Sync pending'}</span>
                {onRetrySync && (
                  <button
                    type="button"
                    onClick={onRetrySync}
                    className="underline underline-offset-2 text-lab-peak ml-1 cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </BracketChip>
            ) : (
              <BracketChip tone="neutral">
                <HardDrive className="w-3 h-3" /> Guest Local Run
              </BracketChip>
            )}

            <Button
              variant="secondary"
              size="sm"
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={onRetry}
            >
              Retry
            </Button>
            <Button
              variant="outline"
              size="sm"
              icon={<LayoutDashboard className="w-3.5 h-3.5" />}
              onClick={onReturnDashboard}
            >
              Dashboard
            </Button>
          </div>
        </div>

        {/* Score Hero + Semicircular Mode Rating Gauge */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-6 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-lab-label flex items-center">
              <Trophy className="w-3.5 h-3.5 text-console-cyan mr-1.5" />
              Official Score
              <MetricTooltip metricId="score" />
            </div>
            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="text-4xl sm:text-6xl font-display font-bold tracking-tight text-lab-peak tabular-nums">
                {result.score.toLocaleString()}
              </span>
              {scoreDeltaPrev && (
                <BracketChip tone={scoreDeltaPrev.positive ? 'ok' : 'neutral'}>
                  {scoreDeltaPrev.positive ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : (
                    <TrendingDown className="w-3 h-3" />
                  )}
                  {scoreDeltaPrev.text} vs prev
                </BracketChip>
              )}
              {scoreDelta7d && (
                <BracketChip tone={scoreDelta7d.positive ? 'cyan' : 'neutral'}>
                  {scoreDelta7d.text}
                </BracketChip>
              )}
            </div>
            <div className="text-xs font-mono text-lab-ink/85 tabular-nums">
              {modeDef.isTracking
                ? `${legacyMetrics.trackingTimeSec ?? 0}s aligned • ${result.hits} eliminations • ${(cm?.scorePerMin ?? Math.round((result.score / result.config.duration) * 60)).toLocaleString()} SPM`
                : `${result.hits} hits / ${result.totalShots} shots • ${cm?.killsPerMin ?? Math.round((result.hits / result.config.duration) * 60)} KPM • ${(cm?.scorePerMin ?? Math.round((result.score / result.config.duration) * 60)).toLocaleString()} SPM`}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-md console-well p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <ModeRatingGauge rating={ratingInfo.rating} tier={ratingInfo.tier} />
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-lab-label">
                    Mode Rating
                  </span>
                  <BracketChip tone="cyan">PROVISIONAL</BracketChip>
                  <StyledTooltip
                    label="Provisional Rating Calibration"
                    content={RATING_CONFIG_STATUS.notice}
                  />
                </div>
                <div className="text-xs font-sans text-lab-ink/85 max-w-[210px]">
                  Difficulty-adjusted performance rate (0–100 scale) independent of session length.
                </div>
                <SparklineSvg
                  values={scoreTrendSeries}
                  width={116}
                  height={26}
                  label="Comparable score trend"
                />
              </div>
            </div>

            <div className="w-full sm:w-auto grid grid-cols-3 sm:grid-cols-1 gap-2 border-t sm:border-t-0 sm:border-l border-lab-rule pt-3 sm:pt-0 sm:pl-4 text-[11px] font-mono tabular-nums">
              <div>
                <span className="block text-lab-label">
                  {breakdown.method === 'tracking_alignment' ? 'On-Target' : 'Hits / Sec'}
                </span>
                <span className="text-lab-peak font-semibold">
                  {breakdown.method === 'tracking_alignment'
                    ? `${breakdown.observedValue.toFixed(1)}%`
                    : `${breakdown.observedValue.toFixed(2)} (${breakdown.accuracyPct.toFixed(0)}%)`}
                </span>
              </div>
              <div>
                <span className="block text-lab-label">Diff Mult</span>
                <span className="text-lab-peak font-semibold">
                  {breakdown.difficultyMultiplier.toFixed(2)}x ({breakdown.targetDiameterMm}mm)
                </span>
              </div>
              <div>
                <span className="block text-lab-label">{breakdown.adjustedLabel}</span>
                <span className="text-console-cyan font-semibold">
                  {breakdown.method === 'tracking_alignment'
                    ? `${breakdown.adjustedValue.toFixed(1)}%`
                    : `${breakdown.adjustedValue.toFixed(2)}/s`}
                </span>
              </div>
            </div>
          </div>
        </div>
      </InstrumentPanel>

      {/* 2. KPI STRIP (Shared TelemetryReadout + Accessible StyledTooltips) */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {kpiCards.map((kpi) => (
          <TelemetryReadout
            key={kpi.label}
            label={kpi.label}
            value={kpi.value}
            unit={kpi.unit}
            sub={kpi.sub}
            tooltipTitle={METRIC_DEFINITIONS[kpi.id]?.label}
            tooltipContent={METRIC_DEFINITIONS[kpi.id]?.definition}
            deltaText={kpi.delta?.text}
            deltaTone={deltaTone(kpi.delta)}
            sparkline={
              kpi.series.length >= 2 ? (
                <SparklineSvg values={kpi.series} width={54} height={22} accent={false} />
              ) : undefined
            }
          />
        ))}
      </section>

      {/* Legacy Notice when old row lacks Stage 3 telemetry */}
      {!hasRichTelemetry && (
        <div className="rounded-md lab-surface-hairline px-4 py-3 flex items-center gap-3 text-[13px] font-sans text-lab-ink">
          <ShieldAlert className="w-4 h-4 text-signal-warn shrink-0" />
          <span>
            <strong className="text-lab-peak">Limited telemetry — legacy run.</strong> Score,
            accuracy, and basic counters are preserved; sub-target offsets, cursor paths, and
            heatmaps are captured for runs on metrics v3+.
          </span>
        </div>
      )}

      {/* 3. TAB SWITCHER */}
      <TabStrip
        ariaLabel="Results sections"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-3.5 h-3.5" /> },
          { id: 'analysis', label: 'Analysis', icon: <Crosshair className="w-3.5 h-3.5" /> },
          {
            id: 'replay',
            label: 'Replay',
            badge: result.telemetrySnapshot?.replay ? '2D' : undefined,
            icon: <Play className="w-3.5 h-3.5" />,
          },
          { id: 'progress', label: 'Progress', icon: <TrendingUp className="w-3.5 h-3.5" /> },
          { id: 'coach', label: 'AI Coach', badge: 'AIMY', icon: <Bot className="w-3.5 h-3.5" /> },
        ]}
      />

      {/* 4. TAB CONTENT */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left 6 Cols: Pace Curve + Balanced Key Takeaways */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            <ChartFrame
              title="5-Second Pace Curve"
              subtitle="Eliminations/sec per 5s window (cyan bar marks peak output split)"
              icon={<Activity className="w-4 h-4" />}
              tooltipTitle={METRIC_DEFINITIONS.firstVsLastThirdPaceDeltaPct.label}
              tooltipContent={METRIC_DEFINITIONS.firstVsLastThirdPaceDeltaPct.definition}
              headerRight={
                cm?.firstVsLastThirdPaceDeltaPct !== null &&
                cm?.firstVsLastThirdPaceDeltaPct !== undefined ? (
                  <BracketChip tone={cm.firstVsLastThirdPaceDeltaPct >= 0 ? 'ok' : 'warn'}>
                    Endurance Δ {cm.firstVsLastThirdPaceDeltaPct > 0 ? '+' : ''}
                    {cm.firstVsLastThirdPaceDeltaPct.toFixed(1)}%
                  </BracketChip>
                ) : undefined
              }
            >
              <PaceBarChart5s buckets={cm?.paceBuckets5s ?? []} />
            </ChartFrame>

            <InstrumentPanel variant="surface" className="p-5 flex-1 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-lab-rule">
                <span className="text-xs font-mono uppercase tracking-wider text-lab-peak font-semibold flex items-center gap-2">
                  <Bot className="w-4 h-4 text-console-cyan" />
                  Key Coaching Takeaways
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('coach')}
                  className="text-xs font-mono uppercase text-console-cyan hover:underline cursor-pointer console-focus rounded-sm"
                >
                  Open Coach &rarr;
                </button>
              </div>
              <ul className="space-y-3 flex-1">
                {coachNotes.slice(0, 3).map((n) => (
                  <li
                    key={n.title}
                    className={`border-l-2 pl-3.5 space-y-0.5 ${
                      n.kind === 'focus' ? 'border-signal-warn' : 'border-console-cyan'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-sans font-semibold text-lab-peak">{n.title}</span>
                      {n.metricTag && <BracketChip tone="neutral">{n.metricTag}</BracketChip>}
                    </div>
                    <p className="text-[13px] font-sans text-lab-label leading-relaxed">{n.detail}</p>
                  </li>
                ))}
              </ul>
            </InstrumentPanel>
          </div>

          {/* Right 6 Cols: Larger 6-Axis Radar + Session Summary Counters */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            <ChartFrame
              title="6-Axis Skill Profile"
              subtitle={
                skillProfile.hasEnoughDataForOverall
                  ? `14-day best per mode · Overall ${skillProfile.overallRating}/100 (${skillProfile.overallTier})`
                  : `Not enough data yet (${skillProfile.overallReadinessHint})`
              }
              icon={<Award className="w-4 h-4" />}
              className="flex-1"
            >
              <div className="flex-1 flex flex-col justify-center">
                <SkillRadar6Axis profile={skillProfile} modeHighlightAxes={modeWeights} />
              </div>
              {skillProfile.weakestAxis && (
                <div className="mt-3 pt-3 border-t border-lab-rule flex items-center justify-between text-xs font-mono">
                  <span className="text-lab-label">Weakest active axis:</span>
                  <span className="text-lab-peak font-semibold tabular-nums">
                    {skillProfile.weakestAxis.label} ({skillProfile.weakestAxis.rating}/100)
                  </span>
                </div>
              )}
            </ChartFrame>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-4 rounded-md lab-surface-hairline">
                <div className="text-[11px] font-mono uppercase text-lab-label">Hits / Misses</div>
                <div className="text-xl font-display font-bold text-lab-peak mt-1 tabular-nums">
                  {result.hits}{' '}
                  <span className="text-lab-label text-sm font-mono">/ {result.misses}</span>
                </div>
              </div>
              <div className="p-4 rounded-md lab-surface-hairline">
                <div className="text-[11px] font-mono uppercase text-lab-label">Best Streak</div>
                <div className="text-xl font-display font-bold text-console-cyan mt-1 tabular-nums">
                  {cm?.bestStreak ?? legacyMetrics.peakStreak ?? 0}
                </div>
              </div>
              <div className="p-4 rounded-md lab-surface-hairline">
                <div className="text-[11px] font-mono uppercase text-lab-label">First Shot</div>
                <div className="text-xl font-display font-bold text-lab-ink mt-1 tabular-nums">
                  {cm?.timeToFirstShotMs !== null && cm?.timeToFirstShotMs !== undefined
                    ? `${cm.timeToFirstShotMs}ms`
                    : '---'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'analysis' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {modeDef.isTracking ? (
            <>
              <div className="lg:col-span-7 space-y-4">
                <ChartFrame
                  title={`${categoryDef.label} Mechanics & Error Trace`}
                  icon={<Activity className="w-4 h-4" />}
                  headerRight={
                    cm?.onTargetPct !== null && cm?.onTargetPct !== undefined ? (
                      <BracketChip tone="cyan">{cm.onTargetPct.toFixed(1)}% On-Target</BracketChip>
                    ) : undefined
                  }
                >
                  <TrackingErrorTraceSvg trace={result.telemetrySnapshot?.trackingTrace ?? []} />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 mt-3 border-t border-lab-rule text-xs font-mono tabular-nums">
                    <div>
                      <span className="block text-[11px] text-lab-label">On-Target</span>
                      <span className="text-lab-peak font-semibold">
                        {cm?.onTargetPct !== null && cm?.onTargetPct !== undefined
                          ? `${cm.onTargetPct.toFixed(1)}%`
                          : '---'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-lab-label">Reacquisition</span>
                      <span className="text-lab-peak font-semibold">
                        {cm?.reacquisitionTimeMs !== null && cm?.reacquisitionTimeMs !== undefined
                          ? `${cm.reacquisitionTimeMs}ms`
                          : '---'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-lab-label">Lead / Lag Bias</span>
                      <span className="text-lab-peak font-semibold">
                        {cm?.leadLagBias !== null && cm?.leadLagBias !== undefined
                          ? `${cm.leadLagBias >= 0 ? '+' : ''}${cm.leadLagBias.toFixed(3)}`
                          : '---'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-lab-label">Mean Error NDC</span>
                      <span className="text-lab-peak font-semibold">
                        {cm?.meanErrorNdc !== null && cm?.meanErrorNdc !== undefined
                          ? cm.meanErrorNdc.toFixed(3)
                          : '---'}
                      </span>
                    </div>
                  </div>
                </ChartFrame>
              </div>
              <div className="lg:col-span-5 space-y-4">
                <ChartFrame title="Motion Smoothness & Endurance">
                  <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                    <div className="p-3.5 rounded-sm console-well">
                      <span className="flex items-center text-[11px] text-lab-label">
                        Smoothness
                        <MetricTooltip metricId="jerkSmoothnessScore" />
                      </span>
                      <span className="text-xl font-display font-bold text-console-cyan mt-1 block tabular-nums">
                        {cm?.jerkSmoothnessScore !== null && cm?.jerkSmoothnessScore !== undefined
                          ? `${cm.jerkSmoothnessScore}/100`
                          : '---'}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-sm console-well">
                      <span className="block text-[11px] text-lab-label">Correction Freq</span>
                      <span className="text-xl font-display font-bold text-lab-peak mt-1 block tabular-nums">
                        {cm?.correctionFreqHz !== null && cm?.correctionFreqHz !== undefined
                          ? `${cm.correctionFreqHz.toFixed(1)} Hz`
                          : '---'}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-sm console-well">
                      <span className="block text-[11px] text-lab-label">Aligned Time</span>
                      <span className="text-xl font-display font-bold text-lab-peak mt-1 block tabular-nums">
                        {legacyMetrics.trackingTimeSec ?? 0}s
                      </span>
                    </div>
                    <div className="p-3.5 rounded-sm console-well">
                      <span className="block text-[11px] text-lab-label">Tracking Breaks</span>
                      <span className="text-xl font-display font-bold text-lab-peak mt-1 block tabular-nums">
                        {legacyMetrics.trackingBreaks ?? 0}
                      </span>
                    </div>
                  </div>
                </ChartFrame>
              </div>
            </>
          ) : (
            <>
              <div className="lg:col-span-6 space-y-4">
                <ChartFrame
                  title="Shot Scatter & Quadrant Miss Map"
                  icon={<Crosshair className="w-4 h-4" />}
                >
                  {shotPoints.length > 0 ? (
                    <ArenaHeatmapScatter
                      shotPoints={shotPoints}
                      missesByQuadrant={cm?.missesByQuadrant}
                    />
                  ) : (
                    <div className="h-52 flex items-center justify-center text-xs font-mono text-lab-label border border-dashed border-lab-rule rounded-sm">
                      No shot coordinates recorded for this run.
                    </div>
                  )}
                </ChartFrame>

                <ChartFrame
                  title="Flick Deceleration Breakdown"
                  tooltipTitle={METRIC_DEFINITIONS.overflickRatePct.label}
                  tooltipContent={METRIC_DEFINITIONS.overflickRatePct.definition}
                >
                  <OverflickUnderflickBar
                    overflickPct={cm?.overflickRatePct ?? null}
                    underflickPct={cm?.underflickRatePct ?? null}
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 mt-3 border-t border-lab-rule font-mono tabular-nums">
                    <div>
                      <div className="text-[11px] text-lab-label flex items-center">
                        Center Offset
                        <MetricTooltip metricId="meanCenterOffsetPct" />
                      </div>
                      <div className="text-sm font-bold text-lab-peak mt-0.5">
                        {cm?.meanCenterOffsetPct !== null && cm?.meanCenterOffsetPct !== undefined
                          ? `${cm.meanCenterOffsetPct.toFixed(1)}%`
                          : '---'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-lab-label flex items-center">
                        Bullseye
                        <MetricTooltip metricId="centerHitRatePct" />
                      </div>
                      <div className="text-sm font-bold text-console-cyan mt-0.5">
                        {cm?.centerHitRatePct !== null && cm?.centerHitRatePct !== undefined
                          ? `${cm.centerHitRatePct.toFixed(1)}%`
                          : '---'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-lab-label flex items-center">
                        Path Eff.
                        <MetricTooltip metricId="pathEfficiency" />
                      </div>
                      <div className="text-sm font-bold text-lab-peak mt-0.5">
                        {cm?.pathEfficiency !== null && cm?.pathEfficiency !== undefined
                          ? `${cm.pathEfficiency.toFixed(0)}%`
                          : '---'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-lab-label flex items-center">
                        Smoothness
                        <MetricTooltip metricId="jerkSmoothnessScore" />
                      </div>
                      <div className="text-sm font-bold text-lab-peak mt-0.5">
                        {cm?.jerkSmoothnessScore !== null && cm?.jerkSmoothnessScore !== undefined
                          ? `${cm.jerkSmoothnessScore}/100`
                          : '---'}
                      </div>
                    </div>
                  </div>
                </ChartFrame>
              </div>

              <div className="lg:col-span-6 space-y-4">
                <ChartFrame
                  title="TTK Distribution"
                  tooltipTitle={METRIC_DEFINITIONS.medianTtkMs.label}
                  tooltipContent={METRIC_DEFINITIONS.medianTtkMs.definition}
                  headerRight={
                    medianTtkVal !== null ? (
                      <BracketChip tone="cyan">Median {medianTtkVal}ms</BracketChip>
                    ) : undefined
                  }
                >
                  <TtkHistogramSvg ttksMs={ttkSamples} medianMs={medianTtkVal} />
                </ChartFrame>

                <ChartFrame title={`${categoryDef.label} Mechanics`}>
                  {categoryDef.id === 'switching' && (
                    <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                      <div className="p-3 rounded-sm console-well">
                        <span className="block text-[11px] text-lab-label">Switch Time</span>
                        <span className="text-base font-bold text-lab-peak mt-0.5 block">
                          {cm?.switchTimeMs !== null && cm?.switchTimeMs !== undefined
                            ? `${cm.switchTimeMs}ms`
                            : '---'}
                        </span>
                      </div>
                      <div className="p-3 rounded-sm console-well">
                        <span className="flex items-center text-[11px] text-lab-label">
                          1st-Shot Switch
                          <MetricTooltip metricId="firstShotSwitchAccPct" />
                        </span>
                        <span className="text-base font-bold text-console-cyan mt-0.5 block">
                          {cm?.firstShotSwitchAccPct !== null && cm?.firstShotSwitchAccPct !== undefined
                            ? `${cm.firstShotSwitchAccPct.toFixed(1)}%`
                            : '---'}
                        </span>
                      </div>
                      <div className="p-3 rounded-sm console-well">
                        <span className="block text-[11px] text-lab-label">Wrong Picks</span>
                        <span className="text-base font-bold text-lab-peak mt-0.5 block">
                          {legacyMetrics.wrongSelections ?? 0}
                        </span>
                      </div>
                    </div>
                  )}

                  {categoryDef.id === 'reaction' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                      <div className="p-3 rounded-sm console-well">
                        <span className="flex items-center text-[11px] text-lab-label">
                          Click Median
                          <MetricTooltip metricId="reactionMedianMs" />
                        </span>
                        <span className="text-base font-bold text-console-cyan mt-0.5 block">
                          {cm?.reactionMedianMs !== null && cm?.reactionMedianMs !== undefined
                            ? `${cm.reactionMedianMs}ms`
                            : '---'}
                        </span>
                      </div>
                      <div className="p-3 rounded-sm console-well">
                        <span className="block text-[11px] text-lab-label">Spread (IQR)</span>
                        <span className="text-base font-bold text-lab-peak mt-0.5 block">
                          {cm?.reactionIqrMs !== null && cm?.reactionIqrMs !== undefined
                            ? `${cm.reactionIqrMs}ms`
                            : '---'}
                        </span>
                      </div>
                      <div className="p-3 rounded-sm console-well">
                        <span className="block text-[11px] text-lab-label">Anticipations</span>
                        <span className="text-base font-bold text-lab-peak mt-0.5 block">
                          {cm?.anticipationCount ?? 0}
                        </span>
                      </div>
                      <div className="p-3 rounded-sm console-well">
                        <span className="block text-[11px] text-lab-label">Slow Lapses</span>
                        <span className="text-base font-bold text-lab-peak mt-0.5 block">
                          {cm?.lapseCount ?? 0}
                        </span>
                      </div>
                    </div>
                  )}

                  {categoryDef.id === 'survival' && (
                    <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                      <div className="p-3 rounded-sm console-well">
                        <span className="block text-[11px] text-lab-label">Survival Time</span>
                        <span className="text-base font-bold text-lab-peak mt-0.5 block">
                          {cm?.survivalSec !== null && cm?.survivalSec !== undefined
                            ? `${cm.survivalSec.toFixed(1)}s`
                            : `${result.config.duration}s`}
                        </span>
                      </div>
                      <div className="p-3 rounded-sm console-well">
                        <span className="flex items-center text-[11px] text-lab-label">
                          Pressure Acc
                          <MetricTooltip metricId="accuracyUnderPressurePct" />
                        </span>
                        <span className="text-base font-bold text-console-cyan mt-0.5 block">
                          {cm?.accuracyUnderPressurePct !== null &&
                          cm?.accuracyUnderPressurePct !== undefined
                            ? `${cm.accuracyUnderPressurePct.toFixed(1)}%`
                            : '---'}
                        </span>
                      </div>
                      <div className="p-3 rounded-sm console-well">
                        <span className="block text-[11px] text-lab-label">Escaped</span>
                        <span className="text-base font-bold text-lab-peak mt-0.5 block">
                          {legacyMetrics.targetsEscaped ?? 0}
                        </span>
                      </div>
                    </div>
                  )}

                  {categoryDef.id === 'flick' && (
                    <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                      <div className="p-3 rounded-sm console-well">
                        <span className="block text-[11px] text-lab-label">Dispersion (NDC)</span>
                        <span className="text-base font-bold text-lab-peak mt-0.5 block">
                          {cm?.shotDispersionNdc !== null && cm?.shotDispersionNdc !== undefined
                            ? cm.shotDispersionNdc.toFixed(3)
                            : '---'}
                        </span>
                      </div>
                      <div className="p-3 rounded-sm console-well">
                        <span className="block text-[11px] text-lab-label">Corrections / Kill</span>
                        <span className="text-base font-bold text-lab-peak mt-0.5 block">
                          {cm?.directionReversalsPerKill !== null &&
                          cm?.directionReversalsPerKill !== undefined
                            ? cm.directionReversalsPerKill.toFixed(1)
                            : '---'}
                        </span>
                      </div>
                      <div className="p-3 rounded-sm console-well">
                        <span className="block text-[11px] text-lab-label">Mean Overshoot</span>
                        <span className="text-base font-bold text-lab-peak mt-0.5 block">
                          {cm?.meanOvershootMag !== null && cm?.meanOvershootMag !== undefined
                            ? cm.meanOvershootMag.toFixed(3)
                            : '---'}
                        </span>
                      </div>
                    </div>
                  )}
                </ChartFrame>
              </div>
            </>
          )}
          </div>

          <RunDiagnosticsSection
            result={result}
            metricsVersionLabel={`v${result.metricsVersion ?? cm?.metricsVersion ?? 'Legacy'}`}
            coachSummary={coachSummary}
            enhancedState={enhancedState}
            isEnhancing={isEnhancing}
            restingBanner={restingBanner}
            onEnhanceBriefing={() => void handleEnhanceBriefing()}
          />
        </div>
      )}

      {activeTab === 'replay' && (
        <SessionReplayViewer result={result} />
      )}

      {activeTab === 'progress' && (
        <InstrumentPanel variant="surface" className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-lab-rule">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-lab-peak font-semibold">
                Session Comparability Log
              </div>
              <p className="text-[13px] font-sans text-lab-label">
                Matched by mode ({result.config.mode}), duration ({result.config.duration}s),
                shape, diameter &amp; preset.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-mono text-lab-ink cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeOtherConfigs}
                onChange={(e) => setIncludeOtherConfigs(e.target.checked)}
                className="accent-[#00F0FF]"
              />
              Show other durations/configs
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-lab-rule text-lab-label uppercase text-[11px]">
                  <th className="py-2.5 pr-4">Run</th>
                  <th className="py-2.5 pr-4">Score</th>
                  <th className="py-2.5 pr-4">Rating</th>
                  <th className="py-2.5 pr-4">Accuracy</th>
                  <th className="py-2.5 pr-4">Hits/s</th>
                  <th className="py-2.5 pr-4">Config</th>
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
                      className={`border-b border-lab-rule/60 ${
                        isCurrent ? 'bg-lab-chassis text-lab-peak' : 'text-lab-ink'
                      }`}
                    >
                      <td className="py-2.5 pr-4 whitespace-nowrap">
                        {isCurrent ? (
                          <BracketChip tone="cyan">Current Run</BracketChip>
                        ) : (
                          new Date(row.createdAt).toLocaleDateString()
                        )}
                      </td>
                      <td className="py-2.5 pr-4 font-bold">
                        {row.score.toLocaleString()}{' '}
                        <span className="text-[11px] font-normal text-lab-label">v{rowSv}</span>
                      </td>
                      <td className="py-2.5 pr-4">
                        {rInfo.rating} <span className="text-lab-label">({rInfo.tier})</span>
                      </td>
                      <td className="py-2.5 pr-4">{row.accuracy}%</td>
                      <td className="py-2.5 pr-4">{hps.toFixed(2)}</td>
                      <td className="py-2.5 pr-4">
                        {sameConfig ? (
                          <BracketChip tone="ok">Exact match</BracketChip>
                        ) : (
                          <BracketChip tone="warn">Different ({row.config.duration}s)</BracketChip>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </InstrumentPanel>
      )}

      {activeTab === 'coach' && (
        <CoachBriefingPanel
          result={result}
          ratingBreakdown={breakdown}
          skillProfile={skillProfile}
          baseline30d={baseline30d}
          coachSummary={coachSummary}
          prescription={prescription}
          onLaunchDrill={onLaunchDrill}
          onStartPrescribedBlock={onStartPrescribedBlock}
          onOpenAnalysis={() => setActiveTab('analysis')}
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
    </PageFrame>
  );
};
