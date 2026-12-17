import React from 'react';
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
  const validPts = points
    .map((pt) => ({ pt, val: pickMetricValue(pt, metric) }))
    .filter((item): item is { pt: BaselineTrendPoint; val: number } => item.val !== null);

  if (validPts.length < 2) {
    return (
      <div className="h-44 flex items-center justify-center text-xs font-mono text-[#6B6B6B] border border-dashed border-[#262932] rounded bg-[#07080B]">
        Complete at least 2 comparable non-interrupted runs for this config to plot a trend line.
      </div>
    );
  }

  const width = 560;
  const height = 188;
  const padL = 46;
  const padR = 16;
  const padT = 18;
  const padB = 26;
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

  const q1Y = baseline.q1 !== null ? toY(baseline.q1) : null;
  const q3Y = baseline.q3 !== null ? toY(baseline.q3) : null;
  const medY = baseline.median !== null ? toY(baseline.median) : null;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-48 select-none"
      role="img"
      aria-label="Rolling baseline trend chart"
    >
      <title>Comparable session trajectory with median and IQR confidence band</title>

      {/* Horizontal reference grid */}
      {[0, 0.5, 1].map((frac) => {
        const val = minY + spanY * frac;
        const y = toY(val);
        return (
          <g key={frac}>
            <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1D2028" strokeWidth={1} />
            <text
              x={padL - 6}
              y={y + 3}
              textAnchor="end"
              fill="#6B6B6B"
              fontSize={9}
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
          fill="#22D3EE"
          fillOpacity={0.07}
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
          strokeWidth={1.1}
          strokeDasharray="4 4"
        />
      )}

      {/* Trajectory Line */}
      <polyline
        fill="none"
        stroke="#D9D9D9"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polylinePts}
      />

      {/* Data points */}
      {validPts.map((item, i) => {
        const cx = toX(i);
        const cy = toY(item.val);
        const isLast = i === validPts.length - 1;
        const dateLabel = new Date(item.pt.createdAt).toLocaleDateString();
        return (
          <g key={item.pt.sessionId}>
            <circle
              cx={cx}
              cy={cy}
              r={item.pt.isPb || isLast ? 4 : 2.8}
              fill={item.pt.isPb ? '#22D3EE' : isLast ? '#FFFFFF' : '#D9D9D9'}
              stroke="#0B0B0B"
              strokeWidth={1.2}
            >
              <title>{`${dateLabel}: ${formatY(item.val)}${item.pt.isPb ? ' (PB)' : ''}`}</title>
            </circle>
            {(i === 0 || i === validPts.length - 1) && (
              <text
                x={cx}
                y={height - 6}
                textAnchor={i === 0 ? 'start' : 'end'}
                fill="#6B6B6B"
                fontSize={8.5}
                fontFamily="monospace"
              >
                {dateLabel}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

interface DisciplineSummaryBarsProps {
  sessions: SessionResult[];
}

export const DisciplineSummaryBars: React.FC<DisciplineSummaryBarsProps> = ({ sessions }) => {
  const valid = sessions.filter((s) => !s.interrupted);
  const byCat = TRAINING_CATEGORIES.map((cat) => {
    const matches = valid.filter((s) => (s.category ?? 'flick') === cat.id);
    const bestRating =
      matches.length > 0
        ? Math.max(...matches.map((m) => computeRatingFromSession(m).rating))
        : 0;
    return {
      id: cat.id,
      label: cat.shortLabel,
      count: matches.length,
      bestRating: Math.round(bestRating),
    };
  });

  const maxCount = Math.max(1, ...byCat.map((c) => c.count));

  return (
    <div className="space-y-2.5">
      {byCat.map((c) => {
        const pct = Math.round((c.count / maxCount) * 100);
        return (
          <div key={c.id} className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-[#D9D9D9] uppercase">{c.label}</span>
              <span className="text-[#9FA4AE]">
                {c.count} runs{' '}
                {c.count > 0 && (
                  <span className="text-[#22D3EE] ml-1.5">Peak {c.bestRating}/100</span>
                )}
              </span>
            </div>
            <div className="h-2 rounded bg-[#14161B] border border-[#22252D] overflow-hidden">
              <div
                style={{ width: `${c.count > 0 ? Math.max(6, pct) : 0}%` }}
                className="h-full bg-[#22D3EE]/80 transition-all duration-300"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
