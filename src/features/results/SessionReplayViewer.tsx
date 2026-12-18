import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  Flame,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Target,
} from 'lucide-react';
import type { ReplayShotEvent, ReplayTargetSpan, SessionReplayData, SessionResult } from '../../types';
import { InstrumentPanel } from '../../components/ui/InstrumentPanel';
import { BracketChip } from '../../components/ui/BracketChip';

interface SessionReplayViewerProps {
  result: SessionResult;
}

interface DecodedCursorPoint {
  tMs: number;
  x: number;
  y: number;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2] as const;

function decodeCursorTimeline(packed: number[]): DecodedCursorPoint[] {
  const out: DecodedCursorPoint[] = [];
  let t = 0;
  for (let i = 0; i + 2 < packed.length; i += 3) {
    t += packed[i];
    out.push({
      tMs: t,
      x: packed[i + 1] / 1000,
      y: packed[i + 2] / 1000,
    });
  }
  return out;
}

function sampleCursorAt(points: DecodedCursorPoint[], tMs: number): {
  x: number;
  y: number;
  idx: number;
  speedNdcSec: number;
} {
  if (points.length === 0) return { x: 0, y: 0, idx: 0, speedNdcSec: 0 };
  if (tMs <= points[0].tMs) return { x: points[0].x, y: points[0].y, idx: 0, speedNdcSec: 0 };
  const last = points[points.length - 1];
  if (tMs >= last.tMs) return { x: last.x, y: last.y, idx: points.length - 1, speedNdcSec: 0 };

  let lo = 0;
  let hi = points.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].tMs <= tMs) lo = mid;
    else hi = mid;
  }
  const a = points[lo];
  const b = points[hi];
  const dt = Math.max(1, b.tMs - a.tMs);
  const alpha = Math.max(0, Math.min(1, (tMs - a.tMs) / dt));
  const x = a.x + (b.x - a.x) * alpha;
  const y = a.y + (b.y - a.y) * alpha;
  const speedNdcSec = (Math.hypot(b.x - a.x, b.y - a.y) / dt) * 1000;
  return { x, y, idx: lo, speedNdcSec };
}

function sampleTargetPos(span: ReplayTargetSpan, tMs: number): [number, number] {
  const path = span.path;
  if (path.length === 0) return [0, 0];
  if (path.length === 1 || tMs <= path[0][0]) return [path[0][1], path[0][2]];
  const last = path[path.length - 1];
  if (tMs >= last[0]) return [last[1], last[2]];

  let lo = 0;
  let hi = path.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (path[mid][0] <= tMs) lo = mid;
    else hi = mid;
  }
  const a = path[lo];
  const b = path[hi];
  const spanMs = Math.max(1, b[0] - a[0]);
  const u = Math.max(0, Math.min(1, (tMs - a[0]) / spanMs));
  return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

function formatTimeMs(ms: number): string {
  const sec = Math.max(0, ms) / 1000;
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export const SessionReplayViewer: React.FC<SessionReplayViewerProps> = ({ result }) => {
  const replay: SessionReplayData | undefined = result.telemetrySnapshot?.replay;
  const legacyShotPoints = result.telemetrySnapshot?.shotPoints ?? [];

  const cursorPoints = useMemo(
    () => (replay ? decodeCursorTimeline(replay.cursor) : []),
    [replay]
  );

  const durationMs = useMemo(() => {
    if (replay?.durationMs && replay.durationMs > 0) return replay.durationMs;
    const lastCursor = cursorPoints[cursorPoints.length - 1]?.tMs ?? 0;
    const lastShot = replay?.shots[replay.shots.length - 1]?.tMs ?? 0;
    return Math.max(result.config.duration * 1000, lastCursor, lastShot, 1000);
  }, [replay, cursorPoints, result.config.duration]);

  const [currentMs, setCurrentMs] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);
  const [showTrail, setShowTrail] = useState<boolean>(true);
  const [showTargets, setShowTargets] = useState<boolean>(true);
  const [showOvershoots, setShowOvershoots] = useState<boolean>(true);
  const [showShotGhosts, setShowShotGhosts] = useState<boolean>(true);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<number>(0);
  timeRef.current = currentMs;

  // Reset timeline when inspecting a different session
  useEffect(() => {
    setCurrentMs(0);
    setIsPlaying(false);
  }, [result.id]);

  // Playback rAF loop
  useEffect(() => {
    if (!isPlaying || !replay) return;
    let rafId = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(80, now - lastNow);
      lastNow = now;
      const next = timeRef.current + dt * speed;
      if (next >= durationMs) {
        setCurrentMs(durationMs);
        setIsPlaying(false);
        return;
      }
      setCurrentMs(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, speed, durationMs, replay]);

  // Canvas 2D renderer for current timestamp
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !replay) return;

    const cw = Math.max(320, container.clientWidth);
    const ch = Math.max(220, container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Coordinate map: NDC [-1..1] inside subtle 1.06 margin
    const ndcToPx = (nx: number, ny: number): [number, number] => [
      ((nx / 1.06 + 1) * 0.5) * cw,
      ((1 - ny / 1.06) * 0.5) * ch,
    ];
    const ndcRadToPx = (r: number) => Math.max(5, (r / 2.12) * Math.min(cw, ch) * 1.18);

    // 1. Deep Obsidian Grid Backdrop
    ctx.fillStyle = '#05070A';
    ctx.fillRect(0, 0, cw, ch);

    const bgGrad = ctx.createRadialGradient(cw * 0.5, ch * 0.5, 10, cw * 0.5, ch * 0.5, cw * 0.65);
    bgGrad.addColorStop(0, 'rgba(0, 240, 255, 0.055)');
    bgGrad.addColorStop(0.55, 'rgba(8, 18, 26, 0.16)');
    bgGrad.addColorStop(1, 'rgba(3, 5, 8, 0.85)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, cw, ch);

    // Reticle grid lines
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.075)';
    ctx.lineWidth = 1;
    const cols = 8;
    const rows = 6;
    for (let c = 1; c < cols; c += 1) {
      const x = (c / cols) * cw;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ch);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r += 1) {
      const y = (r / rows) * ch;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(cw, y);
      ctx.stroke();
    }

    // Center axis crosshair ticks
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.16)';
    ctx.beginPath();
    ctx.moveTo(cw * 0.5 - 16, ch * 0.5);
    ctx.lineTo(cw * 0.5 + 16, ch * 0.5);
    ctx.moveTo(cw * 0.5, ch * 0.5 - 16);
    ctx.lineTo(cw * 0.5, ch * 0.5 + 16);
    ctx.stroke();

    // 2. Active Targets & Recent Elimination Bursts
    if (showTargets) {
      for (const tgt of replay.targets) {
        const isAlive = currentMs >= tgt.sMs && currentMs <= tgt.eMs;
        const burstAge = currentMs - tgt.eMs;
        const isBurst = burstAge > 0 && burstAge <= 260 && tgt.out === 'hit';
        if (!isAlive && !isBurst) continue;

        const [tx, ty] = sampleTargetPos(tgt, Math.min(currentMs, tgt.eMs));
        const [px, py] = ndcToPx(tx, ty);
        const rad = ndcRadToPx(tgt.rNdc);

        if (isAlive) {
          const isDecoy = Boolean(tgt.decoy);
          const stroke = isDecoy ? 'rgba(251, 113, 133, 0.92)' : 'rgba(0, 240, 255, 0.92)';
          const fill = isDecoy ? 'rgba(251, 113, 133, 0.16)' : 'rgba(0, 240, 255, 0.14)';

          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = stroke;
          ctx.stroke();

          // Inner bullseye core ring
          ctx.beginPath();
          ctx.arc(px, py, Math.max(2.5, rad * 0.35), 0, Math.PI * 2);
          ctx.fillStyle = isDecoy ? 'rgba(251, 113, 133, 0.5)' : 'rgba(0, 240, 255, 0.45)';
          ctx.fill();
        } else if (isBurst) {
          const u = burstAge / 260;
          ctx.beginPath();
          ctx.arc(px, py, rad * (1 + u * 0.85), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(52, 211, 153, ${(1 - u) * 0.85})`;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    }

    // 3. Past Shot Ghosts & Overshoot Vectors
    for (const s of replay.shots) {
      if (s.tMs > currentMs) break;
      const age = currentMs - s.tMs;
      const isRecent = age <= 900;
      const isOvershoot = s.overflick !== undefined && s.overflick > 0.015;
      const [sx, sy] = ndcToPx(s.x, s.y);

      if (showShotGhosts && !isRecent) {
        ctx.beginPath();
        ctx.arc(sx, sy, s.hit ? 3.2 : 2.8, 0, Math.PI * 2);
        ctx.fillStyle = s.hit
          ? isOvershoot
            ? 'rgba(245, 158, 11, 0.38)'
            : 'rgba(0, 240, 255, 0.32)'
          : 'rgba(251, 113, 133, 0.38)';
        ctx.fill();
      }

      if (isRecent) {
        const fade = Math.max(0, 1 - age / 900);

        // Overshoot anchor vector arc/line
        if (showOvershoots && isOvershoot && s.prevX !== undefined && s.prevY !== undefined) {
          const [ax, ay] = ndcToPx(s.prevX, s.prevY);
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = `rgba(245, 158, 11, ${fade * 0.85})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(sx, sy);
          ctx.stroke();
          ctx.restore();

          ctx.beginPath();
          ctx.arc(sx, sy, 8 + (1 - fade) * 8, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(245, 158, 11, ${fade * 0.8})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        if (s.hit && !s.decoy && !s.wrong) {
          ctx.beginPath();
          ctx.arc(sx, sy, 4 + (1 - fade) * 14, 0, Math.PI * 2);
          ctx.strokeStyle = isOvershoot
            ? `rgba(245, 158, 11, ${fade * 0.95})`
            : `rgba(52, 211, 153, ${fade * 0.95})`;
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
          ctx.fillStyle = isOvershoot ? '#F59E0B' : '#34D399';
          ctx.fill();
        } else {
          // Miss / Wrong / Decoy cross marker
          const mSize = 5.5;
          ctx.strokeStyle = `rgba(251, 113, 133, ${fade * 0.95})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx - mSize, sy - mSize);
          ctx.lineTo(sx + mSize, sy + mSize);
          ctx.moveTo(sx + mSize, sy - mSize);
          ctx.lineTo(sx - mSize, sy + mSize);
          ctx.stroke();
        }
      }
    }

    // 4. Cursor Velocity Ribbon Trail (last 480ms)
    const cursorNow = sampleCursorAt(cursorPoints, currentMs);
    if (showTrail && cursorPoints.length > 1) {
      const trailWindowMs = 480;
      const trailPts: DecodedCursorPoint[] = [];
      for (let i = cursorNow.idx; i >= 0; i -= 1) {
        const pt = cursorPoints[i];
        if (currentMs - pt.tMs > trailWindowMs) break;
        trailPts.unshift(pt);
      }
      trailPts.push({ tMs: currentMs, x: cursorNow.x, y: cursorNow.y });

      for (let i = 1; i < trailPts.length; i += 1) {
        const p0 = trailPts[i - 1];
        const p1 = trailPts[i];
        const [x0, y0] = ndcToPx(p0.x, p0.y);
        const [x1, y1] = ndcToPx(p1.x, p1.y);
        const ratio = i / trailPts.length;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = `rgba(0, 240, 255, ${0.1 + ratio * 0.78})`;
        ctx.lineWidth = 1.2 + ratio * 2.2;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }

    // 5. Active Crosshair Head
    const [cx, cy] = ndcToPx(cursorNow.x, cursorNow.y);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 240, 255, 0.9)';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = '#00F0FF';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy);
    ctx.lineTo(cx - 2.5, cy);
    ctx.moveTo(cx + 2.5, cy);
    ctx.lineTo(cx + 8, cy);
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx, cy - 2.5);
    ctx.moveTo(cx, cy + 2.5);
    ctx.lineTo(cx, cy + 8);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();
  }, [replay, cursorPoints, currentMs, showTrail, showTargets, showOvershoots, showShotGhosts]);

  // Derived counters up to currentMs
  const { hitsSoFar, missesSoFar, overflicksSoFar, latestShot, liveSpeedNdcSec } = useMemo(() => {
    if (!replay) {
      return {
        hitsSoFar: 0,
        missesSoFar: 0,
        overflicksSoFar: 0,
        latestShot: null as ReplayShotEvent | null,
        liveSpeedNdcSec: 0,
      };
    }
    let h = 0;
    let m = 0;
    let o = 0;
    let lastShot: ReplayShotEvent | null = null;
    for (const s of replay.shots) {
      if (s.tMs > currentMs) break;
      lastShot = s;
      if (s.hit && !s.decoy && !s.wrong) {
        h += 1;
        if (s.overflick !== undefined && s.overflick > 0.015) o += 1;
      } else {
        m += 1;
      }
    }
    const c = sampleCursorAt(cursorPoints, currentMs);
    return {
      hitsSoFar: h,
      missesSoFar: m,
      overflicksSoFar: o,
      latestShot: lastShot,
      liveSpeedNdcSec: c.speedNdcSec,
    };
  }, [replay, cursorPoints, currentMs]);

  const stepToShot = (dir: -1 | 1) => {
    if (!replay || replay.shots.length === 0) return;
    setIsPlaying(false);
    if (dir > 0) {
      const next = replay.shots.find((s) => s.tMs > currentMs + 10);
      if (next) setCurrentMs(next.tMs);
    } else {
      const prev = [...replay.shots].reverse().find((s) => s.tMs < currentMs - 10);
      if (prev) setCurrentMs(prev.tMs);
      else setCurrentMs(0);
    }
  };

  if (!replay) {
    return (
      <InstrumentPanel variant="surface" className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-lab-rule pb-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-console-cyan">
              Session Replay Telemetry
            </div>
            <h3 className="font-display font-bold text-base uppercase text-lab-peak">
              2D Cursor &amp; Shot Scrubber
            </h3>
          </div>
          <BracketChip tone="warn">Legacy Snapshot</BracketChip>
        </div>
        <p className="text-sm font-sans text-lab-ink/85 leading-relaxed">
          Full cursor trajectory playback is recorded automatically on runs completed after the Replay upgrade
          ({legacyShotPoints.length} shot coordinates remain viewable inside the <strong className="text-lab-peak">Analysis</strong> tab). Complete any new drill to inspect smooth cursor paths, hit timings, and flick overshoot vectors here.
        </p>
      </InstrumentPanel>
    );
  }

  return (
    <div className="space-y-4">
      <InstrumentPanel variant="hero" className="overflow-hidden">
        {/* Replay Header */}
        <div className="px-5 py-3.5 border-b border-lab-rule lab-header-ruler bg-gradient-to-r from-[#0A0E14] via-[#0E141C] to-[#080B10] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-sm bg-console-cyan/12 border border-console-cyan/40 text-console-cyan">
              <Crosshair className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-console-cyan">
                2D Tactical Telemetry Playback
              </div>
              <h3 className="font-display font-bold text-sm sm:text-base uppercase tracking-wide text-lab-peak">
                Cursor Path, Hits/Misses &amp; Overshoot Scrubber
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm console-well text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Hits: {hitsSoFar}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm console-well text-amber-300">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Overflicks: {overflicksSoFar}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm console-well text-rose-300">
              <span className="w-2 h-2 rounded-full bg-rose-400" />
              Misses: {missesSoFar}
            </span>
          </div>
        </div>

        {/* 2D Canvas Viewport */}
        <div ref={containerRef} className="relative w-full aspect-[16/9] min-h-[280px] max-h-[520px] bg-[#05070A]">
          <canvas ref={canvasRef} className="w-full h-full block" />

          {/* Corner HUD Readout */}
          <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
            <span className="px-2.5 py-1 rounded-sm bg-[#06090D]/90 border border-console-cyan/40 text-xs font-mono text-console-cyan tabular-nums">
              {formatTimeMs(currentMs)} / {formatTimeMs(durationMs)}
            </span>
            <span className="hidden sm:inline-flex px-2.5 py-1 rounded-sm bg-[#06090D]/85 border border-lab-rule text-[11px] font-mono text-lab-ink tabular-nums">
              Cursor Vel: {liveSpeedNdcSec.toFixed(2)} u/s
            </span>
          </div>

          {latestShot && (
            <div className="absolute top-3 right-3 pointer-events-none">
              <BracketChip
                tone={
                  !latestShot.hit || latestShot.decoy || latestShot.wrong
                    ? 'danger'
                    : latestShot.overflick !== undefined && latestShot.overflick > 0.015
                      ? 'warn'
                      : 'ok'
                }
              >
                {!latestShot.hit || latestShot.decoy || latestShot.wrong
                  ? 'MISS / PENALTY'
                  : latestShot.overflick !== undefined && latestShot.overflick > 0.015
                    ? `OVERFLICK +${latestShot.overflick.toFixed(2)}`
                    : 'CLEAN HIT'}
              </BracketChip>
            </div>
          )}

          {/* Layer Toggles Overlay Bottom-Right */}
          <div className="hidden sm:flex absolute bottom-3 right-3 items-center gap-1.5">
            {[
              { id: 'trail', label: 'Trail', active: showTrail, toggle: () => setShowTrail((v) => !v), icon: <Eye className="w-3 h-3" /> },
              { id: 'targets', label: 'Targets', active: showTargets, toggle: () => setShowTargets((v) => !v), icon: <Target className="w-3 h-3" /> },
              { id: 'overshoots', label: 'Overshoots', active: showOvershoots, toggle: () => setShowOvershoots((v) => !v), icon: <Flame className="w-3 h-3" /> },
              { id: 'ghosts', label: 'Past Shots', active: showShotGhosts, toggle: () => setShowShotGhosts((v) => !v), icon: <Crosshair className="w-3 h-3" /> },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={btn.toggle}
                aria-pressed={btn.active}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-[10px] font-mono uppercase border cursor-pointer backdrop-blur-sm transition-colors ${
                  btn.active
                    ? 'bg-[#08131B]/90 border-console-cyan/60 text-console-cyan'
                    : 'bg-[#070A0E]/85 border-lab-rule text-lab-label hover:text-lab-peak'
                }`}
              >
                {btn.icon}
                <span>{btn.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Scrubber & Transport Dock */}
        <div className="p-4 border-t border-lab-rule bg-[#090C11] space-y-3">
          {/* Timeline Scrubber with Event Pips */}
          <div className="relative flex items-center h-7">
            <div className="absolute inset-x-0 h-2 rounded-full bg-lab-recess border border-lab-rule overflow-hidden pointer-events-none">
              <div
                className="h-full bg-gradient-to-r from-console-cyan/50 to-console-cyan"
                style={{ width: `${Math.min(100, (currentMs / durationMs) * 100)}%` }}
              />
            </div>

            {/* Shot Pips along timeline */}
            <div className="absolute inset-x-0 h-4 pointer-events-none">
              {replay.shots.slice(0, 260).map((s, idx) => {
                const leftPct = Math.min(99.5, Math.max(0.5, (s.tMs / durationMs) * 100));
                const isOv = s.hit && s.overflick !== undefined && s.overflick > 0.015;
                const colorClass =
                  !s.hit || s.decoy || s.wrong
                    ? 'bg-rose-400/80'
                    : isOv
                      ? 'bg-amber-400/85'
                      : 'bg-cyan-400/75';
                return (
                  <span
                    key={`${s.tMs}-${idx}`}
                    style={{ left: `${leftPct}%` }}
                    className={`absolute top-0 w-[2px] h-2 -translate-x-1/2 rounded-full ${colorClass}`}
                  />
                );
              })}
            </div>

            <input
              type="range"
              min={0}
              max={durationMs}
              step={20}
              value={Math.round(currentMs)}
              onChange={(e) => {
                setIsPlaying(false);
                setCurrentMs(Number(e.target.value));
              }}
              aria-label="Replay timeline scrubber"
              className="relative z-10 w-full h-6 opacity-0 cursor-pointer"
            />
          </div>

          {/* Transport Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (currentMs >= durationMs) setCurrentMs(0);
                  setIsPlaying((p) => !p);
                }}
                className="apple-hover inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-console-cyan/15 hover:bg-console-cyan/25 border border-console-cyan/60 text-xs font-mono font-semibold uppercase text-console-cyan cursor-pointer console-focus"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentMs(0);
                }}
                title="Restart replay"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-lab-recess hover:bg-lab-chassis border border-lab-rule text-xs font-mono uppercase text-lab-ink hover:text-lab-peak cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>

              <button
                type="button"
                onClick={() => stepToShot(-1)}
                title="Step to previous shot"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-lab-recess hover:bg-lab-chassis border border-lab-rule text-xs font-mono uppercase text-lab-ink hover:text-lab-peak cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Prev Shot</span>
              </button>

              <button
                type="button"
                onClick={() => stepToShot(1)}
                title="Step to next shot"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-lab-recess hover:bg-lab-chassis border border-lab-rule text-xs font-mono uppercase text-lab-ink hover:text-lab-peak cursor-pointer"
              >
                <span className="hidden md:inline">Next Shot</span>
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono uppercase text-lab-label mr-1">Speed:</span>
              {SPEED_OPTIONS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeed(sp)}
                  className={`px-2 py-1 rounded-sm text-[11px] font-mono border cursor-pointer ${
                    speed === sp
                      ? 'bg-lab-chassis border-console-cyan text-console-cyan font-semibold'
                      : 'bg-lab-void border-lab-rule text-lab-label hover:text-lab-peak'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>
        </div>
      </InstrumentPanel>
    </div>
  );
};
