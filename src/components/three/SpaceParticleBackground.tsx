import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVx: number;
  baseVy: number;
  size: number;
  depth: number;
  baseAlpha: number;
  tone: 'silver' | 'cyan' | 'emerald';
  phase: number;
  driftFreq: number;
  twinkleFreq: number;
  energy: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  depth: number;
  phase: number;
  tone: 'silver' | 'cyan' | 'emerald';
}

interface Shockwave {
  x: number;
  y: number;
  age: number;
  duration: number;
  maxRadius: number;
  tone: 'cyan' | 'emerald';
}

interface TrailNode {
  x: number;
  y: number;
  age: number;
  speed: number;
}

interface ClickSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  tone: 'cyan' | 'emerald';
}

interface ProjectedVertex {
  x: number;
  y: number;
  z: number;
  mask: number;
  energy: number;
  hueMix: number; // 0 = cyan, 1 = emerald
}

/** Pre-rendered radial glow sprite so particles draw via fast GPU blits without per-frame gradient GC */
function createGlowSprite(
  coreRgba: string,
  midRgba: string,
  outerRgba: string,
  size = 64
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (gctx) {
    const half = size * 0.5;
    const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, coreRgba);
    grad.addColorStop(0.24, midRgba);
    grad.addColorStop(0.62, outerRgba);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
  }
  return c;
}

function mixChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

export type BackgroundIntensity = 'medium' | 'low';

interface SpaceParticleBackgroundProps {
  intensity?: BackgroundIntensity;
}

/**
 * High-Impact Interactive Deep-Space Mesh & Particle Engine.
 * - Space-black / titanium-gray 3D perspective terrain mesh at rest.
 * - Explosive Cyan (#00F0FF) + Tactical Emerald (#10F0A8) magnetic field distortion,
 *   velocity wake trails, click shockwave ripples, and luminous synapse particles.
 * - Purely non-blocking 2D canvas with pre-cached glow sprites (zero WebGL context cost),
 *   auto-pauses when hidden, and honors prefers-reduced-motion.
 */
export const SpaceParticleBackground: React.FC<SpaceParticleBackgroundProps> = React.memo(({ intensity = 'medium' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    // Pre-cached radial glow sprites (created once on mount)
    const spriteSilver = createGlowSprite(
      'rgba(241, 245, 249, 0.98)',
      'rgba(186, 198, 214, 0.45)',
      'rgba(118, 130, 148, 0.10)',
      64
    );
    const spriteCyan = createGlowSprite(
      'rgba(232, 254, 255, 1)',
      'rgba(0, 240, 255, 0.72)',
      'rgba(0, 200, 255, 0.16)',
      72
    );
    const spriteEmerald = createGlowSprite(
      'rgba(224, 255, 242, 1)',
      'rgba(16, 240, 168, 0.68)',
      'rgba(16, 185, 129, 0.15)',
      72
    );

    const maxParticles = 155;
    const minParticles = 70;
    const interactionRadius = 285;
    const repelStrength = 1.05;
    const parallaxStrength = 28;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles: Particle[] = [];
    let ambientMotes: AmbientMote[] = [];
    let shockwaves: Shockwave[] = [];
    let trail: TrailNode[] = [];
    let sparks: ClickSpark[] = [];

    const pointer = {
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      targetX: 0,
      targetY: 0,
      vx: 0,
      vy: 0,
      speed: 0,
      active: false,
      isTouch: false,
      lastMoveTime: 0,
    };
    const parallax = { x: 0, y: 0 };

    let rafId: number | null = null;
    let resizeTimer: number | undefined;
    let lastTime = 0;
    let elapsed = 0;
    let isHidden = document.hidden;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = reducedMotionQuery.matches;

    const spawnShockwave = (x: number, y: number, strong = true) => {
      if (reducedMotion) return;
      const tone: 'cyan' | 'emerald' = shockwaves.length % 2 === 0 ? 'cyan' : 'emerald';
      shockwaves.push({
        x,
        y,
        age: 0,
        duration: strong ? 1.25 : 1.5,
        maxRadius: strong ? Math.max(width, height) * 0.44 : Math.max(width, height) * 0.36,
        tone,
      });
      if (shockwaves.length > 5) shockwaves.shift();

      if (strong) {
        const sparkCount = 14;
        for (let i = 0; i < sparkCount; i++) {
          const ang = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.32;
          const spd = 2.6 + Math.random() * 4.4;
          sparks.push({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            age: 0,
            life: 0.45 + Math.random() * 0.42,
            size: 3.5 + Math.random() * 4.5,
            tone: i % 3 === 0 ? 'emerald' : 'cyan',
          });
        }
        if (sparks.length > 72) sparks.splice(0, sparks.length - 72);

        // Excites nearby particles with radial blast
        const blastR = 260;
        const blastRSq = blastR * blastR;
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const px = p.x + parallax.x * p.depth;
          const py = p.y + parallax.y * p.depth;
          const dx = px - x;
          const dy = py - y;
          const dSq = dx * dx + dy * dy;
          if (dSq < blastRSq && dSq > 0.1) {
            const d = Math.sqrt(dSq);
            const f = 1 - d / blastR;
            p.vx += (dx / d) * f * 4.2;
            p.vy += (dy / d) * f * 4.2;
            p.energy = Math.min(1, p.energy + f * 0.95);
          }
        }
      }
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (!pointer.active) {
        pointer.x = width * 0.5;
        pointer.y = height * 0.46;
        pointer.prevX = pointer.x;
        pointer.prevY = pointer.y;
        pointer.targetX = pointer.x;
        pointer.targetY = pointer.y;
      }
    };

    const initParticles = () => {
      const area = width * height;
      const count = Math.max(minParticles, Math.min(maxParticles, Math.floor(area / 10200)));
      particles = [];

      for (let i = 0; i < count; i++) {
        const depthRoll = Math.random();
        const layer = depthRoll < 0.36 ? 0 : depthRoll < 0.78 ? 1 : 2;
        const size =
          layer === 0
            ? 1.5 + Math.random() * 1.1
            : layer === 1
              ? 2.4 + Math.random() * 1.6
              : 3.8 + Math.random() * 2.1;
        const baseAlpha =
          layer === 0
            ? 0.24 + Math.random() * 0.18
            : layer === 1
              ? 0.36 + Math.random() * 0.24
              : 0.48 + Math.random() * 0.28;
        const speedScale = layer === 0 ? 0.11 : layer === 1 ? 0.21 : 0.32;
        const angle = Math.random() * Math.PI * 2;
        const toneRoll = Math.random();
        const tone: Particle['tone'] =
          toneRoll < 0.5 ? 'silver' : toneRoll < 0.82 ? 'cyan' : 'emerald';

        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: Math.cos(angle) * speedScale,
          vy: Math.sin(angle) * speedScale,
          baseVx: Math.cos(angle) * speedScale,
          baseVy: Math.sin(angle) * speedScale,
          size,
          depth: layer === 0 ? 0.24 : layer === 1 ? 0.62 : 1.02,
          baseAlpha,
          tone,
          phase: Math.random() * Math.PI * 2,
          driftFreq: 0.34 + Math.random() * 0.55,
          twinkleFreq: 0.6 + Math.random() * 0.9,
          energy: 0,
        });
      }

      const moteCount = Math.max(6, Math.min(11, Math.floor(width / 170)));
      ambientMotes = [];
      for (let i = 0; i < moteCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        ambientMotes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: Math.cos(angle) * 0.08,
          vy: Math.sin(angle) * 0.08,
          radius: 10 + Math.random() * 12,
          alpha: 0.075 + Math.random() * 0.06,
          depth: 0.32 + Math.random() * 0.28,
          phase: Math.random() * Math.PI * 2,
          tone: i % 3 === 0 ? 'emerald' : i % 2 === 0 ? 'cyan' : 'silver',
        });
      }
    };

    const update = (dt: number, dtSec: number) => {
      pointer.prevX = pointer.x;
      pointer.prevY = pointer.y;
      pointer.x += (pointer.targetX - pointer.x) * Math.min(1, 0.16 * dt);
      pointer.y += (pointer.targetY - pointer.y) * Math.min(1, 0.16 * dt);

      const dxPtr = pointer.x - pointer.prevX;
      const dyPtr = pointer.y - pointer.prevY;
      const instSpeed = Math.hypot(dxPtr, dyPtr);
      pointer.vx += (dxPtr - pointer.vx) * 0.25;
      pointer.vy += (dyPtr - pointer.vy) * 0.25;
      pointer.speed += (instSpeed - pointer.speed) * 0.22;

      if (pointer.active && !pointer.isTouch && instSpeed > 1.8) {
        trail.push({
          x: pointer.x,
          y: pointer.y,
          age: 0,
          speed: Math.min(1, instSpeed / 28),
        });
        if (trail.length > 18) trail.shift();
      }

      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].age += dtSec;
        if (trail[i].age > 0.65) trail.splice(i, 1);
      }

      for (let i = shockwaves.length - 1; i >= 0; i--) {
        shockwaves[i].age += dtSec;
        if (shockwaves[i].age >= shockwaves[i].duration) shockwaves.splice(i, 1);
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dtSec;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.94;
        s.vy *= 0.94;
        if (s.age >= s.life) sparks.splice(i, 1);
      }

      const targetParallaxX = pointer.active
        ? (pointer.x / width - 0.5) * -parallaxStrength
        : Math.sin(elapsed * 0.22) * 8;
      const targetParallaxY = pointer.active
        ? (pointer.y / height - 0.5) * -parallaxStrength
        : Math.cos(elapsed * 0.18) * 6;

      parallax.x += (targetParallaxX - parallax.x) * 0.055 * dt;
      parallax.y += (targetParallaxY - parallax.y) * 0.055 * dt;

      const radiusSq = interactionRadius * interactionRadius;
      const pad = 34;

      for (let i = 0; i < ambientMotes.length; i++) {
        const m = ambientMotes[i];
        m.x += (m.vx + Math.sin(elapsed * 0.25 + m.phase) * 0.04) * dt;
        m.y += (m.vy + Math.cos(elapsed * 0.22 + m.phase) * 0.04) * dt;
        if (m.x < -pad) m.x = width + pad;
        else if (m.x > width + pad) m.x = -pad;
        if (m.y < -pad) m.y = height + pad;
        else if (m.y > height + pad) m.y = -pad;
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const waveX = Math.sin(elapsed * p.driftFreq + p.phase) * 0.065;
        const waveY = Math.cos(elapsed * p.driftFreq * 0.85 + p.phase) * 0.065;

        p.vx += (p.baseVx + waveX - p.vx) * 0.05 * dt;
        p.vy += (p.baseVy + waveY - p.vy) * 0.05 * dt;

        let targetEnergy = 0;
        if (pointer.active && !pointer.isTouch) {
          const px = p.x + parallax.x * p.depth;
          const py = p.y + parallax.y * p.depth;
          const dx = px - pointer.x;
          const dy = py - pointer.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < radiusSq && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const falloff = 1 - dist / interactionRadius;
            const force = falloff * falloff * repelStrength * (0.4 + p.depth * 0.9) * dt;
            const nx = dx / dist;
            const ny = dy / dist;

            // Smooth magnetic orbital swirl + wake push from cursor velocity
            p.vx += (nx * 0.65 - ny * 0.34) * force + pointer.vx * falloff * 0.032;
            p.vy += (ny * 0.65 + nx * 0.34) * force + pointer.vy * falloff * 0.032;
            targetEnergy = Math.max(targetEnergy, falloff);
          }
        }

        // Check wake trail excitation
        for (let tIdx = 0; tIdx < trail.length; tIdx++) {
          const tn = trail[tIdx];
          const tLife = 1 - tn.age / 0.65;
          const dxT = p.x + parallax.x * p.depth - tn.x;
          const dyT = p.y + parallax.y * p.depth - tn.y;
          const dTSq = dxT * dxT + dyT * dyT;
          if (dTSq < 130 * 130) {
            const fT = (1 - Math.sqrt(dTSq) / 130) * tLife * 0.75;
            targetEnergy = Math.max(targetEnergy, fT);
          }
        }

        p.energy += (targetEnergy - p.energy) * (targetEnergy > p.energy ? 0.24 : 0.07) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        if (p.x < -pad) p.x = width + pad;
        else if (p.x > width + pad) p.x = -pad;
        if (p.y < -pad) p.y = height + pad;
        else if (p.y > height + pad) p.y = -pad;
      }
    };

    const renderSpaceMat = (time: number) => {
      const cols = width < 640 ? 24 : 38;
      const rows = width < 640 ? 16 : 25;
      const matW = width * 1.24;
      const matH = height * 1.22;
      const cx = width * 0.5 + parallax.x * 0.42;
      const cy = height * 0.5 + parallax.y * 0.42;

      const fov = 920;
      const tiltStrength = 0.00018;
      const ptrOffsetX = pointer.active && !pointer.isTouch ? (pointer.x - width * 0.5) * tiltStrength : 0;
      const ptrOffsetY = pointer.active && !pointer.isTouch ? (pointer.y - height * 0.5) * tiltStrength : 0;

      // Diagonal scanner sweep pulse that crosses the terrain cleanly
      const sweepPos = ((time * 0.22) % 2.4) - 0.7;

      const grid: ProjectedVertex[][] = new Array(rows + 1);
      const matRadius = 290;
      const matRadiusSq = matRadius * matRadius;

      for (let r = 0; r <= rows; r++) {
        const v = r / rows;
        const vCentered = v - 0.5;
        const rowPts: ProjectedVertex[] = new Array(cols + 1);

        for (let c = 0; c <= cols; c++) {
          const u = c / cols;
          const uCentered = u - 0.5;

          const worldX = uCentered * matW;
          const worldY = vCentered * matH;

          // Multi-harmonic 3D wave terrain (amplitude & elevation z)
          const wave1 = Math.sin(u * Math.PI * 4.2 - time * 1.25 + v * 2.8) * 24;
          const wave2 = Math.cos(v * Math.PI * 3.4 + time * 0.95 - u * 2.4) * 18;
          const ripple = Math.sin((uCentered * uCentered + vCentered * vCentered) * 22 - time * 1.65) * 11;
          const crestHeight = wave1 + wave2 + ripple; // approx -53 .. +53

          let dispY = crestHeight * 0.82;
          let dispX = Math.cos(v * Math.PI * 2.8 + time * 0.8 + u * 2.2) * 8;
          let dispZ = crestHeight * 1.65;

          // Subtle travelling diagonal cyan/emerald telemetry sweep
          const diag = u * 0.7 + v * 0.5;
          const sweepDist = Math.abs(diag - sweepPos);
          let energy = Math.max(0, 1 - sweepDist / 0.16) * 0.38;
          let hueMix = 0.45 + 0.4 * Math.sin(u * 4.5 + v * 3.2 - time * 0.9); // shifts between cyan & emerald

          const approxScreenX = cx + worldX + dispX;
          const approxScreenY = cy + worldY + dispY;

          // Structured harmonic gravity lens + concentric standing wave pattern around cursor
          if (pointer.active && !pointer.isTouch && !reducedMotion) {
            const dx = approxScreenX - pointer.x;
            const dy = approxScreenY - pointer.y;
            const dSq = dx * dx + dy * dy;
            if (dSq < matRadiusSq) {
              const d = Math.sqrt(dSq);
              const normD = d / matRadius;
              const factor = 1 - normD;
              const dome = Math.cos(normD * Math.PI * 0.5);
              const smooth = dome * dome;
              const patternWave = Math.sin(normD * Math.PI * 3.0 - time * 3.2) * smooth;

              dispZ += smooth * 88 + patternWave * 24;
              const radialLens = Math.sin(normD * Math.PI) * 14;
              const invD = 1 / (d + 1);
              dispX += dx * invD * radialLens;
              dispY += dy * invD * radialLens - smooth * 10;

              const ptrEnergy = Math.min(1, factor * 1.15);
              if (ptrEnergy > energy) energy = ptrEnergy;
              // Core glows electric cyan, outer rim blends into luminous emerald
              hueMix = Math.min(1, Math.max(0, normD * 0.95));
            }
          }

          // Smooth max-blended velocity wake ribbon (no overlapping spike summation)
          let wakeMax = 0;
          let wakeHue = 0;
          for (let tIdx = 0; tIdx < trail.length; tIdx++) {
            const tn = trail[tIdx];
            const tLife = 1 - tn.age / 0.65;
            const dxT = approxScreenX - tn.x;
            const dyT = approxScreenY - tn.y;
            const dTSq = dxT * dxT + dyT * dyT;
            if (dTSq < 135 * 135) {
              const dT = Math.sqrt(dTSq);
              const cosBell = Math.cos((dT / 135) * Math.PI * 0.5);
              const fT = cosBell * cosBell * tLife * (0.45 + tn.speed * 0.55);
              if (fT > wakeMax) {
                wakeMax = fT;
                wakeHue = 1 - tLife;
              }
            }
          }
          if (wakeMax > 0.01) {
            dispZ += wakeMax * 26;
            energy = Math.min(1, Math.max(energy, wakeMax * 0.85));
            hueMix = Math.min(1, hueMix * 0.45 + wakeHue * 0.82);
          }

          // Click shockwaves propagating physically across the 3D terrain (user clicks only)
          for (let sIdx = 0; sIdx < shockwaves.length; sIdx++) {
            const sw = shockwaves[sIdx];
            const prog = sw.age / sw.duration;
            const ringR = prog * sw.maxRadius;
            const band = 78;
            const dxS = approxScreenX - sw.x;
            const dyS = approxScreenY - sw.y;
            const dS = Math.hypot(dxS, dyS);
            const ringDelta = Math.abs(dS - ringR);
            if (ringDelta < band) {
              const waveAmp = (1 - ringDelta / band) * (1 - prog);
              const crest = Math.cos((ringDelta / band) * Math.PI * 0.5);
              dispZ += waveAmp * crest * 78;
              dispY -= waveAmp * 12;
              dispX += (dxS / (dS + 1)) * waveAmp * 10;
              energy = Math.min(1, Math.max(energy, waveAmp * 1.15));
              hueMix = sw.tone === 'emerald' ? 0.82 : 0.18;
            }
          }

          // True 3D perspective projection
          const perspZ = Math.min(fov * 0.65, dispZ);
          const scale = fov / (fov - perspZ);
          const tiltOffsetX = worldX * (1 + vCentered * ptrOffsetX * 320);
          const tiltOffsetY = worldY * (1 + uCentered * ptrOffsetY * 320);

          const projX = cx + (tiltOffsetX + dispX) * scale;
          const projY = cy + (tiltOffsetY + dispY) * scale;

          const edgeDist = Math.max(Math.abs(uCentered * 2), Math.abs(vCentered * 2));
          const alphaMask = Math.max(
            0.22,
            1 - Math.pow(Math.max(0, (edgeDist - 0.84) / 0.34), 2)
          );

          rowPts[c] = {
            x: projX,
            y: projY,
            z: dispZ,
            mask: alphaMask,
            energy,
            hueMix,
          };
        }
        grid[r] = rowPts;
      }

      // PASS 1: Sleek space-gray architectural mesh base with height-mapped brightness
      ctx.lineWidth = 1.05;
      for (let r = 0; r <= rows; r++) {
        const rowPts = grid[r];
        for (let c = 0; c < cols; c++) {
          const p0 = rowPts[c];
          const p1 = rowPts[c + 1];
          const mask = Math.min(p0.mask, p1.mask);
          const heightLift = Math.max(0, Math.min(1, (p0.z + p1.z + 90) / 220));
          const segAlpha = mask * (0.14 + heightLift * 0.14);
          if (segAlpha <= 0.01) continue;

          const rCol = mixChannel(112, 186, heightLift);
          const gCol = mixChannel(124, 200, heightLift);
          const bCol = mixChannel(142, 220, heightLift);
          ctx.strokeStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${segAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }

      for (let c = 0; c <= cols; c += 2) {
        for (let r = 0; r < rows; r++) {
          const p0 = grid[r][c];
          const p1 = grid[r + 1][c];
          const mask = Math.min(p0.mask, p1.mask);
          const heightLift = Math.max(0, Math.min(1, (p0.z + p1.z + 90) / 220));
          const segAlpha = mask * (0.09 + heightLift * 0.1);
          if (segAlpha <= 0.01) continue;

          const rCol = mixChannel(104, 174, heightLift);
          const gCol = mixChannel(116, 188, heightLift);
          const bCol = mixChannel(136, 208, heightLift);
          ctx.strokeStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${segAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }

      // PASS 2: Additive luminous Cyan -> Emerald interaction glow across active mesh segments & vertices
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Horizontal & Vertical glowing segments
      for (let r = 0; r <= rows; r++) {
        const rowPts = grid[r];
        for (let c = 0; c < cols; c++) {
          const p0 = rowPts[c];
          const p1 = rowPts[c + 1];
          const e = Math.max(p0.energy, p1.energy);
          if (e <= 0.06) continue;

          const mask = Math.min(p0.mask, p1.mask);
          const mix = (p0.hueMix + p1.hueMix) * 0.5;
          // Cyan (0, 240, 255) <-> Emerald (16, 245, 165)
          const rCol = mixChannel(0, 16, mix);
          const gCol = mixChannel(240, 245, mix);
          const bCol = mixChannel(255, 165, mix);

          // Soft outer bloom stroke
          ctx.strokeStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${(e * mask * 0.24).toFixed(3)})`;
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();

          // Sharp neon-tactical core stroke
          ctx.strokeStyle = `rgba(${mixChannel(160, rCol, 0.55)}, ${gCol}, ${bCol}, ${(e * mask * 0.68).toFixed(3)})`;
          ctx.lineWidth = 1.45;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }

      for (let c = 0; c <= cols; c += 2) {
        for (let r = 0; r < rows; r++) {
          const p0 = grid[r][c];
          const p1 = grid[r + 1][c];
          const e = Math.max(p0.energy, p1.energy);
          if (e <= 0.08) continue;

          const mask = Math.min(p0.mask, p1.mask);
          const mix = (p0.hueMix + p1.hueMix) * 0.5;
          const rCol = mixChannel(0, 16, mix);
          const gCol = mixChannel(240, 245, mix);
          const bCol = mixChannel(255, 165, mix);

          ctx.strokeStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${(e * mask * 0.44).toFixed(3)})`;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }

      // Glowing intersection nodes
      for (let r = 1; r < rows; r += 2) {
        for (let c = 1; c < cols; c += 2) {
          const pt = grid[r][c];
          if (pt.energy > 0.14) {
            const spr = pt.hueMix > 0.55 ? spriteEmerald : spriteCyan;
            const nodeSz = 9 + pt.energy * 11;
            ctx.globalAlpha = Math.min(0.9, pt.energy * pt.mask * 0.85);
            ctx.drawImage(spr, pt.x - nodeSz * 0.5, pt.y - nodeSz * 0.5, nodeSz, nodeSz);
          } else {
            const baseNode = pt.mask * 0.24;
            if (baseNode > 0.02) {
              ctx.globalAlpha = baseNode;
              ctx.drawImage(spriteSilver, pt.x - 3, pt.y - 3, 6, 6);
            }
          }
        }
      }

      // Expanding click shockwave rings
      for (let sIdx = 0; sIdx < shockwaves.length; sIdx++) {
        const sw = shockwaves[sIdx];
        const prog = sw.age / sw.duration;
        const r = prog * sw.maxRadius;
        const fade = (1 - prog) * (1 - prog);
        const rgb = sw.tone === 'emerald' ? '16, 245, 168' : '0, 240, 255';

        ctx.globalAlpha = 1;
        ctx.strokeStyle = `rgba(${rgb}, ${(fade * 0.36).toFixed(3)})`;
        ctx.lineWidth = 6 * (1 - prog) + 1.2;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(235, 255, 255, ${(fade * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    };

    const renderFrame = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      renderSpaceMat(time);

      // Ambient large atmospheric motes
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < ambientMotes.length; i++) {
        const m = ambientMotes[i];
        const mx = m.x + parallax.x * m.depth;
        const my = m.y + parallax.y * m.depth;
        const alpha = m.alpha * (0.82 + 0.18 * Math.sin(time * 0.45 + m.phase));
        const spr = m.tone === 'cyan' ? spriteCyan : m.tone === 'emerald' ? spriteEmerald : spriteSilver;
        const sz = m.radius * 4.2;
        ctx.globalAlpha = alpha;
        ctx.drawImage(spr, mx - sz * 0.5, my - sz * 0.5, sz, sz);
      }

      // Pointer ambient cyan/emerald glow & tactical compass halo behind UI
      if (pointer.active && !pointer.isTouch && !reducedMotion) {
        const glowR = 260;
        const glow = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          glowR
        );
        glow.addColorStop(0, 'rgba(0, 240, 255, 0.13)');
        glow.addColorStop(0.42, 'rgba(16, 235, 165, 0.055)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = glow;
        ctx.fillRect(pointer.x - glowR, pointer.y - glowR, glowR * 2, glowR * 2);

        // Subtle animated dual tactical arcs around pointer on canvas
        const arcRot = time * 0.9;
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.22)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 34, arcRot, arcRot + Math.PI * 0.65);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 34, arcRot + Math.PI, arcRot + Math.PI * 1.65);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(16, 245, 168, 0.18)';
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 52, -arcRot * 0.7, -arcRot * 0.7 + Math.PI * 0.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 52, -arcRot * 0.7 + Math.PI, -arcRot * 0.7 + Math.PI * 1.5);
        ctx.stroke();
      }

      // Compute projected particle positions once for synapse + rendering
      const pPos: { x: number; y: number; energy: number; tone: Particle['tone'] }[] = new Array(
        particles.length
      );
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        pPos[i] = {
          x: p.x + parallax.x * p.depth,
          y: p.y + parallax.y * p.depth,
          energy: p.energy,
          tone: p.tone,
        };
      }

      // Synapse constellation connections between excited particles & pointer
      const linkDistSq = 140 * 140;
      for (let i = 0; i < particles.length; i++) {
        const a = pPos[i];
        if (a.energy <= 0.14) continue;

        // Tether toward cursor
        if (pointer.active && !pointer.isTouch && a.energy > 0.22) {
          const tAlpha = Math.min(0.42, a.energy * 0.36);
          ctx.strokeStyle =
            a.tone === 'emerald'
              ? `rgba(16, 245, 168, ${tAlpha.toFixed(3)})`
              : `rgba(0, 240, 255, ${tAlpha.toFixed(3)})`;
          ctx.lineWidth = 0.9 + a.energy * 0.6;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.stroke();
        }

        // Particle-to-particle synapse links
        for (let j = i + 1; j < particles.length; j++) {
          const b = pPos[j];
          if (b.energy <= 0.14) continue;
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < linkDistSq) {
            const f = (1 - Math.sqrt(dSq) / 140) * Math.min(a.energy, b.energy);
            const useEmerald = a.tone === 'emerald' || b.tone === 'emerald';
            ctx.strokeStyle = useEmerald
              ? `rgba(16, 245, 168, ${(f * 0.45).toFixed(3)})`
              : `rgba(0, 240, 255, ${(f * 0.45).toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Render glowing particle sprites
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const pos = pPos[i];
        const twinkle = reducedMotion ? 1 : 0.78 + 0.22 * Math.sin(time * p.twinkleFreq + p.phase);
        const alpha = Math.min(0.98, p.baseAlpha * twinkle + p.energy * 0.58);
        const spr =
          p.energy > 0.38
            ? p.tone === 'emerald'
              ? spriteEmerald
              : spriteCyan
            : p.tone === 'cyan'
              ? spriteCyan
              : p.tone === 'emerald'
                ? spriteEmerald
                : spriteSilver;

        const drawSize = (p.size * 4.4) * (1 + p.energy * 0.85);
        ctx.globalAlpha = alpha;
        ctx.drawImage(spr, pos.x - drawSize * 0.5, pos.y - drawSize * 0.5, drawSize, drawSize);
      }

      // Render radial click burst sparks
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        const fade = 1 - s.age / s.life;
        const spr = s.tone === 'emerald' ? spriteEmerald : spriteCyan;
        const sz = s.size * (2.6 + fade * 1.4);
        ctx.globalAlpha = fade * 0.95;
        ctx.drawImage(spr, s.x - sz * 0.5, s.y - sz * 0.5, sz, sz);
      }

      ctx.restore();
    };

    const stop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const start = () => {
      if (rafId !== null) return;
      lastTime = performance.now();
      const tick = (now: number) => {
        if (isHidden || reducedMotion) {
          rafId = null;
          return;
        }
        const rawSec = Math.min((now - lastTime) / 1000, 0.045);
        const dt = rawSec * 60;
        lastTime = now;
        elapsed += rawSec;
        update(dt, rawSec);
        renderFrame(elapsed);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    };

    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resize();
        initParticles();
        if (reducedMotion) renderFrame(0);
      }, 120);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        pointer.isTouch = true;
        return;
      }
      pointer.isTouch = false;
      pointer.active = true;
      pointer.targetX = e.clientX;
      pointer.targetY = e.clientY;
      pointer.lastMoveTime = performance.now();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        spawnShockwave(e.clientX, e.clientY, true);
        return;
      }
      pointer.active = true;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.targetX = e.clientX;
      pointer.targetY = e.clientY;
      spawnShockwave(e.clientX, e.clientY, true);
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onVisibilityChange = () => {
      isHidden = document.hidden;
      if (isHidden) stop();
      else if (!reducedMotion) start();
    };

    const onReducedMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stop();
        renderFrame(0);
      } else {
        start();
      }
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    reducedMotionQuery.addEventListener('change', onReducedMotionChange);

    resize();
    initParticles();
    if (reducedMotion) renderFrame(0);
    else start();

    return () => {
      stop();
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      data-testid="lab-background-canvas"
      data-intensity={intensity}
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#030406]"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 68% 52% at 50% 34%, rgba(12, 34, 42, 0.28) 0%, rgba(14, 18, 24, 0.14) 50%, transparent 80%), radial-gradient(ellipse 48% 42% at 82% 78%, rgba(10, 38, 30, 0.22) 0%, transparent 72%), radial-gradient(ellipse 46% 42% at 16% 74%, rgba(14, 28, 38, 0.20) 0%, transparent 70%)',
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 88% 85% at 50% 50%, transparent 56%, rgba(2, 3, 5, 0.28) 85%, rgba(0, 0, 0, 0.54) 100%)',
        }}
      />
    </div>
  );
});
