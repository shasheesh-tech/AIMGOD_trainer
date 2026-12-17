import React, { useEffect, useRef } from 'react';

export type BackgroundIntensity = 'medium' | 'low';

interface SpaceParticleBackgroundProps {
  intensity?: BackgroundIntensity;
}

interface RippleWave {
  x: number;
  y: number;
  age: number;
  duration: number;
  maxRadius: number;
}

function createGlowSprite(
  coreRgba: string,
  midRgba: string,
  outerRgba: string,
  size = 48
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (gctx) {
    const half = size * 0.5;
    const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, coreRgba);
    grad.addColorStop(0.28, midRgba);
    grad.addColorStop(0.65, outerRgba);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
  }
  return c;
}

/** Deterministic fast PRNG for clean, repeatable jittered blue-noise distribution */
function mulberry32(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Precision Optics Laboratory Background Field:
 * - Blue-noise (jittered grid) particle field across 3 parallax depth layers with spring-return displacement.
 * - Calm harmonic curl-inspired contour heightfield mesh with horizon depth fade & center readability calm.
 * - Pooled typed arrays (zero per-frame allocations), DPR capped at 1.5, auto-pauses when tab is hidden,
 *   adaptive quality guard on elevated frame time, and static fallback for prefers-reduced-motion.
 */
export const SpaceParticleBackground: React.FC<SpaceParticleBackgroundProps> = React.memo(
  ({ intensity = 'medium' }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const intensityRef = useRef<BackgroundIntensity>(intensity);
    intensityRef.current = intensity;

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;

      const spriteNeutral = createGlowSprite(
        'rgba(242, 242, 242, 0.92)',
        'rgba(180, 180, 180, 0.34)',
        'rgba(120, 120, 120, 0.06)',
        48
      );
      const spriteCyan = createGlowSprite(
        'rgba(225, 253, 255, 0.95)',
        'rgba(0, 240, 255, 0.45)',
        'rgba(0, 240, 255, 0.08)',
        56
      );

      let width = 0;
      let height = 0;
      let dpr = 1;

      // Pooled particle buffers (max 140)
      const MAX_PARTICLES = 140;
      let particleCount = 0;
      const pHomeX = new Float32Array(MAX_PARTICLES);
      const pHomeY = new Float32Array(MAX_PARTICLES);
      const pX = new Float32Array(MAX_PARTICLES);
      const pY = new Float32Array(MAX_PARTICLES);
      const pVx = new Float32Array(MAX_PARTICLES);
      const pVy = new Float32Array(MAX_PARTICLES);
      const pDepth = new Float32Array(MAX_PARTICLES);
      const pSize = new Float32Array(MAX_PARTICLES);
      const pAlpha = new Float32Array(MAX_PARTICLES);
      const pPhase = new Float32Array(MAX_PARTICLES);
      const pFreq = new Float32Array(MAX_PARTICLES);
      const pEnergy = new Float32Array(MAX_PARTICLES);
      const pIsCyan = new Uint8Array(MAX_PARTICLES);

      // Pooled mesh grid vertex buffers (zero per-frame allocations)
      let meshRows = 14;
      let meshCols = 24;
      let meshCapacity = (meshRows + 1) * (meshCols + 1);
      let mX = new Float32Array(meshCapacity);
      let mY = new Float32Array(meshCapacity);
      let mZ = new Float32Array(meshCapacity);
      let mMask = new Float32Array(meshCapacity);
      let mEnergy = new Float32Array(meshCapacity);

      const ripples: RippleWave[] = [];
      const pointer = {
        x: 0,
        y: 0,
        targetX: 0,
        targetY: 0,
        prevX: 0,
        prevY: 0,
        speed: 0,
        active: false,
      };
      const parallax = { x: 0, y: 0 };

      let rafId: number | null = null;
      let resizeTimer: number | undefined;
      let lastTime = 0;
      let elapsed = 0;
      let isHidden = document.hidden;

      // Adaptive quality guard: steps down smoothly if frame times exceed budget
      let qualityTier: 1 | 0.72 | 0.48 = 1;
      let emaFrameMs = 16.6;
      let slowFramesStreak = 0;

      const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      const navConn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      const isLowPowerDevice =
        reducedMotionQuery.matches ||
        Boolean(navConn?.saveData) ||
        (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2);

      const ensureMeshBuffers = (rows: number, cols: number) => {
        meshRows = rows;
        meshCols = cols;
        const needed = (rows + 1) * (cols + 1);
        if (needed > meshCapacity) {
          meshCapacity = needed;
          mX = new Float32Array(needed);
          mY = new Float32Array(needed);
          mZ = new Float32Array(needed);
          mMask = new Float32Array(needed);
          mEnergy = new Float32Array(needed);
        }
      };

      const initBlueNoiseParticles = () => {
        const area = Math.max(1, width * height);
        const areaDensity = Math.round(area / 12800);
        const target = Math.max(48, Math.min(MAX_PARTICLES, Math.round(areaDensity * qualityTier)));

        // Compute clean jittered-grid columns & rows matching viewport aspect
        const aspect = width / Math.max(1, height);
        const rows = Math.max(5, Math.round(Math.sqrt(target / Math.max(0.5, aspect))));
        const cols = Math.max(6, Math.ceil(target / rows));
        const cellW = width / cols;
        const cellH = height / rows;

        const rand = mulberry32(4217);
        let idx = 0;
        for (let r = 0; r < rows && idx < MAX_PARTICLES; r++) {
          for (let c = 0; c < cols && idx < MAX_PARTICLES; c++) {
            const x = (c + 0.14 + rand() * 0.72) * cellW;
            const y = (r + 0.14 + rand() * 0.72) * cellH;
            const depthRoll = rand();
            const layer = depthRoll < 0.42 ? 0 : depthRoll < 0.8 ? 1 : 2;

            pHomeX[idx] = x;
            pHomeY[idx] = y;
            pX[idx] = x;
            pY[idx] = y;
            pVx[idx] = 0;
            pVy[idx] = 0;
            pDepth[idx] = layer === 0 ? 0.24 : layer === 1 ? 0.56 : 0.92;
            pSize[idx] = layer === 0 ? 1.5 + rand() * 0.8 : layer === 1 ? 2.2 + rand() * 1.1 : 3.0 + rand() * 1.3;
            pAlpha[idx] = layer === 0 ? 0.16 + rand() * 0.1 : layer === 1 ? 0.22 + rand() * 0.12 : 0.28 + rand() * 0.14;
            pPhase[idx] = rand() * Math.PI * 2;
            pFreq[idx] = 0.35 + rand() * 0.55;
            pEnergy[idx] = 0;
            pIsCyan[idx] = rand() < 0.2 ? 1 : 0;
            idx++;
          }
        }
        particleCount = idx;
      };

      const resize = () => {
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const cols = width >= 1800 ? 28 : width >= 1100 ? 22 : 16;
        const rows = width >= 1100 ? 14 : 11;
        ensureMeshBuffers(rows, cols);
        initBlueNoiseParticles();

        if (!pointer.active) {
          pointer.x = width * 0.5;
          pointer.y = height * 0.45;
          pointer.prevX = pointer.x;
          pointer.prevY = pointer.y;
          pointer.targetX = pointer.x;
          pointer.targetY = pointer.y;
        }
      };

      const updateAndProject = (dt: number, dtSec: number) => {
        pointer.prevX = pointer.x;
        pointer.prevY = pointer.y;
        const follow = Math.min(1, 0.14 * dt);
        pointer.x += (pointer.targetX - pointer.x) * follow;
        pointer.y += (pointer.targetY - pointer.y) * follow;
        const instSpeed = Math.hypot(pointer.x - pointer.prevX, pointer.y - pointer.prevY);
        pointer.speed += (instSpeed - pointer.speed) * 0.2;

        // Soft parallax easing
        const normX = (pointer.x / Math.max(1, width) - 0.5) * 2;
        const normY = (pointer.y / Math.max(1, height) - 0.5) * 2;
        const parallaxGain = intensityRef.current === 'low' ? 10 : 16;
        parallax.x += (-normX * parallaxGain - parallax.x) * Math.min(1, 0.06 * dt);
        parallax.y += (-normY * parallaxGain - parallax.y) * Math.min(1, 0.06 * dt);

        // Update ripples
        for (let i = ripples.length - 1; i >= 0; i--) {
          ripples[i].age += dtSec;
          if (ripples[i].age >= ripples[i].duration) {
            ripples.splice(i, 1);
          }
        }

        // Update particles: gentle home drift + spring return + restrained cursor displacement
        const interR = 205;
        const interRSq = interR * interR;
        const ptrBoost = pointer.active ? Math.min(1, 0.25 + pointer.speed * 0.04) : 0;

        for (let i = 0; i < particleCount; i++) {
          const ph = pPhase[i] + elapsed * pFreq[i];
          const targetHomeX = pHomeX[i] + Math.sin(ph) * 8;
          const targetHomeY = pHomeY[i] + Math.cos(ph * 0.83) * 6;

          // Spring pull back toward jittered home anchor
          pVx[i] += (targetHomeX - pX[i]) * 0.008 * dt;
          pVy[i] += (targetHomeY - pY[i]) * 0.008 * dt;
          pVx[i] *= Math.pow(0.88, dt);
          pVy[i] *= Math.pow(0.88, dt);

          const drawX = pX[i] + parallax.x * pDepth[i];
          const drawY = pY[i] + parallax.y * pDepth[i];
          const dx = drawX - pointer.x;
          const dy = drawY - pointer.y;
          const dSq = dx * dx + dy * dy;

          if (pointer.active && dSq < interRSq && dSq > 0.2) {
            const dist = Math.sqrt(dSq);
            const falloff = 1 - dist / interR;
            const smoothPush = falloff * falloff * 0.45 * dt;
            pVx[i] += (dx / dist) * smoothPush;
            pVy[i] += (dy / dist) * smoothPush;
            pEnergy[i] = Math.min(1, Math.max(pEnergy[i], falloff * (0.55 + ptrBoost * 0.45)));
          } else {
            pEnergy[i] = Math.max(0, pEnergy[i] - 0.025 * dt);
          }

          pX[i] += pVx[i] * dt;
          pY[i] += pVy[i] * dt;
        }

        // Compute harmonic contour heightfield vertices into pooled typed arrays
        const spanW = width * 1.18;
        const spanH = height * 1.12;
        const cx = width * 0.5;
        const cy = height * 0.54;
        const fov = 760;
        const stride = meshCols + 1;
        const ptrOffX = (pointer.x / Math.max(1, width) - 0.5) * 0.055;
        const ptrOffY = (pointer.y / Math.max(1, height) - 0.5) * 0.045;
        const dentRadius = Math.max(width, height) * 0.24;
        const dentRadiusSq = dentRadius * dentRadius;

        for (let r = 0; r <= meshRows; r++) {
          const v = r / meshRows;
          const vCenter = v - 0.5;
          const worldY = vCenter * spanH;
          // Depth horizon fade: softer near upper viewport where titles sit
          const horizonFade = Math.min(1, Math.max(0.18, (v - 0.04) / 0.46));

          for (let c = 0; c <= meshCols; c++) {
            const u = c / meshCols;
            const uCenter = u - 0.5;
            const worldX = uCenter * spanW;

            // Calm continuous harmonic curl-like field (low amplitude)
            const waveA = Math.sin(u * 4.4 + elapsed * 0.28) * Math.cos(v * 3.2 - elapsed * 0.21);
            const waveB = Math.sin((u * 1.8 - v * 2.2) * 3.1 + elapsed * 0.19);
            let dispZ = (waveA * 22 + waveB * 14);
            let dispX = Math.cos(v * 4.0 + elapsed * 0.24) * 6;
            let dispY = Math.sin(u * 3.6 - elapsed * 0.2) * 5;
            let energy = 0;

            const restX = cx + worldX;
            const restY = cy + worldY;

            // Soft cursor dent & proximity wake
            if (pointer.active) {
              const dxP = restX - pointer.x;
              const dyP = restY - pointer.y;
              const dSq = dxP * dxP + dyP * dyP;
              if (dSq < dentRadiusSq) {
                const dist = Math.sqrt(dSq);
                const falloff = 1 - dist / dentRadius;
                const smoothBell = falloff * falloff * (3 - 2 * falloff);
                dispZ -= smoothBell * 38;
                energy = smoothBell * 0.85;
              }
            }

            // Gentle click ripple wave
            for (let s = 0; s < ripples.length; s++) {
              const rw = ripples[s];
              const prog = rw.age / rw.duration;
              const ringR = prog * rw.maxRadius;
              const dxR = restX - rw.x;
              const dyR = restY - rw.y;
              const dR = Math.hypot(dxR, dyR);
              const band = 110;
              const diff = Math.abs(dR - ringR);
              if (diff < band) {
                const env = (1 - diff / band) * (1 - prog);
                dispZ += env * Math.cos(((dR - ringR) / band) * Math.PI * 0.5) * 34;
                energy = Math.min(1, Math.max(energy, env * 0.9));
              }
            }

            const perspZ = Math.min(fov * 0.45, dispZ);
            const scale = fov / (fov - perspZ);
            const tiltX = worldX * (1 + vCenter * ptrOffX * 40);
            const tiltY = worldY * (1 + uCenter * ptrOffY * 40);

            const edgeDist = Math.max(Math.abs(uCenter * 2), Math.abs(vCenter * 2));
            const edgeFade = Math.max(0.15, 1 - Math.pow(Math.max(0, (edgeDist - 0.8) / 0.38), 2));

            // Attenuate lines slightly across central text zone so foreground always wins cleanly
            const centerCalming = 0.68 + Math.min(0.32, (Math.hypot(uCenter, vCenter) * 0.62));

            const idx = r * stride + c;
            mX[idx] = cx + (tiltX + dispX) * scale;
            mY[idx] = cy + (tiltY + dispY) * scale;
            mZ[idx] = dispZ;
            mMask[idx] = horizonFade * edgeFade * centerCalming;
            mEnergy[idx] = energy;
          }
        }
      };

      const render = () => {
        ctx.clearRect(0, 0, width, height);

        const isLow = intensityRef.current === 'low';
        const intensityMul = isLow ? 0.56 : 1.0;
        const stride = meshCols + 1;
        const colStep = qualityTier < 0.6 ? 2 : 1;
        const rowStep = qualityTier < 0.6 ? 2 : 1;

        // Pass 1: Batched calm neutral contour lines (minimal stroke calls)
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(182, 182, 182, ${(0.115 * intensityMul).toFixed(3)})`;
        ctx.beginPath();
        for (let r = 0; r <= meshRows; r += rowStep) {
          const rowBase = r * stride;
          ctx.moveTo(mX[rowBase], mY[rowBase]);
          for (let c = 1; c <= meshCols; c++) {
            const idx = rowBase + c;
            ctx.lineTo(mX[idx], mY[idx]);
          }
        }
        ctx.stroke();

        ctx.strokeStyle = `rgba(158, 158, 158, ${(0.072 * intensityMul).toFixed(3)})`;
        ctx.beginPath();
        for (let c = 0; c <= meshCols; c += colStep * 2) {
          ctx.moveTo(mX[c], mY[c]);
          for (let r = 1; r <= meshRows; r++) {
            const idx = r * stride + c;
            ctx.lineTo(mX[idx], mY[idx]);
          }
        }
        ctx.stroke();

        // Pass 2: Restrained cyan proximity wake over active contour segments
        if (qualityTier >= 0.7) {
          ctx.lineWidth = 1.15;
          for (let r = 0; r <= meshRows; r += rowStep) {
            const rowBase = r * stride;
            for (let c = 0; c < meshCols; c++) {
              const i0 = rowBase + c;
              const i1 = i0 + 1;
              const e = Math.max(mEnergy[i0], mEnergy[i1]);
              if (e <= 0.14) continue;
              const alpha = e * Math.min(mMask[i0], mMask[i1]) * 0.34 * intensityMul;
              if (alpha <= 0.015) continue;
              ctx.strokeStyle = `rgba(0, 240, 255, ${alpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(mX[i0], mY[i0]);
              ctx.lineTo(mX[i1], mY[i1]);
              ctx.stroke();
            }
          }
        }

        // Pass 3: Blue-noise particles (luminance-capped neutral silver + subtle cyan wake)
        for (let i = 0; i < particleCount; i++) {
          const px = pX[i] + parallax.x * pDepth[i];
          const py = pY[i] + parallax.y * pDepth[i];
          const twinkle = 0.72 + Math.sin(elapsed * pFreq[i] * 1.4 + pPhase[i]) * 0.28;
          const e = pEnergy[i];
          const alpha = Math.min(0.55, (pAlpha[i] * twinkle + e * 0.28) * intensityMul);
          if (alpha <= 0.02) continue;

          const spr = e > 0.22 || pIsCyan[i] === 1 ? spriteCyan : spriteNeutral;
          const drawRadius = pSize[i] * (2.6 + e * 1.2);
          ctx.globalAlpha = alpha;
          ctx.drawImage(spr, px - drawRadius, py - drawRadius, drawRadius * 2, drawRadius * 2);
        }

        ctx.globalAlpha = 1;
      };

      const step = (now: number) => {
        if (isHidden) {
          rafId = null;
          return;
        }
        const rawDelta = lastTime ? now - lastTime : 16.6;
        lastTime = now;

        // Adaptive quality guard based on real frame budget
        emaFrameMs = emaFrameMs * 0.9 + Math.min(60, rawDelta) * 0.1;
        if (emaFrameMs > 28) {
          slowFramesStreak++;
          if (slowFramesStreak > 24 && qualityTier > 0.48) {
            qualityTier = qualityTier === 1 ? 0.72 : 0.48;
            slowFramesStreak = 0;
            initBlueNoiseParticles();
          }
        } else {
          slowFramesStreak = Math.max(0, slowFramesStreak - 1);
        }

        const dtMs = Math.min(48, rawDelta);
        const dt = dtMs / 16.667;
        const dtSec = dtMs / 1000;
        elapsed += dtSec;

        updateAndProject(dt, dtSec);
        render();

        rafId = requestAnimationFrame(step);
      };

      const startLoop = () => {
        if (isLowPowerDevice) {
          // Single calm static render for reduced-motion / low-power devices
          elapsed = 1.2;
          updateAndProject(1, 0.016);
          render();
          return;
        }
        if (rafId === null && !isHidden) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(step);
        }
      };

      const stopLoop = () => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      };

      const onVisibilityChange = () => {
        isHidden = document.hidden;
        if (isHidden) {
          stopLoop();
        } else {
          startLoop();
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        pointer.targetX = e.clientX;
        pointer.targetY = e.clientY;
        pointer.active = true;
      };

      const onPointerDown = (e: PointerEvent) => {
        if (isLowPowerDevice) return;
        pointer.targetX = e.clientX;
        pointer.targetY = e.clientY;
        pointer.active = true;
        ripples.push({
          x: e.clientX,
          y: e.clientY,
          age: 0,
          duration: 1.05,
          maxRadius: Math.max(width, height) * 0.34,
        });
        if (ripples.length > 3) ripples.shift();
      };

      const onResize = () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
          resize();
          if (isLowPowerDevice) {
            updateAndProject(1, 0.016);
            render();
          }
        }, 120);
      };

      const onMotionChange = () => {
        if (reducedMotionQuery.matches) {
          stopLoop();
          updateAndProject(1, 0.016);
          render();
        } else {
          startLoop();
        }
      };

      resize();
      startLoop();

      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerdown', onPointerDown, { passive: true });
      window.addEventListener('resize', onResize);
      document.addEventListener('visibilitychange', onVisibilityChange);
      reducedMotionQuery.addEventListener('change', onMotionChange);

      return () => {
        stopLoop();
        window.clearTimeout(resizeTimer);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('resize', onResize);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        reducedMotionQuery.removeEventListener('change', onMotionChange);
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-testid="lab-background-canvas"
        data-intensity={intensity}
        className="pointer-events-none fixed inset-0 z-0 w-full h-full"
      />
    );
  }
);

SpaceParticleBackground.displayName = 'SpaceParticleBackground';
