import React from 'react';
import { History, Calendar, Play, Crosshair, Cloud, HardDrive, Trash2, ChevronDown, Filter } from 'lucide-react';
import { SessionResult, ShootingMode, TrainingCategory, TrainingSummary } from '../../types';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import {
  getModeDefinition,
  getCategoryDefinition,
  TRAINING_CATEGORIES,
  TRAINING_MODES,
  getModesByCategory,
} from '../../engine/modes';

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
  onStartNewSession: () => void;
}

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
  onStartNewSession,
}) => {
  // For guest local sessions, apply client-side filtering; cloud users already query filtered rows from Postgres
  const visibleHistory = isCloudUser
    ? history
    : history.filter((item) => {
        const modeDef = getModeDefinition(item.config?.mode ?? 'static_practice');
        const cat = item.category ?? modeDef.category;
        if (categoryFilter !== 'all' && cat !== categoryFilter) return false;
        if (modeFilter !== 'all' && item.config?.mode !== modeFilter) return false;
        return true;
      });

  const displayTotal = isCloudUser ? (totalCount ?? visibleHistory.length) : visibleHistory.length;
  const availableModes =
    categoryFilter === 'all' ? TRAINING_MODES : getModesByCategory(categoryFilter);
  const hasActiveFilter = categoryFilter !== 'all' || modeFilter !== 'all';

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#35383E]/70">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="cyan">{isCloudUser ? 'CLOUD ARCHIVE' : 'LOCAL SANDBOX'}</Badge>
            <span className="text-xs font-mono text-[#9FA4AE]">
              {isCloudUser ? 'SUPABASE RLS ARCHIVE' : 'BROWSER SESSION LOG'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold uppercase tracking-wide mt-1 title-cyan-chrome">
            Session History
          </h1>
          <p className="text-xs text-[#9FA4AE]">
            Performance records across all 5 aim-training disciplines.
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
          <div className="p-3.5 rounded-lg bg-[#0a0b0e]/65 border border-[#35383E]/75">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE]">
              Recorded Sessions ({summary.window_days}d)
            </div>
            <div className="text-2xl font-display font-bold text-[#E4E2E3] mt-0.5 tabular-nums">
              {summary.total_sessions}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-[#0a0b0e]/65 border border-[#35383E]/75">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE]">
              Overall Accuracy
            </div>
            <div className="text-2xl font-display font-bold text-console-cyan mt-0.5 tabular-nums">
              {summary.overall_avg_accuracy !== null ? `${summary.overall_avg_accuracy}%` : '---'}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-[#0a0b0e]/65 border border-[#35383E]/75">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE]">
              Mean Reaction Speed
            </div>
            <div className="text-2xl font-display font-bold text-[#E4E2E3] mt-0.5 tabular-nums">
              {summary.overall_avg_reaction_ms !== null ? `${summary.overall_avg_reaction_ms}ms` : '---'}
            </div>
          </div>
        </div>
      )}

      {/* Discipline & Mode Filters */}
      {(onChangeCategoryFilter || onChangeModeFilter) && (
        <div className="p-3 rounded-lg bg-[#0a0b0e]/65 border border-[#35383E]/75 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE] mr-1">
              <Filter className="w-3.5 h-3.5 text-console-cyan" />
              Filter:
            </span>
            <button
              type="button"
              onClick={() => onChangeCategoryFilter?.('all')}
              className={`px-2.5 py-1 rounded text-[11px] font-mono uppercase cursor-pointer border transition-colors ${
                categoryFilter === 'all'
                  ? 'bg-console-panel border-console-cyan/60 text-console-cyan'
                  : 'bg-[#0B0B0B] border-[#35383E] text-[#9FA4AE] hover:text-[#E4E2E3]'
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
                      ? 'bg-console-panel border-console-cyan/60 text-console-cyan'
                      : 'bg-[#0B0B0B] border-[#35383E] text-[#9FA4AE] hover:text-[#E4E2E3]'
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
              className="bg-[#0B0B0B] border border-[#35383E] focus:border-console-cyan rounded px-2.5 py-1.5 text-xs font-mono text-[#E4E2E3] outline-none cursor-pointer"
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
                className="text-[11px] font-mono text-console-cyan hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      )}

      {/* Loading / History Table / Empty State */}
      {isLoading ? (
        <Card className="text-center py-14 px-6">
          <div className="w-8 h-8 rounded-full border-2 border-console-cyan/30 border-t-console-cyan animate-spin mx-auto mb-3" />
          <p className="text-xs font-mono text-[#9FA4AE]">
            Loading paginated training records from Supabase...
          </p>
        </Card>
      ) : visibleHistory.length === 0 ? (
        <Card className="text-center py-16 px-6">
          <div className="max-w-md mx-auto space-y-4">
            <div className="w-16 h-16 rounded-lg bg-[#050608]/70 border border-[#35383E] flex items-center justify-center mx-auto text-console-cyan shadow-[0_0_20px_rgba(0,240,255,0.14)]">
              <Crosshair className="w-8 h-8 symbol-active-float" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-display font-extrabold uppercase title-chrome">
                {hasActiveFilter ? 'No Matching Sessions' : 'No Practice Records Yet'}
              </h3>
              <p className="text-xs text-[#9FA4AE]">
                {hasActiveFilter
                  ? 'No recorded drills match the active category or mode filter.'
                  : 'Complete a session in the 3D training arena to start logging your accuracy, reaction times, and scores.'}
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
                  <th className="py-3 px-4">Mode & Category</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4 text-right">Accuracy</th>
                  <th className="py-3 px-4 text-center">Hits / Miss</th>
                  <th className="py-3 px-4 text-right">Key Metric</th>
                  <th className="py-3 px-4 text-right">Storage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#35383E]/55 text-[#E4E2E3]">
                {visibleHistory.map((item) => {
                  const dateStr = new Date(item.createdAt).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  });

                  const modeDef = getModeDefinition(item.config?.mode ?? 'static_practice');
                  const catDef = getCategoryDefinition(item.category ?? modeDef.category);
                  const metrics = item.modeMetrics ?? {};

                  let keyMetric = item.avgReactionTimeMs > 0 ? `${item.avgReactionTimeMs}ms` : '---';
                  if (modeDef.isTracking && metrics.trackingTimeSec !== undefined) {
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
                      <td className="py-3.5 px-4 flex items-center gap-2 text-[#9FA4AE]">
                        <Calendar className="w-3.5 h-3.5 text-[#BEC7D7]" />
                        <span>{dateStr}</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-display font-semibold uppercase text-[#E4E2E3]">
                            {modeDef.name}
                          </span>
                          {item.difficulty && item.difficulty !== 'standard' && (
                            <span className="px-1 py-0.2 rounded bg-console-base border border-console-cyan/40 text-[9px] font-mono uppercase text-console-cyan">
                              {item.difficulty}
                            </span>
                          )}
                          {item.isBenchmark && (
                            <span className="px-1 py-0.2 rounded bg-console-base border border-brand-amber/40 text-[9px] font-mono uppercase text-brand-amber">
                              BENCH
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#9FA4AE]">
                          {catDef.shortLabel} &bull; {item.config.duration}s &bull; {item.config.targetShape} ({item.config.targetSize})
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-[#E4E2E3] text-sm">
                        {item.score.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <span
                          className={`font-bold ${
                            item.accuracy >= 88
                              ? 'text-brand-emerald'
                              : item.accuracy >= 70
                              ? 'text-brand-amber'
                              : 'text-brand-rose'
                          }`}
                        >
                          {item.accuracy}%
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="text-brand-emerald">{item.hits}</span> /{' '}
                        <span className="text-brand-rose">{item.misses}</span>
                      </td>
                      <td className="py-3.5 px-4 text-right text-[#BEC7D7] font-bold">
                        {keyMetric}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {item.syncStatus === 'synced' ? (
                            <span
                              title="Stored in Supabase Cloud"
                              className="inline-flex items-center gap-1 text-[10px] text-brand-emerald"
                            >
                              <Cloud className="w-3.5 h-3.5" />
                              <span>Cloud</span>
                            </span>
                          ) : (
                            <span
                              title="Guest browser storage"
                              className="inline-flex items-center gap-1 text-[10px] text-[#9FA4AE]"
                            >
                              <HardDrive className="w-3.5 h-3.5" />
                              <span>Local</span>
                            </span>
                          )}
                          {isCloudUser && item.syncStatus === 'synced' && onDeleteSession && (
                            <button
                              type="button"
                              onClick={() => onDeleteSession(item.id)}
                              title="Delete session record"
                              className="p-1 rounded text-[#9FA4AE] hover:text-brand-rose hover:bg-brand-rose/10 transition-colors cursor-pointer"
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
    </div>
  );
};
