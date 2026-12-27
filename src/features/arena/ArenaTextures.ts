import * as THREE from 'three';

const MAX_TEXTURE_CACHE = 16;
const TEXTURE_CACHE = new Map<string, THREE.CanvasTexture>();

function getCachedTexture(
  key: string,
  factory: () => THREE.CanvasTexture
): THREE.CanvasTexture {
  const existing = TEXTURE_CACHE.get(key);
  if (existing) {
    // Refresh LRU order cleanly
    TEXTURE_CACHE.delete(key);
    TEXTURE_CACHE.set(key, existing);
    return existing;
  }
  const tex = factory();
  TEXTURE_CACHE.set(key, tex);
  if (TEXTURE_CACHE.size > MAX_TEXTURE_CACHE) {
    const oldestKey = TEXTURE_CACHE.keys().next().value;
    if (oldestKey !== undefined) {
      const oldest = TEXTURE_CACHE.get(oldestKey);
      TEXTURE_CACHE.delete(oldestKey);
      oldest?.dispose();
    }
  }
  return tex;
}

function createRng(seedInit = 18941) {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/**
 * Procedural weathered concrete / architectural masonry PBR texture
 * adapted from drax-fps surface synthesis for realistic FPS depth.
 */
export function buildConcreteTexture(
  baseHex: string,
  secondaryHex: string,
  seamHex: string,
  repeatX: number,
  repeatY: number,
  seamAlpha = 0.34
): THREE.CanvasTexture {
  const cacheKey = `concrete:${baseHex}:${secondaryHex}:${seamHex}:${repeatX}:${repeatY}:${seamAlpha}`;
  return getCachedTexture(cacheKey, () => {
    const size = 512;
    const half = size / 2;
    const rand = createRng(4011);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      // Base panels (subtle tone shift per quadrant, avoiding toy checkerboard)
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = secondaryHex;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(half, 0, half, half);
      ctx.fillRect(0, half, half, half);
      ctx.globalAlpha = 1;

      // Concrete mineral aggregate speckle
      for (let i = 0; i < 12000; i++) {
        const shade = Math.floor(60 + rand() * 140);
        ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.06 + rand() * 0.1})`;
        ctx.fillRect(rand() * size, rand() * size, rand() * 3 + 0.5, rand() * 3 + 0.5);
      }

      // Subtle expansion seams & corner bolts
      ctx.strokeStyle = seamHex;
      ctx.globalAlpha = seamAlpha;
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, half - 3, half - 3);
      ctx.strokeRect(half + 1.5, 1.5, half - 3, half - 3);
      ctx.strokeRect(1.5, half + 1.5, half - 3, half - 3);
      ctx.strokeRect(half + 1.5, half + 1.5, half - 3, half - 3);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  });
}

/**
 * Brushed steel / industrial deck plating texture adapted from drax-fps metalMap.
 */
export function buildBrushedMetalTexture(
  baseHex: string,
  seamHex: string,
  repeatX: number,
  repeatY: number
): THREE.CanvasTexture {
  const cacheKey = `metal:${baseHex}:${seamHex}:${repeatX}:${repeatY}`;
  return getCachedTexture(cacheKey, () => {
    const size = 512;
    const rand = createRng(9931);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, size, size);

      // Anisotropic brushed metal grain
      for (let i = 0; i < 6500; i++) {
        const a = rand() * 0.12;
        ctx.fillStyle = `rgba(${rand() < 0.5 ? '18,24,32' : '232,238,245'},${a})`;
        ctx.fillRect(rand() * size, rand() * size, rand() * 18 + 2, rand() * 1.5 + 0.4);
      }

      // Precision panel seam lines
      ctx.strokeStyle = seamHex;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      for (let step = 0; step < size; step += 128) {
        ctx.beginPath();
        ctx.moveTo(step, 0);
        ctx.lineTo(step, size);
        ctx.moveTo(0, step);
        ctx.lineTo(size, step);
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  });
}

/**
 * Industrial safety hazard stripe texture for firing deck & loading zones.
 */
export function buildHazardStripeTexture(
  colorA = '#f59e0b',
  colorB = '#181a1f',
  repeatX = 12
): THREE.CanvasTexture {
  const cacheKey = `hazard:${colorA}:${colorB}:${repeatX}`;
  return getCachedTexture(cacheKey, () => {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = colorB;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = colorA;
      for (let i = -size; i < size * 2; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 16, 0);
        ctx.lineTo(i + 16 - size, size);
        ctx.lineTo(i - size, size);
        ctx.closePath();
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, 1);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  });
}
