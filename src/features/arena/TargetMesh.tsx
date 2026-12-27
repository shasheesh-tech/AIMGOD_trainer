import React, { useRef, useLayoutEffect, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { TargetShape } from '../../types';

interface TargetMeshProps {
  id: string;
  position: [number, number, number];
  positionsMapRef?: React.MutableRefObject<Map<string, [number, number, number]>>;
  hpRatiosMapRef?: React.MutableRefObject<Map<string, number>>;
  simTimeMsRef?: React.MutableRefObject<number>;
  meshMapRef?: React.MutableRefObject<Map<string, THREE.Mesh>>;
  shape: TargetShape;
  /** Scene-space radius for this target (already converted from mm, mode scale & preset) */
  radius: number;
  customTexture?: THREE.Texture | null;
  targetColor?: string;
  onHit?: (id: string) => void;
  /** Go / No-Go variant */
  variant?: 'standard' | 'decoy';
  /** Switching & priority cues */
  sequenceNumber?: number;
  isPriority?: boolean;
  isDimmed?: boolean;
  /** Reaction window cues (in simulation activeTimeMs scale) */
  expiresAt?: number;
  ttlMs?: number;
  popupOffsetY?: number;
  /** Tracking highlight & HP bar cues */
  isTrackingMode?: boolean;
  hasHpBar?: boolean;
  trackingAlignedIdRef?: React.MutableRefObject<string | null>;
  /** When true, plays a brief non-interactive disappear transition */
  isDying?: boolean;
  hitTime?: number;
  /** Disables R3F cursor click handler when Pointer-Lock center raycasting owns hit detection */
  disablePointerHit?: boolean;
}

const SPAWN_DURATION_S = 0.085;
const SPAWN_START_SCALE = 0.4;
export const HIT_DURATION_S = 0.095;
export const NO_RAYCAST = () => {};

/**
 * Shared unit-radius Three.js geometries cached once at module load
 * so rapid multi-target spawning & object pooling allocate zero WebGL buffers.
 */
export const UNIT_GEOMETRIES = {
  sphere: new THREE.SphereGeometry(1, 36, 36),
  box: new THREE.BoxGeometry(1.7, 1.7, 1.7),
  cylinder: new THREE.CylinderGeometry(1, 1, 0.32, 48),
  torus: new THREE.TorusGeometry(0.7, 0.26, 24, 48),
  diamond: new THREE.OctahedronGeometry(1.1, 0),
  triangle: new THREE.ConeGeometry(1, 2, 3, 1),
  plane: new THREE.PlaneGeometry(2, 2),
  hpBg: new THREE.PlaneGeometry(1, 1),
  hpFill: new THREE.PlaneGeometry(1, 1),
};

const OUTLINE_MAT_ACTIVE = new THREE.MeshBasicMaterial({
  color: '#e2e8f0',
  side: THREE.BackSide,
  transparent: true,
  opacity: 0.72,
  depthWrite: false,
  toneMapped: false,
});

const OUTLINE_MAT_DIMMED = new THREE.MeshBasicMaterial({
  color: '#e2e8f0',
  side: THREE.BackSide,
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
  toneMapped: false,
});

export function resolveTargetColors(
  shape: TargetShape,
  targetColor?: string,
  isDecoy = false,
  priorityAccent = false
): { color: string; emissive: string; isVeryDark: boolean } {
  if (isDecoy) return { color: '#ff2e63', emissive: '#880b2b', isVeryDark: false };
  if (priorityAccent) return { color: '#ffaa00', emissive: '#cc7700', isVeryDark: false };
  if (targetColor && /^#[0-9a-fA-F]{6}$/.test(targetColor)) {
    const c = new THREE.Color(targetColor);
    const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    const isVeryDark = lum < 0.08;
    const em = c.clone().multiplyScalar(isVeryDark ? 0.15 : 0.42);
    return { color: targetColor, emissive: `#${em.getHexString()}`, isVeryDark };
  }
  switch (shape) {
    case 'box':
      return { color: '#ff6b35', emissive: '#9e2a00', isVeryDark: false };
    case 'cylinder':
      return { color: '#ffaa00', emissive: '#996300', isVeryDark: false };
    case 'torus':
      return { color: '#b5179e', emissive: '#6d0c5f', isVeryDark: false };
    case 'diamond':
      return { color: '#4cc9f0', emissive: '#127399', isVeryDark: false };
    case 'triangle':
      return { color: '#00f59b', emissive: '#006b42', isVeryDark: false };
    default:
      return { color: '#00f0ff', emissive: '#006b75', isVeryDark: false };
  }
}

export function resolveShapeGeometry(shape: TargetShape): {
  geometry: THREE.BufferGeometry;
  rotation?: [number, number, number];
} {
  if (shape === 'box') return { geometry: UNIT_GEOMETRIES.box, rotation: [0.28, 0.38, 0] };
  if (shape === 'cylinder') return { geometry: UNIT_GEOMETRIES.cylinder, rotation: [Math.PI / 2, 0, 0] };
  if (shape === 'torus') return { geometry: UNIT_GEOMETRIES.torus };
  if (shape === 'diamond') return { geometry: UNIT_GEOMETRIES.diamond, rotation: [0, 0.4, 0] };
  if (shape === 'triangle') return { geometry: UNIT_GEOMETRIES.triangle };
  return { geometry: UNIT_GEOMETRIES.sphere };
}

const BADGE_TEXTURE_CACHE = new Map<string, THREE.CanvasTexture>();

function getBadgeTexture(label: string, accent: string): THREE.CanvasTexture {
  const key = `${label}_${accent}`;
  const cached = BADGE_TEXTURE_CACHE.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 96, 96);
    ctx.fillStyle = 'rgba(6, 7, 10, 0.88)';
    ctx.beginPath();
    ctx.arc(48, 48, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(48, 48, 34, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 42px Orbitron, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 48, 50);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  BADGE_TEXTURE_CACHE.set(key, tex);
  return tex;
}

let badgeTexturesWarmed = false;

/**
 * Pre-generates the exact switching/decoy/priority CanvasTextures ahead of active play
 * so first spawns never allocate 2D canvases mid-session.
 */
export function warmBadgeTextures(): void {
  if (badgeTexturesWarmed) return;
  badgeTexturesWarmed = true;
  for (let i = 1; i <= 6; i += 1) {
    getBadgeTexture(String(i), '#00f0ff');
    getBadgeTexture(String(i), '#475569');
  }
  getBadgeTexture('★', '#ffaa00');
  getBadgeTexture('×', '#ff2e63');
}

const TargetMeshInner: React.FC<TargetMeshProps> = ({
  id,
  position,
  positionsMapRef,
  hpRatiosMapRef,
  simTimeMsRef,
  meshMapRef,
  shape,
  radius,
  customTexture,
  targetColor,
  onHit,
  variant = 'standard',
  sequenceNumber,
  isPriority = false,
  isDimmed = false,
  expiresAt,
  ttlMs,
  popupOffsetY,
  isTrackingMode = false,
  hasHpBar = false,
  trackingAlignedIdRef,
  isDying = false,
  hitTime,
  disablePointerHit = false,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const stdMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const basicMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const hpFillRef = useRef<THREE.Mesh>(null);

  const spawnWallRef = useRef<number>(performance.now());
  const animCompleteRef = useRef<boolean>(false);

  // Dispose local material instances only on true component unmount
  useEffect(() => {
    const std = stdMatRef.current;
    const basic = basicMatRef.current;
    return () => {
      std?.dispose();
      basic?.dispose();
    };
  }, []);

  const badgeTexture = useMemo(() => {
    if (isDying) return null;
    if (variant === 'decoy') {
      return getBadgeTexture('×', '#ff2e63');
    }
    if (sequenceNumber !== undefined) {
      return getBadgeTexture(
        String(sequenceNumber),
        isDimmed ? '#475569' : '#00f0ff'
      );
    }
    if (isPriority && !isDimmed) {
      return getBadgeTexture('★', '#ffaa00');
    }
    return null;
  }, [isDying, variant, sequenceNumber, isPriority, isDimmed]);

  useLayoutEffect(() => {
    const group = groupRef.current;
    const mesh = meshRef.current;
    if (group) {
      group.position.set(position[0], position[1], position[2]);
      if (isDying) {
        group.scale.setScalar(1);
      } else {
        group.scale.setScalar(SPAWN_START_SCALE);
        spawnWallRef.current = performance.now();
        animCompleteRef.current = false;
      }
    }
    if (mesh && !isDying) {
      mesh.userData.targetId = id;
      const map = meshMapRef?.current;
      if (map) {
        map.set(id, mesh);
        return () => {
          map.delete(id);
        };
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDying, id, shape, customTexture]);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const wallNow = performance.now();

    if (isDying) {
      const simNow = simTimeMsRef?.current ?? wallNow;
      const start = hitTime ?? simNow;
      const elapsed = Math.max(0, (simNow - start) / 1000);
      const t = Math.min(1, elapsed / HIT_DURATION_S);

      const scale =
        t < 0.22
          ? 1 + (t / 0.22) * 0.08
          : Math.max(0.001, 1.08 * (1 - Math.pow((t - 0.22) / 0.78, 2)));
      group.scale.setScalar(scale);

      const opacity = Math.max(0, 1 - Math.pow(t, 1.4));
      if (stdMatRef.current) {
        stdMatRef.current.opacity = opacity;
        stdMatRef.current.emissiveIntensity = 0.95 * (1 - t);
      }
      if (basicMatRef.current) {
        basicMatRef.current.opacity = opacity;
      }
      return;
    }

    const livePos = positionsMapRef?.current.get(id) ?? position;
    const elapsed = Math.max(0, (wallNow - spawnWallRef.current) / 1000);

    let popOffset = 0;
    if (popupOffsetY && elapsed < SPAWN_DURATION_S) {
      const p = Math.min(1, elapsed / SPAWN_DURATION_S);
      const eased = 1 - Math.pow(1 - p, 3);
      popOffset = popupOffsetY * (1 - eased);
    }
    group.position.set(livePos[0], livePos[1] + popOffset, livePos[2]);

    let scale = 1;
    if (!animCompleteRef.current) {
      const progress = Math.min(1, elapsed / SPAWN_DURATION_S);
      const eased = 1 - Math.pow(1 - progress, 3);
      scale = SPAWN_START_SCALE + eased * (1 - SPAWN_START_SCALE);
      if (progress >= 1) animCompleteRef.current = true;
    }
    if (expiresAt !== undefined && ttlMs !== undefined) {
      const activeNow = simTimeMsRef?.current ?? wallNow;
      const rem = expiresAt - activeNow;
      if (rem < 200) {
        scale *= Math.max(0.42, rem / 200);
      }
    }
    group.scale.setScalar(scale);

    if (hasHpBar && hpFillRef.current) {
      const rawRatio = hpRatiosMapRef?.current.get(id) ?? 1;
      const ratio = Math.max(0, Math.min(1, rawRatio));
      const barWidth = Math.max(0.28, radius * 2.1);
      hpFillRef.current.scale.set(Math.max(0.001, barWidth * ratio), 0.058, 1);
      hpFillRef.current.position.x = -(barWidth * (1 - ratio)) / 2;
      hpFillRef.current.visible = ratio > 0.005;
    }

    if (stdMatRef.current) {
      const isAligned =
        isTrackingMode && trackingAlignedIdRef?.current === id;
      const targetOpacity = isDimmed ? 0.34 : 1;
      stdMatRef.current.opacity = targetOpacity;
      stdMatRef.current.emissiveIntensity = isAligned
        ? 0.95
        : variant === 'decoy'
          ? 0.55
          : isPriority && !isDimmed
            ? 0.72
            : isDimmed
              ? 0.1
              : 0.35;
    }
    if (basicMatRef.current) {
      basicMatRef.current.opacity = isDimmed ? 0.36 : 1;
    }
  });

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (isDying || !onHit) return;
    if (typeof e.button === 'number' && e.button !== 0) return;
    e.stopPropagation();
    onHit(id);
  };

  const raycastOverride = isDying ? NO_RAYCAST : undefined;
  const pointerHandler = isDying || disablePointerHit ? undefined : handlePointerDown;
  const isDecoy = variant === 'decoy';
  const priorityAccent = isPriority && !isDimmed && sequenceNumber === undefined;

  const renderMesh = () => {
    if (shape === 'custom' && customTexture && !isDecoy) {
      return (
        <mesh
          ref={meshRef}
          geometry={UNIT_GEOMETRIES.plane}
          scale={radius}
          onPointerDown={pointerHandler}
          raycast={raycastOverride}
        >
          <meshBasicMaterial
            ref={basicMatRef}
            map={customTexture}
            transparent
            alphaTest={0.01}
            side={THREE.DoubleSide}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      );
    }

    const { color, emissive, isVeryDark } = resolveTargetColors(
      shape,
      targetColor,
      isDecoy,
      priorityAccent
    );
    const { geometry, rotation } = resolveShapeGeometry(shape);

    return (
      <>
        <mesh
          ref={meshRef}
          geometry={geometry}
          scale={radius}
          rotation={rotation}
          onPointerDown={pointerHandler}
          raycast={raycastOverride}
        >
          <meshStandardMaterial
            ref={stdMatRef}
            color={color}
            emissive={emissive}
            emissiveIntensity={isDecoy ? 0.55 : isVeryDark ? 0.18 : 0.35}
            transparent
            opacity={isDimmed ? 0.34 : 1}
            depthWrite={!isDimmed}
            roughness={shape === 'diamond' || isVeryDark ? 0.2 : 0.26}
            metalness={isVeryDark ? 0.5 : shape === 'diamond' || shape === 'torus' ? 0.42 : 0.35}
          />
        </mesh>
        {isVeryDark && !isDying && (
          <mesh
            geometry={geometry}
            scale={radius * 1.055}
            rotation={rotation}
            material={isDimmed ? OUTLINE_MAT_DIMMED : OUTLINE_MAT_ACTIVE}
            raycast={NO_RAYCAST}
          />
        )}
      </>
    );
  };

  const hpBarWidth = Math.max(0.28, radius * 2.1);

  return (
    <group ref={groupRef} position={position}>
      {renderMesh()}

      {hasHpBar && !isDying && (
        <group position={[0, radius + 0.16, 0.06]}>
          {/* Transparent depleted track lets the arena show cleanly as HP drops */}
          <mesh
            geometry={UNIT_GEOMETRIES.hpBg}
            position={[0, 0, 0]}
            scale={[hpBarWidth, 0.062, 1]}
            renderOrder={10}
            raycast={NO_RAYCAST}
          >
            <meshBasicMaterial color="#050608" transparent opacity={0.22} depthWrite={false} />
          </mesh>
          {/* Thin crisp perimeter outline (top, bottom, left, right) keeping bar edges legible without hiding transparency */}
          <mesh
            geometry={UNIT_GEOMETRIES.hpBg}
            position={[0, 0.034, 0.002]}
            scale={[hpBarWidth + 0.014, 0.007, 1]}
            renderOrder={11}
            raycast={NO_RAYCAST}
          >
            <meshBasicMaterial color="#e2e8f0" transparent opacity={0.55} depthWrite={false} />
          </mesh>
          <mesh
            geometry={UNIT_GEOMETRIES.hpBg}
            position={[0, -0.034, 0.002]}
            scale={[hpBarWidth + 0.014, 0.007, 1]}
            renderOrder={11}
            raycast={NO_RAYCAST}
          >
            <meshBasicMaterial color="#e2e8f0" transparent opacity={0.55} depthWrite={false} />
          </mesh>
          <mesh
            geometry={UNIT_GEOMETRIES.hpBg}
            position={[-(hpBarWidth + 0.007) / 2, 0, 0.002]}
            scale={[0.007, 0.068, 1]}
            renderOrder={11}
            raycast={NO_RAYCAST}
          >
            <meshBasicMaterial color="#e2e8f0" transparent opacity={0.55} depthWrite={false} />
          </mesh>
          <mesh
            geometry={UNIT_GEOMETRIES.hpBg}
            position={[(hpBarWidth + 0.007) / 2, 0, 0.002]}
            scale={[0.007, 0.068, 1]}
            renderOrder={11}
            raycast={NO_RAYCAST}
          >
            <meshBasicMaterial color="#e2e8f0" transparent opacity={0.55} depthWrite={false} />
          </mesh>
          {/* Vivid red remaining-health fill rendered strictly on top of transparent track */}
          <mesh
            ref={hpFillRef}
            geometry={UNIT_GEOMETRIES.hpFill}
            position={[0, 0, 0.006]}
            scale={[hpBarWidth, 0.058, 1]}
            renderOrder={12}
            raycast={NO_RAYCAST}
          >
            <meshBasicMaterial
              color="#ef4444"
              transparent
              opacity={0.98}
              toneMapped={false}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {badgeTexture && (
        <sprite
          position={[0, radius + (hasHpBar ? 0.28 : 0.14), 0.05]}
          scale={[0.24, 0.24, 1]}
          raycast={NO_RAYCAST}
        >
          <spriteMaterial
            map={badgeTexture}
            transparent
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      )}
    </group>
  );
};

export const TargetMesh = React.memo(TargetMeshInner);
