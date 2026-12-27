import React, { useEffect, useRef } from 'react';
import type { TrainingCategory } from '../../types';

interface ArenaTarget {
  x: number;
  y: number;
  z: number;
  baseX: number;
  baseY: number;
  baseR: number;
  phase: number;
  vx: number;
  scale: number;
  respawnDelay: number;
  alive: boolean;
}

interface SlashLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
}

interface HitShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
}

interface TargetSwitchingPreviewCanvasProps {
  className?: string;
  /** Optional category hint to subtly reflect drill movement style while preserving the 3D arena look */
  category?: TrainingCategory;
  /** Optional bottom caption text (defaults to the login screen caption) */
  caption?: string;
  /** Optional callback fired whenever the user clicks & eliminates a target */
  onUserHit?: () => void;
}

/**
 * Interactive 3D Target-Switching Elimination Arena preview:
 * - 3D perspective floor grid tilted smoothly toward cursor
 * - Depth-sorted 3D cyan target orbs
 * - Click targets to eliminate or watch auto-flick chain eliminations
 * - Glowing cyan slash-chain trails connecting consecutive hits + hit shards
 */
export const TargetSwitchingPreviewCanvas: React.FC<TargetSwitchingPreviewCanvasProps> = ({
  className = '',
  category = 'switching',
  caption = 'CLICK TARGETS TO ELIMINATE \u2022 AUTO-FLICK ACTIVE',
  onUserHit,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const categoryRef = useRef<TrainingCategory>(category);
  const onUserHitRef = useRef(onUserHit);

  useEffect(() => {
    categoryRef.current = category;
  }, [category]);

  useEffect(() => {
    onUserHitRef.current = onUserHit;
  }, [onUserHit]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cw = Math.max(240, container.clientWidth);
    let ch = Math.max(150, container.clientHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const createTarget = (immediate: boolean): ArenaTarget => {
      const x = (Math.random() - 0.5) * 2.05;
      const y = (Math.random() - 0.5) * 1.05;
      return {
        x,
        y,
        baseX: x,
        baseY: y,
        z: 0.42 + Math.random() * 1.38,
        baseR: 13 + Math.random() * 4.5,
        phase: Math.random() * Math.PI * 2,
        vx: (Math.random() < 0.5 ? -1 : 1) * (0.004 + Math.random() * 0.004),
        scale: immediate ? 1 : 0.05,
        respawnDelay: 0,
        alive: true,
      };
    };

    const targets: ArenaTarget[] = Array.from({ length: 6 }, () => createTarget(true));
    const slashLines: SlashLine[] = [];
    const hitShards: HitShard[] = [];
    let lastHitPos: { x: number; y: number } | null = null;

    let camYaw = 0;
    let camPitch = 0;
    let targetYaw = 0;
    let targetPitch = 0;
    let aimX = -100;
    let aimY = -100;
    let arenaHover = false;
    let frameTick = 0;
    let nextAutoElimTick = 32;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = reducedMotionQuery.matches;
    let isHidden = document.hidden;
    let rafId: number | null = null;

    const updateSize = () => {
      cw = Math.max(200, container.clientWidth);
      ch = Math.max(136, container.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const project3D = (pt: ArenaTarget) => {
      const cosY = Math.cos(camYaw);
      const sinY = Math.sin(camYaw);
      const cosX = Math.cos(camPitch);
      const sinX = Math.sin(camPitch);

      const x1 = pt.x * cosY - (pt.z - 1.0) * sinY;
      const z1 = (pt.z - 1.0) * cosY + pt.x * sinY + 1.0;
      const y2 = pt.y * cosX - (z1 - 1.0) * sinX;
      const z2 = (z1 - 1.0) * cosX + pt.y * sinX + 1.0;

      const fov = 260;
      const depth = Math.max(0.45, z2 + 0.8);
      const scale = fov / (depth * 180);
      // Preserve circular silhouette & prevent edge crowding in narrower side-rail containers
      const radiusFactor = cw < 420 ? Math.max(0.84, cw / 420) : 1;
      const spreadX = Math.min(cw * 0.34, cw * 0.36);
      const spreadY = ch * 0.35;
      return {
        sx: cw * 0.5 + x1 * spreadX * scale,
        sy: ch * 0.49 + y2 * spreadY * scale,
        scale,
        radiusScale: scale * radiusFactor,
        depth,
      };
    };

    const eliminateTarget = (targetObj: ArenaTarget) => {
      if (!targetObj.alive) return;
      const pos = project3D(targetObj);

      if (lastHitPos) {
        slashLines.push({
          x1: lastHitPos.x,
          y1: lastHitPos.y,
          x2: pos.sx,
          y2: pos.sy,
          life: 1.0,
        });
        if (slashLines.length > 6) slashLines.shift();
      }
      lastHitPos = { x: pos.sx, y: pos.sy };

      for (let s = 0; s < 12; s++) {
        const ang = (Math.PI * 2 * s) / 12 + Math.random() * 0.3;
        const spd = 1.4 + Math.random() * 2.4;
        hitShards.push({
          x: pos.sx,
          y: pos.sy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 1.0,
          size: 1.5 + Math.random() * 2,
        });
      }

      targetObj.alive = false;
      targetObj.respawnDelay =
        categoryRef.current === 'reaction'
          ? 34 + Math.floor(Math.random() * 22)
          : 26 + Math.floor(Math.random() * 20);
    };

    updateSize();

    // Seed initial slash-chain trail so target-switching line aesthetic is immediately visible
    (() => {
      const p0 = project3D(targets[0]);
      const p1 = project3D(targets[1]);
      const p2 = project3D(targets[2]);
      slashLines.push({ x1: p0.sx, y1: p0.sy, x2: p1.sx, y2: p1.sy, life: 0.72 });
      slashLines.push({ x1: p1.sx, y1: p1.sy, x2: p2.sx, y2: p2.sy, life: 0.95 });
      lastHitPos = { x: p2.sx, y: p2.sy };
    })();

    const render = () => {
      ctx.clearRect(0, 0, cw, ch);

      frameTick += 1;
      camYaw += (targetYaw - camYaw) * 0.08;
      camPitch += (targetPitch - camPitch) * 0.08;

      const activeCategory = categoryRef.current;

      // Subtle 3D perspective floor grid in cyan
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.lineWidth = 1;
      const horizonY = ch * 0.42 + camPitch * 60;
      const gridStepTop = cw < 420 ? 22 : 28;
      const gridStepBot = cw < 420 ? 92 : 120;
      for (let g = -4; g <= 4; g++) {
        ctx.beginPath();
        ctx.moveTo(cw * 0.5 + g * gridStepTop + camYaw * 38, horizonY);
        ctx.lineTo(cw * 0.5 + g * gridStepBot, ch);
        ctx.stroke();
      }
      for (let r = 1; r <= 4; r++) {
        const ry = horizonY + (ch - horizonY) * (r / 4) * (r / 4);
        ctx.beginPath();
        ctx.moveTo(0, ry);
        ctx.lineTo(cw, ry);
        ctx.stroke();
      }

      // Auto-flick target elimination cycle tuned gently by category
      const autoCadence =
        activeCategory === 'tracking'
          ? 64
          : activeCategory === 'survival'
            ? 34
            : activeCategory === 'reaction'
              ? 50
              : 44;

      if (!reducedMotion && frameTick >= nextAutoElimTick) {
        const aliveList = targets.filter((item) => item.alive);
        if (aliveList.length > 0) {
          const pick = aliveList[Math.floor(Math.random() * aliveList.length)];
          eliminateTarget(pick);
        }
        nextAutoElimTick = frameTick + autoCadence;
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Draw cyan slash-chain lines connecting eliminated targets
      for (let l = slashLines.length - 1; l >= 0; l--) {
        const sl = slashLines[l];
        if (!reducedMotion) sl.life -= 0.014;
        if (sl.life <= 0) {
          slashLines.splice(l, 1);
          continue;
        }
        const lineGrad = ctx.createLinearGradient(sl.x1, sl.y1, sl.x2, sl.y2);
        lineGrad.addColorStop(0, `rgba(34, 211, 238, ${(sl.life * 0.25).toFixed(3)})`);
        lineGrad.addColorStop(0.6, `rgba(138, 235, 255, ${(sl.life * 0.85).toFixed(3)})`);
        lineGrad.addColorStop(1, `rgba(212, 247, 255, ${sl.life.toFixed(3)})`);

        ctx.beginPath();
        ctx.moveTo(sl.x1, sl.y1);
        ctx.lineTo(sl.x2, sl.y2);
        ctx.strokeStyle = `rgba(34, 211, 238, ${(sl.life * 0.35).toFixed(3)})`;
        ctx.lineWidth = 5 * sl.life;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(sl.x1, sl.y1);
        ctx.lineTo(sl.x2, sl.y2);
        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      // Update & draw 3D targets (sorted far-to-near)
      targets.sort((a, b) => b.z - a.z);
      for (let i = 0; i < targets.length; i++) {
        const tg = targets[i];
        if (!tg.alive) {
          tg.respawnDelay -= 1;
          if (tg.respawnDelay <= 0) {
            targets[i] = createTarget(false);
          }
          continue;
        }
        if (tg.scale < 1) tg.scale = Math.min(1, tg.scale + 0.08);
        if (!reducedMotion) {
          if (activeCategory === 'tracking') {
            tg.phase += 0.032;
            tg.x = tg.baseX + Math.sin(tg.phase + i) * 0.24;
            tg.y = tg.baseY + Math.cos(tg.phase * 0.8) * 0.09;
          } else {
            tg.phase += 0.035;
            tg.y += Math.sin(tg.phase) * 0.0022;
          }
        }

        const p = project3D(tg);
        const r = tg.baseR * p.radiusScale * tg.scale;

        const radGrad = ctx.createRadialGradient(p.sx, p.sy, r * 0.1, p.sx, p.sy, r * 1.9);
        radGrad.addColorStop(0, 'rgba(138, 235, 255, 0.55)');
        radGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.22)');
        radGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r * 1.9, 0, Math.PI * 2);
        ctx.fillStyle = radGrad;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(34, 211, 238, 0.24)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(138, 235, 255, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(212, 247, 255, 0.85)';
        ctx.fill();
      }

      // Hit elimination shards
      for (let k = hitShards.length - 1; k >= 0; k--) {
        const sh = hitShards[k];
        sh.x += sh.vx;
        sh.y += sh.vy;
        sh.vx *= 0.94;
        sh.vy *= 0.94;
        sh.life -= 0.04;
        if (sh.life <= 0) {
          hitShards.splice(k, 1);
          continue;
        }
        actxArc(ctx, sh.x, sh.y, sh.size * sh.life, `rgba(138, 235, 255, ${sh.life.toFixed(2)})`);
      }

      // Interactive cyan crosshair reticle on hover
      if (arenaHover) {
        ctx.strokeStyle = 'rgba(138, 235, 255, 0.85)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(aimX, aimY, 8, 0, Math.PI * 2);
        ctx.moveTo(aimX - 13, aimY);
        ctx.lineTo(aimX - 5, aimY);
        ctx.moveTo(aimX + 5, aimY);
        ctx.lineTo(aimX + 13, aimY);
        ctx.moveTo(aimX, aimY - 13);
        ctx.lineTo(aimX, aimY - 5);
        ctx.moveTo(aimX, aimY + 5);
        ctx.lineTo(aimX, aimY + 13);
        ctx.stroke();
      }

      ctx.restore();

      if (!reducedMotion && !isHidden) {
        rafId = requestAnimationFrame(render);
      } else {
        rafId = null;
      }
    };

    const start = () => {
      if (rafId === null) rafId = requestAnimationFrame(render);
    };
    const stop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const onPointerEnter = () => {
      arenaHover = true;
    };
    const onPointerLeave = () => {
      arenaHover = false;
      targetYaw = 0;
      targetPitch = 0;
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      aimX = e.clientX - rect.left;
      aimY = e.clientY - rect.top;
      targetYaw = (aimX / rect.width - 0.5) * 0.24;
      targetPitch = (aimY / rect.height - 0.5) * 0.16;
    };
    const onClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const cxClick = e.clientX - rect.left;
      const cyClick = e.clientY - rect.top;
      let best: ArenaTarget | null = null;
      let bestDist = 44;
      for (let i = 0; i < targets.length; i++) {
        if (!targets[i].alive) continue;
        const p = project3D(targets[i]);
        const d = Math.hypot(p.sx - cxClick, p.sy - cyClick);
        if (d < bestDist) {
          bestDist = d;
          best = targets[i];
        }
      }
      if (best) {
        eliminateTarget(best);
        onUserHitRef.current?.();
        nextAutoElimTick = frameTick + 45;
      }
    };
    const onVisibility = () => {
      isHidden = document.hidden;
      if (isHidden) stop();
      else if (!reducedMotion) start();
    };
    const onReducedMotion = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stop();
        render();
      } else {
        start();
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      updateSize();
      render();
    });
    resizeObserver.observe(container);

    canvas.addEventListener('pointerenter', onPointerEnter);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('click', onClick);
    document.addEventListener('visibilitychange', onVisibility);
    reducedMotionQuery.addEventListener('change', onReducedMotion);

    if (reducedMotion) render();
    else start();

    return () => {
      stop();
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerenter', onPointerEnter);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onVisibility);
      reducedMotionQuery.removeEventListener('change', onReducedMotion);
    };
  }, []);

  return (
    <div ref={containerRef} className={`relative w-full h-48 cursor-crosshair ${className}`}>
      <canvas ref={canvasRef} className="block w-full h-full" />
      <div className="absolute bottom-2 inset-x-0 text-center pointer-events-none px-2">
        <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#8AEBFF]/85">
          {caption}
        </span>
      </div>
    </div>
  );
};

function actxArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fillStyle: string
) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.4, r), 0, Math.PI * 2);
  ctx.fillStyle = fillStyle;
  ctx.fill();
}
