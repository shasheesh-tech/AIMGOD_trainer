import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Award,
  Globe,
  Layers,
  Medal,
  Play,
  Search,
  Sparkles,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import type { SessionResult, ShootingMode, TrainingCategory } from '../../types';
import { TRAINING_CATEGORIES, TRAINING_MODES, getCategoryDefinition, getModeDefinition } from '../../engine/modes';
import { isSessionRankedEligible } from '../../engine/ranked';
import { computeRatingFromSession, getProvisionalModeTiers, RATING_CONFIG_STATUS } from '../../engine/rating/thresholds';
import { computeSkillProfile, ratingToTierName } from '../../engine/rating/skillProfile';
import {
  ANALYTICS_CONFIG,
  getActiveScoringVersionForMode,
  TIER_LADDER_STOPS,
} from '../../config/analyticsConfig';
import {
  fetchDrillLeaderboard,
  fetchPlayerModePositions,
  GlobalDrillLeaderboardEntry,
  GlobalPlayerModePosition,
} from '../../services/trainingRepository';
import { PageFrame } from '../../components/ui/PageFrame';
import { InstrumentPanel } from '../../components/ui/InstrumentPanel';
import { BracketChip, SignalTone } from '../../components/ui/BracketChip';
import { Button } from '../../components/ui/Button';

interface LeaderboardScreenProps {
  history: SessionResult[];
  userName: string;
  onPlayMode: (mode: ShootingMode) => void;
  onViewResults: (session: SessionResult) => void;
}

type SortKey = 'default' | 'rating_desc' | 'score_desc' | 'acc_desc' | 'runs_desc';
type StatusFilter = 'all' | 'ranked' | 'unranked';

interface ModeStandingRow {
  modeId: ShootingMode;
  modeName: string;
  category: TrainingCategory;
  categoryLabel: string;
  difficultyLabel: string;
  isTracking: boolean;
  runsCount: number;
  bestSession: SessionResult | null;
  bestScore: number | null;
  bestRating: number;
  tier: string;
  bestAccuracy: number | null;
  observedMetricText: string;
  unit: 'hits/s' | '%';
  goldThreshold: number;
  masterThreshold: number;
  nextTierLabel: string | null;
  gapToNextText: string;
  vsGoldPct: number | null;
}

function tierTone(tier: string): SignalTone {
  switch (tier) {
    case 'Celestial':
    case 'Master':
    case 'Diamond':
      return 'cyan';
    case 'Platinum':
    case 'Gold':
      return 'ok';
    case 'Silver':
    case 'Bronze':
      return 'warn';
    default:
      return 'neutral';
  }
}

function categoryAccentText(cat: TrainingCategory): string {
  switch (cat) {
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

function categoryBarColor(cat: TrainingCategory): string {
  switch (cat) {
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

export const LeaderboardScreen: React.FC<LeaderboardScreenProps> = ({
  history,
  userName,
  onPlayMode,
  onViewResults,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<TrainingCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortKey>('default');
  const [selectedDrillBoard, setSelectedDrillBoard] = useState<ShootingMode>('gridshot');
  const [drillEntries, setDrillEntries] = useState<GlobalDrillLeaderboardEntry[]>([]);
  const [drillBoardAvailable, setDrillBoardAvailable] = useState<boolean>(true);
  const [loadingBoard, setLoadingBoard] = useState<boolean>(false);
  const [globalPositions, setGlobalPositions] = useState<
    Partial<Record<ShootingMode, GlobalPlayerModePosition>>
  >({});

  const validHistory = useMemo(() => history.filter((s) => !s.interrupted), [history]);
  const rankedHistory = useMemo(
    () =>
      validHistory.filter(
        (s) =>
          isSessionRankedEligible(s) &&
          (s.scoringVersion ?? 1) === getActiveScoringVersionForMode(s.config.mode)
      ),
    [validHistory]
  );
  const legacyRankedCount = useMemo(
    () =>
      validHistory.filter(
        (s) =>
          isSessionRankedEligible(s) &&
          (s.scoringVersion ?? 1) !== getActiveScoringVersionForMode(s.config.mode)
      ).length,
    [validHistory]
  );
  const unrankedCount = validHistory.length - rankedHistory.length;
  const skillProfile = useMemo(() => computeSkillProfile(rankedHistory), [rankedHistory]);

  useEffect(() => {
    let cancelled = false;
    void fetchPlayerModePositions().then((res) => {
      if (cancelled || !res.ok || !res.data) return;
      setGlobalPositions(res.data.positions);
    });
    return () => {
      cancelled = true;
    };
  }, [rankedHistory.length]);

  useEffect(() => {
    let cancelled = false;
    setLoadingBoard(true);
    void fetchDrillLeaderboard(selectedDrillBoard, 50).then((res) => {
      if (cancelled) return;
      setLoadingBoard(false);
      if (res.ok && res.data) {
        setDrillBoardAvailable(res.data.available);
        setDrillEntries(res.data.entries);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedDrillBoard, rankedHistory.length]);

  // Build standing row per shooting mode strictly from Ranked-Eligible runs (60s, Std, 120mm, uninterrupted)
  const allRows: ModeStandingRow[] = useMemo(() => {
    const grouped = new Map<ShootingMode, SessionResult[]>();
    for (const run of rankedHistory) {
      const m = run.config?.mode;
      if (!m) continue;
      const arr = grouped.get(m);
      if (arr) arr.push(run);
      else grouped.set(m, [run]);
    }

    return TRAINING_MODES.map((m) => {
      const catDef = getCategoryDefinition(m.category);
      const runs = grouped.get(m.id) ?? [];
      const bands = getProvisionalModeTiers(m.id, undefined, 'standard');
      const goldBand = bands.find((b) => b.tier === 'Gold') ?? bands[3];
      const masterBand = bands.find((b) => b.tier === 'Master') ?? bands[6];
      const unit = goldBand?.unit ?? (m.isTracking ? '%' : 'hits/s');

      let bestRating = 0;
      let bestTier = 'Unranked';
      let bestScore: number | null = null;
      let bestAcc: number | null = null;
      let bestSession: SessionResult | null = null;
      let bestObservedAdj = 0;

      for (const r of runs) {
        const computed = computeRatingFromSession(r);
        if (bestScore === null || r.score > bestScore) {
          bestScore = r.score;
        }
        if (bestAcc === null || r.accuracy > bestAcc) {
          bestAcc = r.accuracy;
        }
        if (!bestSession || computed.rating > bestRating || (computed.rating === bestRating && r.score > bestSession.score)) {
          bestRating = computed.rating;
          bestTier = computed.tier;
          bestSession = r;
          bestObservedAdj = computed.breakdown.adjustedValue;
        }
      }

      let nextTierLabel: string | null = null;
      let gapToNextText = 'Play 1 run to calibrate';
      if (bestSession) {
        const nextBand = bands.find((b) => b.thresholdValue > bestObservedAdj);
        if (nextBand) {
          nextTierLabel = nextBand.tier;
          const diff = nextBand.thresholdValue - bestObservedAdj;
          gapToNextText = `+${unit === '%' ? diff.toFixed(1) : diff.toFixed(2)} ${unit} to ${nextBand.tier}`;
        } else {
          nextTierLabel = 'MAX';
          gapToNextText = 'Celestial Ceiling Reached';
        }
      }

      const vsGoldPct =
        bestSession && goldBand && goldBand.thresholdValue > 0
          ? Math.round(((bestObservedAdj - goldBand.thresholdValue) / goldBand.thresholdValue) * 100)
          : null;

      const observedMetricText = bestSession
        ? unit === '%'
          ? `${bestObservedAdj.toFixed(1)}%`
          : `${bestObservedAdj.toFixed(2)}/s`
        : '---';

      return {
        modeId: m.id,
        modeName: m.name,
        category: m.category,
        categoryLabel: catDef.shortLabel,
        difficultyLabel: m.difficulty,
        isTracking: Boolean(m.isTracking),
        runsCount: runs.length,
        bestSession,
        bestScore,
        bestRating,
        tier: bestTier,
        bestAccuracy: bestAcc,
        observedMetricText,
        unit,
        goldThreshold: goldBand?.thresholdValue ?? 0,
        masterThreshold: masterBand?.thresholdValue ?? 0,
        nextTierLabel,
        gapToNextText,
        vsGoldPct,
      };
    });
  }, [rankedHistory]);

  // Category summaries comparing player's standing across all 5 categories
  const categoryStandings = useMemo(() => {
    return TRAINING_CATEGORIES.map((cat) => {
      const catRows = allRows.filter((r) => r.category === cat.id);
      const rankedRows = catRows.filter((r) => r.runsCount > 0);
      const scoreSum = rankedRows.reduce((acc, r) => acc + (r.bestScore ?? 0), 0);
      const avgRating =
        rankedRows.length > 0
          ? Math.round(rankedRows.reduce((acc, r) => acc + r.bestRating, 0) / rankedRows.length)
          : 0;
      const tier = avgRating > 0 ? ratingToTierName(avgRating) : 'Unranked';
      const bestModeRow =
        rankedRows.length > 0
          ? rankedRows.reduce((a, b) => (b.bestRating > a.bestRating ? b : a), rankedRows[0])
          : null;
      return {
        id: cat.id,
        label: cat.label,
        shortLabel: cat.shortLabel,
        totalModes: catRows.length,
        rankedModes: rankedRows.length,
        scoreSum,
        avgRating,
        tier,
        bestModeName: bestModeRow?.modeName ?? null,
      };
    });
  }, [allRows]);

  // Overall composite summary comparing player across all modes
  const overallStandings = useMemo(() => {
    const ranked = allRows.filter((r) => r.runsCount > 0);
    const cumulativePbScore = ranked.reduce((acc, r) => acc + (r.bestScore ?? 0), 0);
    const meanModeRating =
      ranked.length > 0
        ? Math.round(ranked.reduce((acc, r) => acc + r.bestRating, 0) / ranked.length)
        : 0;
    const compositeRating =
      skillProfile.hasEnoughDataForOverall && skillProfile.overallRating !== null
        ? skillProfile.overallRating
        : meanModeRating;
    const compositeTier =
      compositeRating > 0 ? ratingToTierName(compositeRating) : 'Unranked';
    const activeCategories = categoryStandings.filter((c) => c.rankedModes > 0).length;
    return {
      rankedModes: ranked.length,
      totalModes: allRows.length,
      activeCategories,
      cumulativePbScore,
      meanModeRating,
      compositeRating,
      compositeTier,
    };
  }, [allRows, categoryStandings, skillProfile]);

  // Filtered & sorted table rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allRows.filter((r) => {
      if (selectedCategory !== 'all' && r.category !== selectedCategory) return false;
      if (statusFilter === 'ranked' && r.runsCount === 0) return false;
      if (statusFilter === 'unranked' && r.runsCount > 0) return false;
      if (q && !r.modeName.toLowerCase().includes(q) && !r.categoryLabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (sortBy === 'default') return list;
    return [...list].sort((a, b) => {
      if (sortBy === 'rating_desc') return b.bestRating - a.bestRating || (b.bestScore ?? 0) - (a.bestScore ?? 0);
      if (sortBy === 'score_desc') return (b.bestScore ?? -1) - (a.bestScore ?? -1);
      if (sortBy === 'acc_desc') return (b.bestAccuracy ?? -1) - (a.bestAccuracy ?? -1);
      if (sortBy === 'runs_desc') return b.runsCount - a.runsCount;
      return 0;
    });
  }, [allRows, selectedCategory, statusFilter, searchQuery, sortBy]);

  return (
    <PageFrame tier="standard" className="space-y-5 animate-fade-in">
      {/* 1. OVERALL STANDING HERO */}
      <InstrumentPanel variant="hero" className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-lab-rule pb-4 lab-header-ruler">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <BracketChip tone="cyan" dot>
                {RATING_CONFIG_STATUS.label}
              </BracketChip>
              <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-lab-label">
                GLOBAL BENCHMARK MATRIX // {userName}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-bold uppercase tracking-wide text-lab-peak">
              Ranked Drill Leaderboards &amp; Skill Standings
            </h1>
            <p className="text-[13px] font-sans text-lab-label">
              Strict 60s Standard-Preset Ranked eligibility across all {allRows.length} drills (Gridshot FPS v{ANALYTICS_CONFIG.FPS_SCORING_VERSION}; fixed-camera drills v{ANALYTICS_CONFIG.SCORING_VERSION}; visual crosshair, target color, and theme remain Ranked-safe). Arcade Score, Skill Rating, and Leaderboard Position are shown separately.
              {unrankedCount > 0 && ` (${unrankedCount} Unranked runs remain accessible in History.)`}
              {legacyRankedCount > 0 && ` (${legacyRankedCount} prior v1/v2 runs are archived separately in History.)`}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-4 py-2.5 rounded-md console-well border border-console-cyan/35 text-right">
              <div className="text-[10px] font-mono uppercase tracking-wider text-lab-label">
                Overall Composite Tier
              </div>
              <div className="flex items-baseline justify-end gap-2 mt-0.5">
                <span className="font-display font-extrabold text-2xl text-console-cyan tabular-nums">
                  {overallStandings.compositeRating}
                </span>
                <span className="text-xs font-mono text-lab-label">/ 100</span>
                <BracketChip tone={tierTone(overallStandings.compositeTier)}>
                  {overallStandings.compositeTier}
                </BracketChip>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Summary Standing Readouts */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-md lab-surface-hairline">
            <div className="text-[11px] font-mono uppercase tracking-wider text-lab-label flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-console-cyan" />
              <span>Cumulative PB Score</span>
            </div>
            <div className="mt-1.5 font-display font-bold text-2xl text-lab-peak tabular-nums">
              {overallStandings.cumulativePbScore.toLocaleString()}
            </div>
            <div className="text-[11px] font-mono text-lab-label mt-0.5">
              Sum of best runs across played modes
            </div>
          </div>

          <div className="p-4 rounded-md lab-surface-hairline">
            <div className="text-[11px] font-mono uppercase tracking-wider text-lab-label flex items-center gap-1.5">
              <Medal className="w-3.5 h-3.5 text-console-cyan" />
              <span>Mean Mode Standing</span>
            </div>
            <div className="mt-1.5 font-display font-bold text-2xl text-console-cyan tabular-nums">
              {overallStandings.meanModeRating} <span className="text-xs font-mono text-lab-label">/ 100</span>
            </div>
            <div className="text-[11px] font-mono text-lab-label mt-0.5">
              {overallStandings.compositeTier} bracket average
            </div>
          </div>

          <div className="p-4 rounded-md lab-surface-hairline">
            <div className="text-[11px] font-mono uppercase tracking-wider text-lab-label flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-console-cyan" />
              <span>Modes Ranked</span>
            </div>
            <div className="mt-1.5 font-display font-bold text-2xl text-lab-peak tabular-nums">
              {overallStandings.rankedModes}{' '}
              <span className="text-xs font-mono text-lab-label">/ {overallStandings.totalModes}</span>
            </div>
            <div className="text-[11px] font-mono text-lab-label mt-0.5">
              {overallStandings.totalModes - overallStandings.rankedModes} unranked scenarios left
            </div>
          </div>

          <div className="p-4 rounded-md lab-surface-hairline">
            <div className="text-[11px] font-mono uppercase tracking-wider text-lab-label flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-console-cyan" />
              <span>Categories Active</span>
            </div>
            <div className="mt-1.5 font-display font-bold text-2xl text-lab-peak tabular-nums">
              {overallStandings.activeCategories} <span className="text-xs font-mono text-lab-label">/ 5</span>
            </div>
            <div className="text-[11px] font-mono text-lab-label mt-0.5">
              {rankedHistory.length} ranked &bull; {unrankedCount} unranked
            </div>
          </div>
        </div>

        {/* Tier Ladder Position Strip */}
        <div className="p-3.5 rounded-sm console-well space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider">
            <span className="text-lab-label flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-console-cyan" />
              <span>Benchmark Rank Ladder Position</span>
            </span>
            <span className="text-console-cyan tabular-nums">
              Overall Index: {overallStandings.compositeRating}/100 ({overallStandings.compositeTier})
            </span>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
            {TIER_LADDER_STOPS.map((stop) => {
              const reached = overallStandings.compositeRating >= stop.rating;
              const isCurrentTier = overallStandings.compositeTier === stop.tier;
              return (
                <div
                  key={stop.tier}
                  className={`px-2 py-1.5 rounded-sm border text-center transition-colors ${
                    isCurrentTier
                      ? 'bg-console-cyan/18 border-console-cyan text-lab-peak shadow-[0_0_12px_rgba(0,240,255,0.2)]'
                      : reached
                        ? 'bg-lab-chassis/85 border-lab-bevel text-lab-ink'
                        : 'bg-lab-void border-lab-rule text-lab-muted'
                  }`}
                >
                  <div className="text-[10px] font-mono uppercase font-semibold truncate">
                    {stop.tier}
                  </div>
                  <div className="text-[10px] font-mono tabular-nums opacity-80">{stop.rating}+</div>
                </div>
              );
            })}
          </div>
        </div>
      </InstrumentPanel>

      {/* 2. ALL 5 CATEGORIES STANDINGS COMPARISON */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {categoryStandings.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(active ? 'all' : cat.id)}
              aria-pressed={active}
              className={`group lock-on-card apple-hover cat-card-${cat.id} p-4 rounded-md text-left cursor-pointer space-y-3 console-focus ${
                active ? 'console-card-selected apple-tab-shiny' : 'console-card hover:border-lab-bevel'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`font-display font-bold text-xs uppercase tracking-wider ${categoryAccentText(cat.id)}`}>
                  {cat.label}
                </div>
                <BracketChip tone={tierTone(cat.tier)}>{cat.tier}</BracketChip>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] font-mono uppercase text-lab-label">Avg Standing</span>
                  <span className="font-display font-bold text-lg text-lab-peak tabular-nums">
                    {cat.avgRating} <span className="text-[11px] font-mono text-lab-label">/ 100</span>
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-lab-void border border-lab-rule overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${categoryBarColor(cat.id)}`}
                    style={{ width: `${Math.min(100, cat.avgRating)}%` }}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-lab-rule flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-lab-label">
                  {cat.rankedModes}/{cat.totalModes} Modes
                </span>
                <span className="text-lab-peak font-semibold">
                  {cat.scoreSum.toLocaleString()} pts
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* 3. PER-DRILL GLOBAL LEADERBOARD PANEL (SEPARATE ARCADE SCORE / SKILL RATING / POSITION) */}
      <InstrumentPanel variant="surface" className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-lab-rule bg-lab-recess/65 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-console-cyan flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              Global Drill Standings (60s Ranked Standard)
            </div>
            <h2 className="font-display font-bold text-base uppercase tracking-wide text-lab-peak mt-0.5">
              {getModeDefinition(selectedDrillBoard).name} Leaderboard
            </h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={selectedDrillBoard}
              onChange={(e) => setSelectedDrillBoard(e.target.value as ShootingMode)}
              aria-label="Select drill leaderboard"
              className="bg-lab-void border border-lab-rule focus:border-console-cyan rounded-sm px-3 py-1.5 text-xs font-mono text-lab-peak outline-none cursor-pointer"
            >
              {TRAINING_MODES.map((m) => (
                <option key={`lb-opt-${m.id}`} value={m.id}>
                  {m.name} ({getCategoryDefinition(m.category).shortLabel})
                </option>
              ))}
            </select>
            <Button
              variant="primary"
              size="sm"
              icon={<Play className="w-3 h-3 fill-current" />}
              onClick={() => onPlayMode(selectedDrillBoard)}
            >
              Play Ranked (60s)
            </Button>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {loadingBoard ? (
            <div className="text-xs font-mono text-lab-label py-6 text-center">
              Fetching global ranked standings...
            </div>
          ) : drillEntries.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-lab-rule text-[11px] font-mono uppercase tracking-wider text-lab-label">
                    <th className="py-2 pr-3">Leaderboard Rank</th>
                    <th className="py-2 px-3">Operative</th>
                    <th className="py-2 px-3">Best Arcade Score</th>
                    <th className="py-2 px-3">Skill Rating &amp; Tier</th>
                    <th className="py-2 pl-3 text-right">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-lab-rule/70 text-xs font-mono tabular-nums">
                  {drillEntries.map((entry) => (
                    <tr
                      key={`${entry.userId}-${entry.rankPosition}`}
                      className={entry.isCurrentUser ? 'bg-console-cyan/10' : 'hover:bg-lab-chassis/40'}
                    >
                      <td className="py-2.5 pr-3 font-bold text-console-cyan">
                        #{entry.rankPosition}{' '}
                        <span className="text-[10px] font-normal text-lab-label">
                          / {entry.totalPlayers}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-sans font-semibold text-lab-peak">
                        {entry.playerName}{' '}
                        {entry.isCurrentUser && (
                          <BracketChip tone="cyan">YOU</BracketChip>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-display font-bold text-lab-peak">
                        {entry.bestScore.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-2">
                          <span className="text-console-cyan font-semibold">
                            {entry.modeRating !== null ? `${Math.round(entry.modeRating)}/100` : '--'}
                          </span>
                          <BracketChip tone={tierTone(entry.modeTier)}>{entry.modeTier}</BracketChip>
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right text-signal-ok">
                        {entry.accuracy.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-4 rounded-sm console-well flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
              <div className="flex items-center gap-2 text-lab-ink">
                <Users className="w-4 h-4 text-console-cyan shrink-0" />
                <span>
                  {!drillBoardAvailable
                    ? 'Global leaderboard table ready locally — run Supabase migration 006_ranked_leaderboard.sql to enable cross-player standings.'
                    : `No ranked 60s Standard scores submitted for ${getModeDefinition(selectedDrillBoard).name} yet. Be first on the board!`}
                </span>
              </div>
              {(() => {
                const localRow = allRows.find((r) => r.modeId === selectedDrillBoard);
                if (!localRow || localRow.bestScore === null) return null;
                return (
                  <div className="flex items-center gap-2 shrink-0 text-[11px]">
                    <span className="text-lab-label">Your Local Ranked Best:</span>
                    <strong className="text-lab-peak">{localRow.bestScore.toLocaleString()}</strong>
                    <BracketChip tone={tierTone(localRow.tier)}>
                      {localRow.bestRating}/100 {localRow.tier}
                    </BracketChip>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </InstrumentPanel>

      {/* 4. FULL LEADERBOARD COMPARISON TABLE ACROSS CATEGORIES & MODES */}
      <InstrumentPanel variant="surface" className="overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-4 sm:p-5 border-b border-lab-rule bg-lab-recess/65 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`apple-hover px-2.5 py-1 rounded-sm text-[11px] font-mono uppercase border cursor-pointer ${
                selectedCategory === 'all'
                  ? 'apple-tab-shiny text-console-cyan font-semibold'
                  : 'bg-lab-void border-lab-rule text-lab-label hover:text-lab-peak'
              }`}
            >
              All Categories ({allRows.length})
            </button>
            {TRAINING_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`apple-hover px-2.5 py-1 rounded-sm text-[11px] font-mono uppercase border cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'apple-tab-shiny font-semibold text-lab-peak'
                    : 'bg-lab-void border-lab-rule text-lab-label hover:text-lab-peak'
                }`}
              >
                {cat.shortLabel}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <div className="inline-flex items-center rounded-sm bg-lab-void border border-lab-rule p-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'ranked', label: 'Ranked' },
                  { id: 'unranked', label: 'Unranked' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`px-2 py-1 rounded-sm text-[11px] font-mono uppercase cursor-pointer ${
                    statusFilter === st.id
                      ? 'bg-lab-chassis text-console-cyan font-semibold'
                      : 'text-lab-label hover:text-lab-peak'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Search Filter */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-lab-label absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search drill..."
                aria-label="Filter leaderboard modes"
                className="w-40 sm:w-48 bg-lab-void border border-lab-rule focus:border-console-cyan rounded-sm pl-8 pr-2.5 py-1 text-xs font-mono text-lab-peak placeholder-lab-muted outline-none"
              />
            </div>

            {/* Sort Selector */}
            <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-lab-label">
              <ArrowDownUp className="w-3.5 h-3.5 text-console-cyan" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                aria-label="Sort leaderboard rows"
                className="bg-lab-void border border-lab-rule focus:border-console-cyan rounded-sm px-2.5 py-1 text-xs font-mono text-lab-peak outline-none cursor-pointer"
              >
                <option value="default">Category Order</option>
                <option value="rating_desc">Standing (High to Low)</option>
                <option value="score_desc">Best Score (High to Low)</option>
                <option value="acc_desc">Accuracy (High to Low)</option>
                <option value="runs_desc">Most Played</option>
              </select>
            </label>
          </div>
        </div>

        {/* Comparison Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-lab-rule bg-[#0A0D12] text-[11px] font-mono uppercase tracking-wider text-lab-label">
                <th className="py-3 pl-5 pr-3 w-12">#</th>
                <th className="py-3 px-3">Mode &amp; Category</th>
                <th className="py-3 px-3">Arcade Score (PB)</th>
                <th className="py-3 px-3">Skill Rating &amp; Tier</th>
                <th className="py-3 px-3">Leaderboard Pos</th>
                <th className="py-3 px-3">Peak Output</th>
                <th className="py-3 px-3">Gold / Master</th>
                <th className="py-3 pl-3 pr-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-lab-rule/80 text-xs font-mono tabular-nums">
              {filteredRows.map((row, idx) => {
                const isRanked = row.runsCount > 0;
                return (
                  <tr
                    key={row.modeId}
                    className={`transition-colors hover:bg-lab-chassis/55 ${
                      isRanked ? 'bg-[#0B0F15]/40' : 'opacity-80'
                    }`}
                  >
                    <td className="py-3.5 pl-5 pr-3 text-lab-muted">{idx + 1}</td>

                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${categoryBarColor(row.category)}`} />
                        <div>
                          <div className="font-display font-bold text-xs uppercase tracking-wide text-lab-peak">
                            {row.modeName}
                          </div>
                          <div className="text-[11px] font-mono text-lab-label flex items-center gap-1.5">
                            <span className={categoryAccentText(row.category)}>{row.categoryLabel}</span>
                            <span>&middot;</span>
                            <span>{row.difficultyLabel}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      {row.bestScore !== null ? (
                        <div>
                          <span className="font-display font-bold text-sm text-lab-peak">
                            {row.bestScore.toLocaleString()}
                          </span>
                          <span className="block text-[10px] text-lab-label">
                            {row.runsCount} {row.runsCount === 1 ? 'run' : 'runs'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-lab-muted">---</span>
                      )}
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-16 space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className={isRanked ? 'text-console-cyan font-bold' : 'text-lab-muted'}>
                              {isRanked ? `${row.bestRating}` : '--'}
                            </span>
                            <span className="text-lab-muted text-[10px]">/100</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-lab-void border border-lab-rule overflow-hidden">
                            <div
                              className="h-full bg-console-cyan transition-all"
                              style={{ width: `${row.bestRating}%` }}
                            />
                          </div>
                        </div>
                        <BracketChip tone={tierTone(row.tier)}>{row.tier}</BracketChip>
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      {(() => {
                        const pos = globalPositions[row.modeId];
                        if (pos) {
                          return (
                            <div>
                              <span className="font-bold text-console-cyan">
                                #{pos.rankPosition} / {pos.totalPlayers}
                              </span>
                              <span className="block text-[10px] text-lab-label">
                                #1 {pos.topScore.toLocaleString()} pts
                              </span>
                            </div>
                          );
                        }
                        if (isRanked) {
                          return (
                            <div>
                              <span className="text-lab-ink">Ranked Local</span>
                              <span className="block text-[10px] text-lab-label">
                                {row.gapToNextText}
                              </span>
                            </div>
                          );
                        }
                        return <span className="text-lab-muted">No Ranked Run</span>;
                      })()}
                    </td>

                    <td className="py-3.5 px-3">
                      {isRanked ? (
                        <div>
                          <span className="text-lab-peak font-semibold">{row.observedMetricText}</span>
                          <span className="block text-[10px] text-lab-label">
                            {row.bestAccuracy !== null ? `${row.bestAccuracy.toFixed(1)}% peak acc` : ''}
                          </span>
                        </div>
                      ) : (
                        <span className="text-lab-muted">Uncalibrated</span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 text-[11px]">
                      <div className="text-amber-300">
                        Gold: {row.unit === '%' ? `${row.goldThreshold.toFixed(1)}%` : `${row.goldThreshold.toFixed(2)}/s`}
                      </div>
                      <div className="text-cyan-300">
                        Master: {row.unit === '%' ? `${row.masterThreshold.toFixed(1)}%` : `${row.masterThreshold.toFixed(2)}/s`}
                      </div>
                    </td>

                    <td className="py-3.5 pl-3 pr-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDrillBoard(row.modeId)}
                          className={`px-2 py-1 rounded-sm border text-[10px] uppercase cursor-pointer ${
                            selectedDrillBoard === row.modeId
                              ? 'bg-console-cyan/15 border-console-cyan text-console-cyan'
                              : 'bg-lab-void hover:bg-lab-chassis border-lab-rule text-lab-label hover:text-lab-peak'
                          }`}
                          title="View player standings for this drill"
                        >
                          Board
                        </button>
                        {row.bestSession && (
                          <button
                            type="button"
                            onClick={() => onViewResults(row.bestSession!)}
                            className="px-2 py-1 rounded-sm bg-lab-void hover:bg-lab-chassis border border-lab-rule hover:border-lab-bevel text-[10px] uppercase text-lab-ink hover:text-lab-peak cursor-pointer"
                            title="Inspect best session debrief & replay"
                          >
                            Debrief
                          </button>
                        )}
                        <Button
                          variant={isRanked ? 'secondary' : 'outline'}
                          size="sm"
                          icon={<Play className="w-3 h-3 fill-current" />}
                          onClick={() => onPlayMode(row.modeId)}
                        >
                          Play
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Summary Footer */}
        <div className="px-5 py-3.5 border-t border-lab-rule bg-[#090C11] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-lab-label">
          <span className="flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-console-cyan" />
            Showing {filteredRows.length} scenarios &middot;{' '}
            {filteredRows.filter((r) => r.runsCount > 0).length} ranked
          </span>
          <span className="tabular-nums text-lab-ink">
            Filtered Score Sum:{' '}
            <strong className="text-console-cyan">
              {filteredRows.reduce((s, r) => s + (r.bestScore ?? 0), 0).toLocaleString()}
            </strong>{' '}
            pts
          </span>
        </div>
      </InstrumentPanel>
    </PageFrame>
  );
};
