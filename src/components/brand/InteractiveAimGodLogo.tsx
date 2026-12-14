import React, { useEffect, useRef } from 'react';
import { AimGodMark } from './AimGodLogo';

interface AshParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  rot: number;
  rotVel: number;
  age: number;
  life: number;
  phase: number;
  swayFreq: number;
  flickerFreq: number;
  isAshFlake: boolean;
  isBurst: boolean;
}

interface AuraWave {
  r: number;
  alpha: number;
  width: number;
}

interface InteractiveAimGodLogoProps {
  className?: string;
}

/**
 * Interactive Shining 'A' Logo with Crazy Luminous Aura, Upward Light-Blue Flame,
 * and Swirling Burning-Out Ash & Ember Particles.
 * - Hexagon-free standalone sculpted 'A' mark (`AimGodMark size={98}`).
 * - Flame ribbons & ash emitters hug the exact outer flanks and apex of the 'A'.
 * - Hover intensifies aura & updraft; click emits shockwave ring + ash burst.
 */
export const InteractiveAimGodLogo: React.FC<InteractiveAimGodLogoProps> = ({
  className = '',
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const logicalW = 260;
    const logicalH = 260;
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Center aligned with the standalone AimGodMark inside the stage
    const cx = logicalW * 0.5;
    const cy = logicalH * 0.56;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = reducedMotionQuery.matches;
    let isHidden = document.hidden;
    let rafId: number | null = null;
    let isHovering = false;
    let windX = 0;
    let clock = 0;
    let auraRippleTick = 0;

    const particles: AshParticle[] = [];
    const auraWaves: AuraWave[] = [];

    /**
     * Sample emission origins along the outer silhouette of the standalone 98x98 'A'
     * (apex ~(0,-38), left leg bottom ~(-33,+36), right leg bottom ~(+33,+36))
     */
    const sampleOuterAOrigin = (): { x: number; y: number; side: number } => {
      const roll = Math.random();
      if (roll < 0.24) {
        // Apex crown & upper aura
        const spread = (Math.random() - 0.5) * 14;
        return {
          x: cx + spread,
          y: cy - 38 + Math.abs(spread) * 0.8,
          side: spread >= 0 ? 0.3 : -0.3,
        };
      }
      if (roll < 0.82) {
        // Outer slanted left/right flanks of 'A'
        const side = Math.random() < 0.5 ? -1 : 1;
        const t = 0.06 + Math.random() * 0.9;
        const ox = side * t * 33;
        const oy = -38 + t * 74;
        return {
          x: cx + ox + side * (1 + Math.random() * 4),
          y: cy + oy,
          side,
        };
      }
      // Subtle ambient aura ring around 'A'
      const ang = Math.random() * Math.PI * 2;
      const rad = 28 + Math.random() * 20;
      return {
        x: cx + Math.cos(ang) * rad,
        y: cy + Math.sin(ang) * rad * 0.85,
        side: Math.cos(ang),
      };
    };

    const spawnAshOrEmber = (burst = false) => {
      const orig = sampleOuterAOrigin();
      const ang =
        -Math.PI * 0.5 +
        orig.side * (burst ? 0.95 : 0.36) +
        (Math.random() - 0.5) * 0.55;
      const spd = burst ? 1.5 + Math.random() * 2.8 : 0.45 + Math.random() * 1.1;
      const isAshFlake = Math.random() < (burst ? 0.55 : 0.65);

      particles.push({
        x: orig.x,
        y: orig.y,
        vx: Math.cos(ang) * spd * (burst ? 1.15 : 0.58),
        vy: Math.sin(ang) * spd - (burst ? 0.35 : 0.32),
        size: isAshFlake
          ? 1.5 + Math.random() * 2.2
          : 1.0 + Math.random() * 1.5,
        aspect: isAshFlake ? 0.42 + Math.random() * 0.3 : 1.0,
        rot: Math.random() * Math.PI * 2,
        rotVel: (Math.random() - 0.5) * 0.16,
        age: 0,
        life: burst ? 36 + Math.random() * 28 : 50 + Math.random() * 46,
        phase: Math.random() * Math.PI * 2,
        swayFreq: 0.08 + Math.random() * 0.08,
        flickerFreq: 0.35 + Math.random() * 0.45,
        isAshFlake,
        isBurst: burst,
      });
    };

    for (let i = 0; i < 36; i++) {
      spawnAshOrEmber(false);
    }

    const triggerPulse = () => {
      for (let i = 0; i < 38; i++) {
        spawnAshOrEmber(true);
      }
      auraWaves.push({ r: 22, alpha: 0.95, width: 2.2 });
      auraWaves.push({ r: 12, alpha: 0.65, width: 1.4 });
    };

    /**
     * Multi-layered crazy luminous plasma aura surrounding the standalone 'A'
     */
    const drawCrazyAura = (hoverBoost: number) => {
      const pulse = 0.88 + 0.12 * Math.sin(clock * 1.8);
      const outerR = (76 + hoverBoost * 18) * pulse;

      // 1. Wide deep sky-blue outer aura
      const auraOuter = ctx.createRadialGradient(cx, cy - 6, 8, cx, cy - 10, outerR * 1.35);
      auraOuter.addColorStop(0, `rgba(138, 235, 255, ${(0.34 + hoverBoost * 0.16).toFixed(3)})`);
      auraOuter.addColorStop(0.36, `rgba(34, 211, 238, ${(0.22 + hoverBoost * 0.12).toFixed(3)})`);
      auraOuter.addColorStop(0.7, `rgba(14, 165, 233, ${(0.08 + hoverBoost * 0.05).toFixed(3)})`);
      auraOuter.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = auraOuter;
      ctx.fillRect(0, 0, logicalW, logicalH);

      // 2. Crisp intense inner white-cyan core halo directly behind the 'A' body
      const auraInner = ctx.createRadialGradient(cx, cy - 4, 2, cx, cy - 4, 44 + hoverBoost * 10);
      auraInner.addColorStop(0, `rgba(232, 254, 255, ${(0.42 + hoverBoost * 0.2).toFixed(3)})`);
      auraInner.addColorStop(0.45, `rgba(34, 211, 238, ${(0.24 + hoverBoost * 0.12).toFixed(3)})`);
      auraInner.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = auraInner;
      ctx.fillRect(cx - 65, cy - 65, 130, 130);
    };

    /**
     * Light-blue turbulent flame wisps rising cleanly from the outer slopes & apex of 'A'
     */
    const drawOuterAFlames = (hoverBoost: number) => {
      const emitters = [
        { ox: -27, oy: 24, baseW: 8, h: 48, lean: -8 },
        { ox: -19, oy: 4, baseW: 9, h: 62, lean: -5 },
        { ox: -9, oy: -18, baseW: 10, h: 74, lean: -2 },
        { ox: 0, oy: -34, baseW: 11.5, h: 86, lean: 0 },
        { ox: 9, oy: -18, baseW: 10, h: 74, lean: 2 },
        { ox: 19, oy: 4, baseW: 9, h: 62, lean: 5 },
        { ox: 27, oy: 24, baseW: 8, h: 48, lean: 8 },
      ];

      for (let idx = 0; idx < emitters.length; idx++) {
        const em = emitters[idx];
        const bx = cx + em.ox;
        const by = cy + em.oy;
        const height =
          (em.h + hoverBoost * 18) *
          (0.9 + 0.15 * Math.sin(clock * 2.5 + idx * 1.4));

        const curl1 = Math.sin(clock * 3.2 + idx * 1.65) * 9 + windX * 9;
        const curl2 = Math.cos(clock * 2.4 + idx * 2.15) * 11 + em.lean + windX * 15;
        const tipX = bx + curl2;
        const tipY = by - height;
        const wHalf = em.baseW * (0.9 + hoverBoost * 0.16);

        const outerGrad = ctx.createLinearGradient(bx, by + 4, tipX, tipY);
        outerGrad.addColorStop(0, 'rgba(14, 165, 233, 0.20)');
        outerGrad.addColorStop(0.28, 'rgba(34, 211, 238, 0.34)');
        outerGrad.addColorStop(0.68, 'rgba(138, 235, 255, 0.24)');
        outerGrad.addColorStop(1, 'rgba(212, 247, 255, 0)');

        ctx.beginPath();
        ctx.moveTo(bx - wHalf, by + 3);
        ctx.bezierCurveTo(
          bx - wHalf * 1.15 + curl1 * 0.45,
          by - height * 0.35,
          bx + curl1 * 0.85 - wHalf * 0.3,
          by - height * 0.72,
          tipX,
          tipY
        );
        ctx.bezierCurveTo(
          bx + curl1 * 0.7 + wHalf * 0.35,
          by - height * 0.68,
          bx + wHalf * 1.1 + curl2 * 0.3,
          by - height * 0.32,
          bx + wHalf,
          by + 3
        );
        ctx.closePath();
        ctx.fillStyle = outerGrad;
        ctx.fill();

        // Inner bright ice-blue core lick
        const innerH = height * 0.62;
        const innerTipX = bx + curl1 * 0.52 + em.lean * 0.4 + windX * 7;
        const innerTipY = by - innerH;
        const innerGrad = ctx.createLinearGradient(bx, by, innerTipX, innerTipY);
        innerGrad.addColorStop(0, 'rgba(224, 249, 255, 0.44)');
        innerGrad.addColorStop(0.55, 'rgba(138, 235, 255, 0.24)');
        innerGrad.addColorStop(1, 'rgba(224, 249, 255, 0)');

        ctx.beginPath();
        ctx.moveTo(bx - wHalf * 0.48, by);
        ctx.quadraticCurveTo(bx + curl1 * 0.3 - wHalf * 0.32, by - innerH * 0.55, innerTipX, innerTipY);
        ctx.quadraticCurveTo(bx + curl1 * 0.3 + wHalf * 0.32, by - innerH * 0.55, bx + wHalf * 0.48, by);
        ctx.closePath();
        ctx.fillStyle = innerGrad;
        ctx.fill();
      }
    };

    const render = () => {
      ctx.clearRect(0, 0, logicalW, logicalH);

      const hoverBoost = isHovering ? 1 : 0;
      if (!reducedMotion) {
        clock += isHovering ? 0.075 : 0.045;
        auraRippleTick += 1;
        if (auraRippleTick > (isHovering ? 38 : 74) && auraWaves.length < 3) {
          auraRippleTick = 0;
          auraWaves.push({ r: 22, alpha: isHovering ? 0.42 : 0.24, width: 1.25 });
        }
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      drawCrazyAura(hoverBoost);
      drawOuterAFlames(hoverBoost);

      if (!reducedMotion) {
        const targetCount = isHovering ? 72 : 44;
        if (particles.length < targetCount && Math.random() < (isHovering ? 0.85 : 0.48)) {
          spawnAshOrEmber(false);
        }
      }

      // Render burning-out ash flakes & plasma embers
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (!reducedMotion) {
          p.age += 1;
          if (p.age >= p.life) {
            particles.splice(i, 1);
            continue;
          }
          // Thermal updraft + turbulent curl + rotational ash flutter
          p.vy -= 0.022;
          p.vx += Math.sin(p.age * p.swayFreq + p.phase) * 0.052 + windX * 0.04;
          p.vx *= 0.962;
          p.vy *= 0.976;
          p.x += p.vx;
          p.y += p.vy;
          p.rot += p.rotVel;
        }

        const prog = p.age / p.life;
        const baseAlpha = prog < 0.16 ? prog / 0.16 : 1 - (prog - 0.16) / 0.84;
        const emberFlicker = 0.68 + 0.32 * Math.sin(p.age * p.flickerFreq + p.phase);
        const alpha = Math.max(0, baseAlpha * emberFlicker);

        // Burn-out color lifecycle:
        // Stage 1 (0..0.35): Incandescent white-cyan core
        // Stage 2 (0.35..0.72): Electric sky cyan ember
        // Stage 3 (0.72..1.0): Cooling silver-gray ash speck
        let rgb = '224, 249, 255';
        if (prog > 0.72) {
          rgb = '148, 163, 184'; // cooled ash cinder fading out
        } else if (prog > 0.32) {
          rgb = '56, 224, 255'; // glowing plasma cyan
        }

        const sz = Math.max(0.45, p.size * (1 - prog * 0.45));

        if (p.isAshFlake) {
          // Draw spinning glowing ash cinder flake with soft ember halo
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);

          if (prog < 0.75) {
            ctx.beginPath();
            ctx.ellipse(0, 0, sz * 2.1, sz * p.aspect * 2.1, 0, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.24).toFixed(3)})`;
            ctx.fill();
          }

          ctx.beginPath();
          ctx.ellipse(0, 0, sz, Math.max(0.4, sz * p.aspect), 0, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.94).toFixed(3)})`;
          ctx.fill();
          ctx.restore();
        } else {
          // Bright ember spark
          ctx.beginPath();
          ctx.arc(p.x, p.y, sz * 2.2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.25).toFixed(3)})`;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(p.x, p.y, sz, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.95).toFixed(3)})`;
          ctx.fill();
        }
      }

      // Expanding plasma aura waves
      for (let j = auraWaves.length - 1; j >= 0; j--) {
        const aw = auraWaves[j];
        aw.r += 2.3;
        aw.alpha *= 0.93;
        if (aw.alpha < 0.02) {
          auraWaves.splice(j, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(cx, cy, aw.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(138, 235, 255, ${aw.alpha.toFixed(3)})`;
        ctx.lineWidth = aw.width;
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
      isHovering = true;
      for (let i = 0; i < 12; i++) spawnAshOrEmber(true);
    };
    const onPointerLeave = () => {
      isHovering = false;
      windX = 0;
      if (svgWrapRef.current) svgWrapRef.current.style.transform = '';
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      windX = nx * 1.4;
      if (svgWrapRef.current && !reducedMotion) {
        svgWrapRef.current.style.transform = `perspective(320px) rotateY(${(nx * 18).toFixed(2)}deg) rotateX(${(-ny * 18).toFixed(2)}deg) scale(1.07)`;
      }
    };
    const onClick = () => triggerPulse();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerPulse();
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

    stage.addEventListener('pointerenter', onPointerEnter);
    stage.addEventListener('pointerleave', onPointerLeave);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('click', onClick);
    stage.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibility);
    reducedMotionQuery.addEventListener('change', onReducedMotion);

    if (reducedMotion) render();
    else start();

    return () => {
      stop();
      stage.removeEventListener('pointerenter', onPointerEnter);
      stage.removeEventListener('pointerleave', onPointerLeave);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('click', onClick);
      stage.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibility);
      reducedMotionQuery.removeEventListener('change', onReducedMotion);
    };
  }, []);

  return (
    <div
      ref={stageRef}
      role="button"
      tabIndex={0}
      aria-label="Interactive AIMGOD 'A' emblem with cyan plasma aura and burning ash particles. Hover or click to pulse."
      className={`group relative w-32 h-32 shrink-0 flex items-center justify-center cursor-pointer select-none rounded-xl console-focus ${className}`}
    >
      {/* Oversized aura, flame, and ash ember emitter canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute -top-14 -left-12 w-[224px] h-[224px] z-0"
      />

      {/* Interactive hexagon-free 3D shaded 'A' emblem */}
      <div
        ref={svgWrapRef}
        className="relative z-10 transition-transform duration-200 ease-out drop-shadow-[0_0_20px_rgba(34,211,238,0.58)] group-hover:drop-shadow-[0_0_32px_rgba(138,235,255,0.9)]"
      >
        <AimGodMark size={98} animated />
      </div>
    </div>
  );
};
