import React from 'react';
import { History, Calendar, Play, Crosshair } from 'lucide-react';
import { SessionResult } from '../../types';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { getModeDefinition, getCategoryDefinition } from '../../engine/modes';

interface HistoryScreenProps {
  history: SessionResult[];
  onStartNewSession: () => void;
}

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  history,
  onStartNewSession,
}) => {
  return (
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#35383E]/70">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="cyan">ARCHIVE</Badge>
            <span className="text-xs font-mono text-[#9FA4AE]">PRACTICE RECORD LOG</span>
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

      {/* History Table or Empty State */}
      {history.length === 0 ? (
        <Card className="text-center py-16 px-6">
          <div className="max-w-md mx-auto space-y-4">
            <div className="w-16 h-16 rounded-lg bg-[#050608]/70 border border-[#35383E] flex items-center justify-center mx-auto text-console-cyan shadow-[0_0_20px_rgba(0,240,255,0.14)]">
              <Crosshair className="w-8 h-8 symbol-active-float" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-display font-extrabold uppercase title-chrome">
                No Practice Records Yet
              </h3>
              <p className="text-xs text-[#9FA4AE]">
                Complete a session in the 3D training arena to start logging your accuracy, reaction times, and scores.
              </p>
            </div>
            <Button
              variant="primary"
              size="md"
              icon={<Play className="w-4 h-4 fill-current" />}
              onClick={onStartNewSession}
            >
              Start First Session
            </Button>
          </div>
        </Card>
      ) : (
        <Card
          title="Recorded Practice Sessions"
          subtitle={`${history.length} completed session${history.length === 1 ? '' : 's'}`}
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
                </tr>
              </thead>
              <tbody className="divide-y divide-[#35383E]/55 text-[#E4E2E3]">
                {history.map((item) => {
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
                        <div className="font-display font-semibold uppercase text-[#E4E2E3]">
                          {modeDef.name}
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
