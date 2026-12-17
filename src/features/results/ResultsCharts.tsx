import React, { useState } from 'react';
import { PaceBucket5s, QuadrantMissCounts } from '../../types';
import { SkillAxisId } from '../../config/analyticsConfig';
import { SkillProfileResult } from '../../engine/rating/skillProfile';

interface ModeRatingGaugeProps {
  rating: number;
  tier: string;
  size?: number;
}

/**
 * Calibrated semicircular optical arc gauge (0-100) for Mode Rating display.
 */
export const ModeRatingGauge: React.FC<ModeRatingGaugeProps> = ({
  rating,
  tier,
  size = 148,
}) => {
  const clamped = Math.max(0, Math.min(100, rating));
  const cx = 74;
  const cy = 68;
  const r = 52;
  const startAngle = Math.PI;
  const totalSweep = Math.PI;
  const endAngle = startAngle + (clamped / 100) * totalSweep;

  const arcPoint = (angle: number, radius = r) => ({
    x: cx + Math.cos(angle) * radius,
    y: cy + Math.sin(angle) * radius,
  });

  const startPt = arcPoint(startAngle);
  const trackEndPt = arcPoint(Math.PI * 2);
  const valEndPt = arcPoint(endAngle);

  const trackPath = `M ${startPt.x.toFixed(1)} ${startPt.y.toFixed(1)} A ${r} ${r} 0 0 1 ${trackEndPt.x.toFixed(1)} ${trackEndPt.y.toFixed(1)}`;
  const valPath =
    clamped > 0
      ? `M ${startPt.x.toFixed(1)} ${startPt.y.toFixed(1)} A ${r} ${r} 0 0 1 ${valEndPt.x.toFixed(1)} ${valEndPt.y.toFixed(1)}`
      : '';

  return (
    <svg
      width={size}
      height={Math.round(size * 0.6)}
      viewBox="0 0 148 88"
      className="select-none shrink-0"
      role="img"
      aria-label={`Mode rating ${clamped} out of 100, tier ${tier}`}
    >
      {/* Perimeter calibration ticks at 0, 25, 50, 75, 100 */}
      {[0, 25, 50, 75, 100].map((tick) => {
        const ang = Math.PI + (tick / 100) * Math.PI;
        const pIn = arcPoint(ang, r - 8);
        const pOut = arcPoint(ang, r - 3);
        return (
          <line
            key={tick}
            x1={pIn.x.toFixed(1)}
            y1={pIn.y.toFixed(1)}
            x2={pOut.x.toFixed(1)}
            y2={pOut.y.toFixed(1)}
            stroke="#333333"
            strokeWidth={1.3}
          />
        );
      })}

      {/* Base track arc */}
      <path
        d={trackPath}
        fill="none"
        stroke="#262626"
        strokeWidth={7}
        strokeLinecap="round"
      />

      {/* Active calibrated cyan arc */}
      {valPath && (
        <path
          d={valPath}
          fill="none"
          stroke="#00F0FF"
          strokeWidth={7}
          strokeLinecap="round"
        />
      )}

      {/* Center numeric readout */}
      <text
        x={cx}
        y={52}
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={24}
        fontWeight="700"
        fontFamily="Orbitron, sans-serif"
      >
        {clamped}
      </text>
      <text
        x={cx}
        y={70}
        textAnchor="middle"
        fill="#00F0FF"
        fontSize={10.5}
        fontWeight="600"
        fontFamily="JetBrains Mono, monospace"
      >
        {tier.toUpperCase()}
      </text>
    </svg>
  );
};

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
        className="overflow-visible opacity-55"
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
  const stroke = accent ? '#00F0FF' : '#D9D9D9';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-label={label}
      className="overflow-visible"
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
      <circle cx={last.x} cy={last.y} r={2.6} fill={stroke} />
    </svg>
  );
};

interface PaceBarChart5sProps {
  buckets: PaceBucket5s[];
}

export const PaceBarChart5s: React.FC<PaceBarChart5sProps> = ({ buckets }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!buckets || buckets.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs font-mono text-lab-label border border-dashed border-lab-rule rounded-sm">
        No timed pace buckets recorded for this run.
      </div>
    );
  }

  const width = 480;
  const height = 168;
  const padL = 36;
  const padR = 12;
  const padT = 18;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxHitsSec = Math.max(1, ...buckets.map((b) => b.hitsPerSec));
  const barGap = 5;
  const barW = Math.max(10, plotW / buckets.length - barGap);
  const activeBucket = hoveredIdx !== null ? buckets[hoveredIdx] : null;

  return (
    <div className="space-y-2">
      <div className="h-5 flex items-center justify-between text-[11px] font-mono text-lab-label">
        <span>
          {activeBucket
            ? `${activeBucket.startSec}–${activeBucket.endSec}s: ${activeBucket.hitsPerSec.toFixed(2)} hits/s (${activeBucket.hits}/${activeBucket.shots}${activeBucket.accuracyPct !== null ? `, ${activeBucket.accuracyPct}%` : ''})`
            : 'Hover or focus any window bar to inspect split accuracy'}
        </span>
        <span className="text-console-cyan tabular-nums">
          Peak {maxHitsSec.toFixed(2)}/s
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-44 select-none"
        role="img"
        aria-label="5-second pace curve"
      >
        {[0.25, 0.5, 0.75, 1].map((frac) => {
          const y = padT + plotH * (1 - frac);
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#222222" strokeWidth={1} />
              {frac === 0.5 || frac === 1 ? (
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  fill="#A3A3A3"
                  fontSize={10}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {(maxHitsSec * frac).toFixed(1)}
                </text>
              ) : null}
            </g>
          );
        })}

        {buckets.map((b, i) => {
          const x = padL + i * (plotW / buckets.length) + barGap / 2;
          const barH = Math.max(3, (b.hitsPerSec / maxHitsSec) * plotH);
          const y = padT + plotH - barH;
          const isPeak = b.hitsPerSec === maxHitsSec && maxHitsSec > 0;
          const isHovered = hoveredIdx === i;
          const fill = isPeak || isHovered ? '#00F0FF' : '#D9D9D9';
          return (
            <g
              key={b.bucketIndex}
              tabIndex={0}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(i)}
              onBlur={() => setHoveredIdx(null)}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={2}
                fill={fill}
                fillOpacity={isPeak || isHovered ? 0.92 : 0.65}
              />
              {(i === 0 || i === buckets.length - 1 || buckets.length <= 8 || i % 2 === 0) && (
                <text
                  x={x + barW / 2}
                  y={height - 6}
                  textAnchor="middle"
                  fill="#A3A3A3"
                  fontSize={10}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {b.endSec}s
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

interface SkillRadar6AxisProps {
  profile: SkillProfileResult;
  modeHighlightAxes?: Partial<Record<SkillAxisId, number>>;
}

export const SkillRadar6Axis: React.FC<SkillRadar6AxisProps> = ({ profile, modeHighlightAxes }) => {
  const [hoveredAxis, setHoveredAxis] = useState<number | null>(null);
  const size = 284;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 92;
  const axesList = profile.axes;

  const pointAt = (axisIndex: number, pct0to100: number) => {
    const angle = (-Math.PI / 2) + (axisIndex * 2 * Math.PI) / axesList.length;
    const r = (Math.min(100, Math.max(0, pct0to100)) / 100) * maxR;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
      lx: cx + Math.cos(angle) * (maxR + 24),
      ly: cy + Math.sin(angle) * (maxR + 24),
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

  const activeAxis = hoveredAxis !== null ? axesList[hoveredAxis] : null;

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[284px] mx-auto select-none"
        role="img"
        aria-label="6-axis skill radar"
      >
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
              stroke={ring === 100 ? '#333333' : '#242424'}
              strokeWidth={ring === 100 ? 1.2 : 0.9}
            />
          );
        })}

        {axesList.map((axisItem, i) => {
          const edge = pointAt(i, 100);
          return (
            <g key={axisItem.axis}>
              <line x1={cx} y1={cy} x2={edge.x} y2={edge.y} stroke="#282828" strokeWidth={1} />
              <text
                x={edge.lx}
                y={edge.ly + 4}
                textAnchor="middle"
                fill={hoveredAxis === i ? '#00F0FF' : axisItem.hasData ? '#FFFFFF' : '#6B6B6B'}
                fontSize={11}
                fontWeight={hoveredAxis === i ? '700' : '600'}
                fontFamily="JetBrains Mono, monospace"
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
          fill="#00F0FF"
          fillOpacity={0.16}
          stroke="#00F0FF"
          strokeWidth={2}
        />

        {axesList.map((axisItem, i) => {
          if (!axisItem.hasData) return null;
          const pt = pointAt(i, axisItem.rating);
          return (
            <circle
              key={axisItem.axis}
              cx={pt.x}
              cy={pt.y}
              r={hoveredAxis === i ? 5 : 3.5}
              fill="#00F0FF"
              tabIndex={0}
              onMouseEnter={() => setHoveredAxis(i)}
              onMouseLeave={() => setHoveredAxis(null)}
              onFocus={() => setHoveredAxis(i)}
              onBlur={() => setHoveredAxis(null)}
              className="cursor-pointer focus:outline-none"
            />
          );
        })}
      </svg>

      <div className="text-center text-[11px] font-mono text-lab-label min-h-[1rem]">
        {activeAxis
          ? `${activeAxis.label}: ${activeAxis.hasData ? `${activeAxis.rating.toFixed(1)}/100 (${activeAxis.contributingModes} modes)` : 'No recorded runs yet'}`
          : '14-day rolling best per mode (dashed = drill emphasis)'}
      </div>
    </div>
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
  const [hoveredShot, setHoveredShot] = useState<{
    x: number;
    y: number;
    hit: boolean;
    offsetPct?: number;
  } | null>(null);

  const w = 360;
  const h = 216;
  const cx = w / 2;
  const cy = h / 2;

  return (
    <div className="space-y-2.5">
      <div className="h-5 flex items-center justify-between text-[11px] font-mono text-lab-label">
        <span>
          {hoveredShot
            ? `${hoveredShot.hit ? 'HIT' : 'MISS'} (${hoveredShot.x.toFixed(2)}, ${hoveredShot.y.toFixed(2)})${hoveredShot.offsetPct !== undefined ? ` · ${hoveredShot.offsetPct.toFixed(0)}% center offset` : ''}`
            : 'Normalized range plane (-1 to +1 coordinates)'}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-52 rounded-sm bg-[#0B0B0B] border border-lab-rule"
        role="img"
        aria-label="Shot dispersion spatial map"
      >
        <line x1={cx} y1={10} x2={cx} y2={h - 10} stroke="#242424" strokeWidth={1} />
        <line x1={10} y1={cy} x2={w - 10} y2={cy} stroke="#242424" strokeWidth={1} />
        <rect x={18} y={16} width={w - 36} height={h - 32} fill="none" stroke="#1E1E1E" strokeDasharray="3 3" />

        {missesByQuadrant && (
          <>
            <text x={16} y={24} fill="#A3A3A3" fontSize={10} fontFamily="JetBrains Mono, monospace">
              TL {missesByQuadrant.tl} miss
            </text>
            <text x={w - 16} y={24} textAnchor="end" fill="#A3A3A3" fontSize={10} fontFamily="JetBrains Mono, monospace">
              TR {missesByQuadrant.tr} miss
            </text>
            <text x={16} y={h - 12} fill="#A3A3A3" fontSize={10} fontFamily="JetBrains Mono, monospace">
              BL {missesByQuadrant.bl} miss
            </text>
            <text x={w - 16} y={h - 12} textAnchor="end" fill="#A3A3A3" fontSize={10} fontFamily="JetBrains Mono, monospace">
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
              r={3.1}
              fill="#00F0FF"
              fillOpacity={0.78}
              onMouseEnter={() => setHoveredShot(s)}
              onMouseLeave={() => setHoveredShot(null)}
              className="cursor-pointer"
            />
          ) : (
            <g
              key={idx}
              onMouseEnter={() => setHoveredShot(s)}
              onMouseLeave={() => setHoveredShot(null)}
              className="cursor-pointer"
            >
              <line x1={px - 2.8} y1={py - 2.8} x2={px + 2.8} y2={py + 2.8} stroke="#FF5C7A" strokeWidth={1.5} />
              <line x1={px + 2.8} y1={py - 2.8} x2={px - 2.8} y2={py + 2.8} stroke="#FF5C7A" strokeWidth={1.5} />
            </g>
          );
        })}
      </svg>
      <div className="flex items-center justify-between text-[11px] font-mono text-lab-label">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-console-cyan" /> Hit ({shotPoints.filter((s) => s.hit).length})
        </span>
        <span className="flex items-center gap-1.5">
          <span className="text-signal-danger font-bold">×</span> Miss ({shotPoints.filter((s) => !s.hit).length})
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
  const [hoveredBin, setHoveredBin] = useState<{ low: number; high: number; count: number } | null>(null);

  if (ttksMs.length < 3) {
    return (
      <div className="h-44 flex items-center justify-center text-xs font-mono text-lab-label border border-dashed border-lab-rule rounded-sm">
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

  const w = 360;
  const h = 160;
  const padL = 24;
  const padR = 12;
  const padT = 16;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const barW = plotW / binCount - 5;

  return (
    <div className="space-y-2">
      <div className="h-5 text-[11px] font-mono text-lab-label">
        {hoveredBin
          ? `Bucket ${hoveredBin.low}–${hoveredBin.high}ms: ${hoveredBin.count} eliminations`
          : 'Elimination millisecond latency histogram (cyan = median bucket)'}
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-40" role="img" aria-label="Time to kill histogram">
        {bins.map((count, i) => {
          const x = padL + i * (plotW / binCount) + 2.5;
          const bh = Math.max(3, (count / maxBin) * plotH);
          const y = padT + plotH - bh;
          const low = Math.round(minT + i * binSize);
          const high = Math.round(low + binSize);
          const containsMedian = medianMs !== null && medianMs >= low && medianMs <= high + 1;
          return (
            <g
              key={i}
              tabIndex={0}
              onMouseEnter={() => setHoveredBin({ low, high, count })}
              onMouseLeave={() => setHoveredBin(null)}
              onFocus={() => setHoveredBin({ low, high, count })}
              onBlur={() => setHoveredBin(null)}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={bh}
                rx={2}
                fill={containsMedian ? '#00F0FF' : '#D9D9D9'}
                fillOpacity={containsMedian ? 0.92 : 0.6}
              />
              {(i === 0 || i === Math.floor(binCount / 2) || i === binCount - 1) && (
                <text
                  x={x + barW / 2}
                  y={h - 6}
                  textAnchor="middle"
                  fill="#A3A3A3"
                  fontSize={10}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {low}ms
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

interface TrackingErrorTraceSvgProps {
  trace: { tSec: number; aligned: boolean; errorNdc: number }[];
}

export const TrackingErrorTraceSvg: React.FC<TrackingErrorTraceSvgProps> = ({ trace }) => {
  if (!trace || trace.length < 4) {
    return (
      <div className="h-36 flex items-center justify-center text-xs font-mono text-lab-label border border-dashed border-lab-rule rounded-sm">
        Tracking alignment trace available for tracking modes.
      </div>
    );
  }

  const w = 460;
  const h = 132;
  const padX = 12;
  const padY = 14;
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
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-36" role="img" aria-label="Tracking error timeline">
      <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="#262626" strokeWidth={1} />
      <polyline fill="none" stroke="#00F0FF" strokeWidth={1.8} points={points} />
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
      <div className="text-xs font-mono text-lab-label">
        Insufficient flick samples to classify overshoot vs undershoot.
      </div>
    );
  }

  const over = Math.min(100, Math.max(0, overflickPct));
  const under = Math.min(100 - over, Math.max(0, underflickPct));
  const clean = Math.max(0, Number((100 - over - under).toFixed(1)));

  return (
    <div className="space-y-2.5">
      <div className="h-3.5 w-full rounded-sm bg-lab-void overflow-hidden flex border border-lab-rule">
        <div
          style={{ width: `${clean}%` }}
          className="bg-console-cyan h-full"
          aria-label={`Direct / Clean: ${clean}%`}
        />
        <div
          style={{ width: `${over}%` }}
          className="bg-lab-ink h-full"
          aria-label={`Overflick: ${over}%`}
        />
        <div
          style={{ width: `${under}%` }}
          className="bg-lab-muted h-full"
          aria-label={`Underflick: ${under}%`}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-lab-ink">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-console-cyan" /> Direct {clean.toFixed(0)}%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-lab-ink" /> Overflick {over.toFixed(1)}%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-lab-muted" /> Underflick {under.toFixed(1)}%
        </span>
      </div>
    </div>
  );
};
