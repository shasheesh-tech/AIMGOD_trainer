import React, { useState } from 'react';
import {
  BaselineMetricKey,
  BaselineTrendPoint,
  MetricBaselineSummary,
} from '../../engine/baselines/computeBaselines';
import { TRAINING_CATEGORIES } from '../../engine/modes';
import type { SessionResult } from '../../types';
import { computeRatingFromSession } from '../../engine/rating/thresholds';

interface BaselineTrendChartSvgProps {
  points: BaselineTrendPoint[];
  metric: BaselineMetricKey;
  baseline: MetricBaselineSummary;
}

function pickMetricValue(pt: BaselineTrendPoint, metric: BaselineMetricKey): number | null {
  switch (metric) {
    case 'score':
      return pt.score;
    case 'rating':
      return pt.rating;
    case 'accuracy':
      return pt.accuracy;
    case 'hitsPerSec':
      return pt.hitsPerSec;
    case 'medianTtkMs':
      return pt.medianTtkMs;
  }
}

export const BaselineTrendChartSvg: React.FC<BaselineTrendChartSvgProps> = ({
  points,
  metric,
  baseline,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const validPts = points
    .map((pt) => ({ pt, val: pickMetricValue(pt, metric) }))
    .filter((item): item is { pt: BaselineTrendPoint; val: number } => item.val !== null);

  if (validPts.length < 2) {
    return (
      <div className="h-44 flex items-center justify-center text-xs font-mono text-lab-label border border-dashed border-lab-bevel rounded-md bg-console-well px-4 text-center">
        Complete at least 2 comparable non-interrupted runs for this config to plot a trend line.
      </div>
    );
  }

  const width = 620;
  const height = 204;
  const padL = 50;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const rawVals = validPts.map((v) => v.val);
  if (baseline.q1 !== null) rawVals.push(baseline.q1);
  if (baseline.q3 !== null) rawVals.push(baseline.q3);
  const rawMin = Math.min(...rawVals);
  const rawMax = Math.max(...rawVals);
  const margin = Math.max(1, (rawMax - rawMin) * 0.14);
  const minY = Math.max(0, rawMin - margin);
  const maxY = rawMax + margin;
  const spanY = maxY - minY || 1;

  const toX = (idx: number) =>
    padL + (validPts.length === 1 ? plotW / 2 : (idx / (validPts.length - 1)) * plotW);
  const toY = (v: number) => padT + plotH - ((v - minY) / spanY) * plotH;

  const polylinePts = validPts
    .map((item, i) => `${toX(i).toFixed(1)},${toY(item.val).toFixed(1)}`)
    .join(' ');

  const formatY = (v: number) => {
    if (metric === 'hitsPerSec') return v.toFixed(1);
    if (metric === 'accuracy') return `${Math.round(v)}%`;
    return Math.round(v).toLocaleString();
  };

  const formatPrecise = (v: number) => {
    if (metric === 'hitsPerSec') return `${v.toFixed(2)} /s`;
    if (metric === 'accuracy') return `${v.toFixed(1)}%`;
    if (metric === 'medianTtkMs') return `${Math.round(v)} ms`;
    return Math.round(v).toLocaleString();
  };

  const q1Y = baseline.q1 !== null ? toY(baseline.q1) : null;
  const q3Y = baseline.q3 !== null ? toY(baseline.q3) : null;
  const medY = baseline.median !== null ? toY(baseline.median) : null;
  const activeItem = hoveredIdx !== null ? validPts[hoveredIdx] ?? null : null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] font-mono text-lab-label min-h-[18px]">
        <span>
          {activeItem ? (
            <span className="text-lab-peak">
              {new Date(activeItem.pt.createdAt).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}{' '}
              &bull;{' '}
              <span className="text-console-cyan font-semibold tabular-nums">
                {formatPrecise(activeItem.val)}
              </span>
              {activeItem.pt.isPb ? ' • Personal Best' : ''}
            </span>
          ) : (
            'Hover or focus any session node to inspect run output'
          )}
        </span>
        <div className="hidden sm:flex items-center gap-3 text-[11px] font-mono text-lab-label">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2 rounded-xs bg-console-cyan/25 border border-console-cyan/40" />
            IQR Band
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 border-t border-dashed border-lab-label" />
            Median
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-console-cyan" />
            PB
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-52 select-none"
        role="img"
        aria-label="Rolling baseline trend chart"
      >
        {/* Horizontal reference grid */}
        {[0, 0.5, 1].map((frac) => {
          const val = minY + spanY * frac;
          const y = toY(val);
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#262626" strokeWidth={1} />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fill="#A3A3A3"
                fontSize={10}
                fontFamily="monospace"
              >
                {formatY(val)}
              </text>
            </g>
          );
        })}

        {/* Shaded IQR band (25th - 75th percentile) */}
        {q1Y !== null && q3Y !== null && (
          <rect
            x={padL}
            y={Math.min(q1Y, q3Y)}
            width={plotW}
            height={Math.max(2, Math.abs(q1Y - q3Y))}
            fill="#00F0FF"
            fillOpacity={0.08}
          />
        )}

        {/* Rolling Median Baseline */}
        {medY !== null && (
          <line
            x1={padL}
            y1={medY}
            x2={width - padR}
            y2={medY}
            stroke="#6B6B6B"
            strokeWidth={1.2}
            strokeDasharray="4 4"
          />
        )}

        {/* Trajectory Line */}
        <polyline
          fill="none"
          stroke="#D9D9D9"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePts}
        />

        {/* Interactive Data points */}
        {validPts.map((item, i) => {
          const cx = toX(i);
          const cy = toY(item.val);
          const isLast = i === validPts.length - 1;
          const isHovered = hoveredIdx === i;
          const dateLabel = new Date(item.pt.createdAt).toLocaleDateString();
          return (
            <g
              key={item.pt.sessionId}
              tabIndex={0}
              role="button"
              aria-label={`${dateLabel}: ${formatPrecise(item.val)}${item.pt.isPb ? ' (Personal Best)' : ''}`}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(i)}
              onBlur={() => setHoveredIdx(null)}
              className="cursor-pointer focus:outline-none"
            >
              {/* Invisible generous hit target for easy hover */}
              <circle cx={cx} cy={cy} r={12} fill="transparent" />
              {isHovered && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={7.5}
                  fill="none"
                  stroke="#00F0FF"
                  strokeWidth={1.5}
                  strokeOpacity={0.85}
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? 5 : item.pt.isPb || isLast ? 4.2 : 3}
                fill={item.pt.isPb ? '#00F0FF' : isLast ? '#FFFFFF' : '#D9D9D9'}
                stroke="#0B0B0B"
                strokeWidth={1.4}
              />
              {(i === 0 || i === validPts.length - 1) && (
                <text
                  x={cx}
                  y={height - 7}
                  textAnchor={i === 0 ? 'start' : 'end'}
                  fill="#A3A3A3"
                  fontSize={9.5}
                  fontFamily="monospace"
                >
                  {dateLabel}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

interface DisciplineSummaryBarsProps {
  sessions: SessionResult[];
}

const CATEGORY_BAR_STYLES: Record<
  string,
  { bar: string; title: string; badge: string }
> = {
  flick: { bar: 'bg-cyan-400', title: 'title-flick', badge: 'text-cyan-400' },
  tracking: { bar: 'bg-emerald-400', title: 'title-tracking', badge: 'text-emerald-400' },
  switching: { bar: 'bg-blue-400', title: 'title-switching', badge: 'text-blue-400' },
  reaction: { bar: 'bg-amber-400', title: 'title-reaction', badge: 'text-amber-400' },
  survival: { bar: 'bg-rose-400', title: 'title-survival', badge: 'text-rose-400' },
};

export const DisciplineSummaryBars: React.FC<DisciplineSummaryBarsProps> = ({ sessions }) => {
  const valid = sessions.filter((s) => !s.interrupted);
  const byCat = TRAINING_CATEGORIES.map((cat) => {
    const matches = valid.filter((s) => (s.category ?? 'flick') === cat.id);
    const bestRating =
      matches.length > 0
        ? Math.max(...matches.map((m) => computeRatingFromSession(m).rating))
        : 0;
    const avgAcc =
      matches.length > 0
        ? matches.reduce((sum, m) => sum + m.accuracy, 0) / matches.length
        : null;
    return {
      id: cat.id,
      label: cat.shortLabel,
      count: matches.length,
      bestRating: Math.round(bestRating),
      avgAcc,
    };
  });

  const maxCount = Math.max(1, ...byCat.map((c) => c.count));

  return (
    <div className="space-y-3">
      {byCat.map((c) => {
        const pct = Math.round((c.count / maxCount) * 100);
        const st = CATEGORY_BAR_STYLES[c.id] ?? CATEGORY_BAR_STYLES.flick;
        return (
          <div key={c.id} className="p-2.5 rounded-sm console-well space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className={`uppercase font-bold ${st.title}`}>{c.label}</span>
              <span className="text-lab-label tabular-nums flex items-center gap-2.5">
                <span>
                  {c.count} {c.count === 1 ? 'run' : 'runs'}
                </span>
                {c.avgAcc !== null && (
                  <span className="text-lab-ink">{c.avgAcc.toFixed(1)}% acc</span>
                )}
                {c.count > 0 && (
                  <span className={`font-semibold ${st.badge}`}>
                    Peak {c.bestRating}/100
                  </span>
                )}
              </span>
            </div>
            <div className="h-2 rounded-sm bg-lab-void border border-lab-rule overflow-hidden">
              <div
                style={{ width: `${c.count > 0 ? Math.max(6, pct) : 0}%` }}
                className={`h-full ${st.bar} opacity-85 transition-all duration-300`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
