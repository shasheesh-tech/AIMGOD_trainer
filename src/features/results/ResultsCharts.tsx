import React from 'react';
import { PaceBucket5s, QuadrantMissCounts } from '../../types';
import { SkillAxisId } from '../../config/analyticsConfig';
import { SkillProfileResult } from '../../engine/rating/skillProfile';

interface SparklineSvgProps {
  values: number[];
  width?: number;
  height?: number;
  accent?: boolean;
  label?: string;
}

export const SparklineSvg: React.FC<SparklineSvgProps> = ({
  values,
  width = 112,
  height = 28,
  accent = true,
  label = 'Trend sparkline',
}) => {
  if (values.length < 2) {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-label={label}
        className="overflow-visible opacity-45"
      >
        <line
          x1={2}
          y1={height / 2}
          x2={width - 2}
          y2={height / 2}
          stroke="#333333"
          strokeWidth={1.2}
          strokeDasharray="3 3"
        />
      </svg>
    );
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const padX = 4;
  const padY = 4;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = values.map((v, idx) => {
    const x = padX + (idx / (values.length - 1)) * innerW;
    const y = padY + innerH - ((v - min) / span) * innerH;
    return { x, y, v };
  });

  const points = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const last = coords[coords.length - 1];
  const stroke = accent ? '#22D3EE' : '#D9D9D9';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-label={label}
      className="overflow-visible"
    >
      <title>{label}</title>
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
      <circle cx={last.x} cy={last.y} r={2.5} fill={stroke} />
    </svg>
  );
};

interface PaceBarChart5sProps {
  buckets: PaceBucket5s[];
}

export const PaceBarChart5s: React.FC<PaceBarChart5sProps> = ({ buckets }) => {
  if (!buckets || buckets.length === 0) {
    return (
      <div className="h-36 flex items-center justify-center text-[11px] font-mono text-[#6B6B6B] border border-dashed border-[#262932] rounded">
        No timed pace buckets recorded for this run.
      </div>
    );
  }

  const width = 460;
  const height = 148;
  const padL = 32;
  const padR = 10;
  const padT = 14;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxHitsSec = Math.max(1, ...buckets.map((b) => b.hitsPerSec));
  const barGap = 4;
  const barW = Math.max(8, plotW / buckets.length - barGap);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-36 select-none"
      role="img"
      aria-label="5-second pace curve"
    >
      <title>Hits per second and accuracy across 5-second session splits</title>
      {[0.25, 0.5, 0.75, 1].map((frac) => {
        const y = padT + plotH * (1 - frac);
        return (
          <g key={frac}>
            <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1F222A" strokeWidth={1} />
            {frac === 0.5 || frac === 1 ? (
              <text
                x={padL - 5}
                y={y + 3}
                textAnchor="end"
                fill="#6B6B6B"
                fontSize={9}
                fontFamily="monospace"
              >
                {(maxHitsSec * frac).toFixed(1)}
              </text>
            ) : null}
          </g>
        );
      })}

      {buckets.map((b, i) => {
        const x = padL + i * (plotW / buckets.length) + barGap / 2;
        const barH = Math.max(2, (b.hitsPerSec / maxHitsSec) * plotH);
        const y = padT + plotH - barH;
        const isPeak = b.hitsPerSec === maxHitsSec && maxHitsSec > 0;
        const fill = isPeak ? '#22D3EE' : '#D9D9D9';
        const accText = b.accuracyPct !== null ? `${b.accuracyPct}% acc` : 'no shots';
        return (
          <g key={b.bucketIndex}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx={2}
              fill={fill}
              fillOpacity={isPeak ? 0.9 : 0.68}
            >
              <title>{`${b.startSec}-${b.endSec}s: ${b.hitsPerSec.toFixed(2)} hits/s (${b.hits}/${b.shots}, ${accText})`}</title>
            </rect>
            {(i === 0 || i === buckets.length - 1 || buckets.length <= 8 || i % 2 === 0) && (
              <text
                x={x + barW / 2}
                y={height - 6}
                textAnchor="middle"
                fill="#6B6B6B"
                fontSize={8.5}
                fontFamily="monospace"
              >
                {b.endSec}s
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

interface SkillRadar6AxisProps {
  profile: SkillProfileResult;
  modeHighlightAxes?: Partial<Record<SkillAxisId, number>>;
}

export const SkillRadar6Axis: React.FC<SkillRadar6AxisProps> = ({ profile, modeHighlightAxes }) => {
  const size = 248;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 76;
  const axesList = profile.axes;

  const pointAt = (axisIndex: number, pct0to100: number) => {
    const angle = (-Math.PI / 2) + (axisIndex * 2 * Math.PI) / axesList.length;
    const r = (Math.min(100, Math.max(0, pct0to100)) / 100) * maxR;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
      lx: cx + Math.cos(angle) * (maxR + 22),
      ly: cy + Math.sin(angle) * (maxR + 22),
    };
  };

  const baselinePoints = axesList
    .map((axisItem, idx) => {
      const val = axisItem.hasData ? axisItem.rating : 0;
      const pt = pointAt(idx, val);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  const focusPoints = modeHighlightAxes
    ? axesList
        .map((axisItem, idx) => {
          const w = modeHighlightAxes[axisItem.axis] ?? 0;
          const base = axisItem.hasData ? axisItem.rating : 40;
          const val = w > 0 ? Math.min(100, Math.max(base, Math.round(w * 100))) : base * 0.65;
          const pt = pointAt(idx, val);
          return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
        })
        .join(' ')
    : null;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-full max-w-[248px] mx-auto select-none"
      role="img"
      aria-label="6-axis skill radar"
    >
      <title>Six-axis personal aim profile (14-day rolling window)</title>
      {[25, 50, 75, 100].map((ring) => {
        const pts = axesList
          .map((_, i) => {
            const p = pointAt(i, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        return (
          <polygon
            key={ring}
            points={pts}
            fill="none"
            stroke="#22252D"
            strokeWidth={ring === 100 ? 1.2 : 0.8}
          />
        );
      })}

      {axesList.map((axisItem, i) => {
        const edge = pointAt(i, 100);
        return (
          <g key={axisItem.axis}>
            <line x1={cx} y1={cy} x2={edge.x} y2={edge.y} stroke="#262932" strokeWidth={0.9} />
            <text
              x={edge.lx}
              y={edge.ly + 3}
              textAnchor="middle"
              fill={axisItem.hasData ? '#D9D9D9' : '#6B6B6B'}
              fontSize={9}
              fontFamily="monospace"
            >
              {axisItem.short}
            </text>
          </g>
        );
      })}

      {focusPoints && (
        <polygon
          points={focusPoints}
          fill="#D9D9D9"
          fillOpacity={0.07}
          stroke="#6B6B6B"
          strokeWidth={1}
          strokeDasharray="3 3"
        />
      )}

      <polygon
        points={baselinePoints}
        fill="#22D3EE"
        fillOpacity={0.18}
        stroke="#22D3EE"
        strokeWidth={1.8}
      />

      {axesList.map((axisItem, i) => {
        if (!axisItem.hasData) return null;
        const pt = pointAt(i, axisItem.rating);
        return (
          <circle key={axisItem.axis} cx={pt.x} cy={pt.y} r={3} fill="#22D3EE">
            <title>{`${axisItem.label}: ${axisItem.rating.toFixed(1)}/100 (${axisItem.contributingModes} modes)`}</title>
          </circle>
        );
      })}
    </svg>
  );
};

interface ArenaHeatmapScatterProps {
  shotPoints: { x: number; y: number; hit: boolean; offsetPct?: number }[];
  missesByQuadrant?: QuadrantMissCounts;
}

export const ArenaHeatmapScatter: React.FC<ArenaHeatmapScatterProps> = ({
  shotPoints,
  missesByQuadrant,
}) => {
  const w = 320;
  const h = 190;
  const cx = w / 2;
  const cy = h / 2;

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-44 rounded bg-[#07080B] border border-[#262932]"
        role="img"
        aria-label="Shot dispersion spatial map"
      >
        <title>Shot positions plotted in normalized screen coordinates (-1 to +1)</title>
        {/* Quadrant dividers */}
        <line x1={cx} y1={8} x2={cx} y2={h - 8} stroke="#1E2129" strokeWidth={1} />
        <line x1={8} y1={cy} x2={w - 8} y2={cy} stroke="#1E2129" strokeWidth={1} />
        <rect x={16} y={14} width={w - 32} height={h - 28} fill="none" stroke="#1A1D24" strokeDasharray="3 3" />

        {/* Quadrant miss counters */}
        {missesByQuadrant && (
          <>
            <text x={14} y={22} fill="#6B6B6B" fontSize={8.5} fontFamily="monospace">
              TL {missesByQuadrant.tl} miss
            </text>
            <text x={w - 14} y={22} textAnchor="end" fill="#6B6B6B" fontSize={8.5} fontFamily="monospace">
              TR {missesByQuadrant.tr} miss
            </text>
            <text x={14} y={h - 10} fill="#6B6B6B" fontSize={8.5} fontFamily="monospace">
              BL {missesByQuadrant.bl} miss
            </text>
            <text x={w - 14} y={h - 10} textAnchor="end" fill="#6B6B6B" fontSize={8.5} fontFamily="monospace">
              BR {missesByQuadrant.br} miss
            </text>
          </>
        )}

        {shotPoints.slice(0, 260).map((s, idx) => {
          const px = cx + Math.max(-0.95, Math.min(0.95, s.x)) * (w * 0.44);
          const py = cy - Math.max(-0.95, Math.min(0.95, s.y)) * (h * 0.42);
          return s.hit ? (
            <circle
              key={idx}
              cx={px}
              cy={py}
              r={2.8}
              fill="#22D3EE"
              fillOpacity={0.78}
            >
              <title>{`Hit (${s.x.toFixed(2)}, ${s.y.toFixed(2)})${s.offsetPct !== undefined ? ` • ${s.offsetPct.toFixed(0)}% radius` : ''}`}</title>
            </circle>
          ) : (
            <g key={idx}>
              <line x1={px - 2.4} y1={py - 2.4} x2={px + 2.4} y2={py + 2.4} stroke="#F43F5E" strokeWidth={1.3} />
              <line x1={px + 2.4} y1={py - 2.4} x2={px - 2.4} y2={py + 2.4} stroke="#F43F5E" strokeWidth={1.3} />
              <title>{`Miss (${s.x.toFixed(2)}, ${s.y.toFixed(2)})`}</title>
            </g>
          );
        })}
      </svg>
      <div className="flex items-center justify-between text-[10px] font-mono text-[#6B6B6B]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2 h-2 rounded-full bg-[#22D3EE]" /> Hit ({shotPoints.filter((s) => s.hit).length})
        </span>
        <span className="flex items-center gap-1.5">
          <span className="text-[#F43F5E] font-bold">×</span> Miss ({shotPoints.filter((s) => !s.hit).length})
        </span>
      </div>
    </div>
  );
};

interface TtkHistogramSvgProps {
  ttksMs: number[];
  medianMs: number | null;
}

export const TtkHistogramSvg: React.FC<TtkHistogramSvgProps> = ({ ttksMs, medianMs }) => {
  if (ttksMs.length < 3) {
    return (
      <div className="h-36 flex items-center justify-center text-[11px] font-mono text-[#6B6B6B] border border-dashed border-[#262932] rounded">
        Need at least 3 timed kills to build a TTK distribution.
      </div>
    );
  }

  const binCount = 8;
  const minT = Math.min(...ttksMs);
  const maxT = Math.max(minT + 40, ...ttksMs);
  const binSize = (maxT - minT) / binCount;
  const bins = new Array<number>(binCount).fill(0);
  for (const t of ttksMs) {
    const idx = Math.min(binCount - 1, Math.floor((t - minT) / binSize));
    bins[idx] += 1;
  }
  const maxBin = Math.max(1, ...bins);

  const w = 320;
  const h = 140;
  const padL = 22;
  const padR = 10;
  const padT = 14;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const barW = plotW / binCount - 4;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-36" role="img" aria-label="Time to kill histogram">
      <title>Time-to-kill millisecond distribution</title>
      {bins.map((count, i) => {
        const x = padL + i * (plotW / binCount) + 2;
        const bh = Math.max(2, (count / maxBin) * plotH);
        const y = padT + plotH - bh;
        const low = Math.round(minT + i * binSize);
        const high = Math.round(low + binSize);
        const containsMedian = medianMs !== null && medianMs >= low && medianMs <= high + 1;
        return (
          <g key={i}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={bh}
              rx={2}
              fill={containsMedian ? '#22D3EE' : '#D9D9D9'}
              fillOpacity={containsMedian ? 0.9 : 0.55}
            >
              <title>{`${low}-${high}ms: ${count} hits`}</title>
            </rect>
            {(i === 0 || i === Math.floor(binCount / 2) || i === binCount - 1) && (
              <text
                x={x + barW / 2}
                y={h - 6}
                textAnchor="middle"
                fill="#6B6B6B"
                fontSize={8.5}
                fontFamily="monospace"
              >
                {low}ms
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

interface TrackingErrorTraceSvgProps {
  trace: { tSec: number; aligned: boolean; errorNdc: number }[];
}

export const TrackingErrorTraceSvg: React.FC<TrackingErrorTraceSvgProps> = ({ trace }) => {
  if (!trace || trace.length < 4) {
    return (
      <div className="h-32 flex items-center justify-center text-[11px] font-mono text-[#6B6B6B] border border-dashed border-[#262932] rounded">
        Tracking alignment trace available for tracking modes.
      </div>
    );
  }

  const w = 440;
  const h = 116;
  const padX = 12;
  const padY = 12;
  const maxErr = Math.max(0.15, ...trace.map((t) => t.errorNdc));
  const maxT = trace[trace.length - 1].tSec || 1;

  const points = trace
    .map((pt) => {
      const x = padX + (pt.tSec / maxT) * (w - padX * 2);
      const y = h - padY - (pt.errorNdc / maxErr) * (h - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28" role="img" aria-label="Tracking error timeline">
      <title>Crosshair error distance (NDC) over session duration</title>
      <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="#22252D" strokeWidth={1} />
      <polyline fill="none" stroke="#22D3EE" strokeWidth={1.6} points={points} />
    </svg>
  );
};

interface OverflickBarProps {
  overflickPct: number | null;
  underflickPct: number | null;
}

export const OverflickUnderflickBar: React.FC<OverflickBarProps> = ({
  overflickPct,
  underflickPct,
}) => {
  if (overflickPct === null || underflickPct === null) {
    return (
      <div className="text-[11px] font-mono text-[#6B6B6B]">
        Insufficient flick samples to classify overshoot vs undershoot.
      </div>
    );
  }

  const over = Math.min(100, Math.max(0, overflickPct));
  const under = Math.min(100 - over, Math.max(0, underflickPct));
  const clean = Math.max(0, Number((100 - over - under).toFixed(1)));

  return (
    <div className="space-y-2">
      <div className="h-3 w-full rounded bg-[#14161C] overflow-hidden flex border border-[#262932]">
        <div
          style={{ width: `${clean}%` }}
          className="bg-[#22D3EE] h-full"
          title={`Direct / Clean: ${clean}%`}
        />
        <div
          style={{ width: `${over}%` }}
          className="bg-[#D9D9D9] h-full"
          title={`Overflick: ${over}%`}
        />
        <div
          style={{ width: `${under}%` }}
          className="bg-[#6B6B6B] h-full"
          title={`Underflick: ${under}%`}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#9FA4AE]">
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-sm bg-[#22D3EE]" /> Direct {clean.toFixed(0)}%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-sm bg-[#D9D9D9]" /> Overflick {over.toFixed(1)}%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-sm bg-[#6B6B6B]" /> Underflick {under.toFixed(1)}%
        </span>
      </div>
    </div>
  );
};
