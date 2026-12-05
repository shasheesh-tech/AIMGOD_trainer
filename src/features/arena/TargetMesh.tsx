import React, { useRef, useLayoutEffect, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { TargetShape } from '../../types';

interface TargetMeshProps {
  id: string;
  position: [number, number, number];
  positionsMapRef?: React.MutableRefObject<Map<string, [number, number, number]>>;
  meshMapRef?: React.MutableRefObject<Map<string, THREE.Mesh>>;
  shape: TargetShape;
  /** Scene-space radius for this target (already converted from mm & mode scale) */
  radius: number;
  customTexture?: THREE.Texture | null;
  onHit?: (id: string) => void;
  /** Switching & priority cues */
  sequenceNumber?: number;
  isPriority?: boolean;
  isDimmed?: boolean;
  /** Reaction window cues */
  expiresAt?: number;
  ttlMs?: number;
  popupOffsetY?: number;
  /** Tracking highlight ref */
  isTrackingMode?: boolean;
  trackingAlignedIdRef?: React.MutableRefObject<string | null>;
  /** When true, plays a brief non-interactive disappear transition */
  isDying?: boolean;
  hitTime?: number;
}

const SPAWN_DURATION_S = 0.085;
const SPAWN_START_SCALE = 0.4;
const HIT_DURATION_S = 0.095;
const NO_RAYCAST = () => {};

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
    ctx.fillStyle = 'rgba(6, 7, 10, 0.85)';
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

const TargetMeshInner: React.FC<TargetMeshProps> = ({
  id,
  position,
  positionsMapRef,
  meshMapRef,
  shape,
  radius,
  customTexture,
  onHit,
  sequenceNumber,
  isPriority = false,
  isDimmed = false,
  expiresAt,
  ttlMs,
  popupOffsetY,
  isTrackingMode = false,
  trackingAlignedIdRef,
  isDying = false,
  hitTime,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const stdMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const basicMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const spawnTimeRef = useRef<number>(performance.now());
  const animCompleteRef = useRef<boolean>(false);

  // Register mesh for tracking raycasts and store targetId in userData
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || isDying) return;
    mesh.userData.targetId = id;
    const map = meshMapRef?.current;
    if (map) {
      map.set(id, mesh);
      return () => {
        map.delete(id);
      };
    }
  }, [id, isDying, meshMapRef, shape, customTexture]);

  const badgeTexture = useMemo(() => {
    if (isDying) return null;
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
  }, [isDying, sequenceNumber, isPriority, isDimmed]);

  // Set deterministic initial scale before paint to prevent spawn flicker
  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    group.position.set(position[0], position[1], position[2]);
    if (isDying) {
      group.scale.setScalar(1);
    } else {
      group.scale.setScalar(SPAWN_START_SCALE);
      spawnTimeRef.current = performance.now();
      animCompleteRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDying]);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const now = performance.now();

    if (isDying) {
      const start = hitTime ?? spawnTimeRef.current;
      const elapsed = Math.max(0, (now - start) / 1000);
      const t = Math.min(1, elapsed / HIT_DURATION_S);

      const scale =
        t < 0.22
          ? 1 + (t / 0.22) * 0.08
          : Math.max(0.001, 1.08 * (1 - Math.pow((t - 0.22) / 0.78, 2)));
      group.scale.setScalar(scale);

      const opacity = Math.max(0, 1 - Math.pow(t, 1.4));
      if (stdMatRef.current) {
        if (!stdMatRef.current.transparent) {
          stdMatRef.current.transparent = true;
          stdMatRef.current.needsUpdate = true;
        }
        stdMatRef.current.opacity = opacity;
        stdMatRef.current.emissiveIntensity = 0.95 * (1 - t);
      }
      if (basicMatRef.current) {
        basicMatRef.current.opacity = opacity;
      }
      return;
    }

    // Sync live frame position from simulation engine without React re-renders
    const livePos = positionsMapRef?.current.get(id) ?? position;
    const elapsed = Math.max(0, (now - spawnTimeRef.current) / 1000);

    let popOffset = 0;
    if (popupOffsetY && elapsed < SPAWN_DURATION_S) {
      const p = Math.min(1, elapsed / SPAWN_DURATION_S);
      const eased = 1 - Math.pow(1 - p, 3);
      popOffset = popupOffsetY * (1 - eased);
    }
    group.position.set(livePos[0], livePos[1] + popOffset, livePos[2]);

    // Scale animation (spawn pop-in + optional urgency shrink in final 180ms)
    let scale = 1;
    if (!animCompleteRef.current) {
      const progress = Math.min(1, elapsed / SPAWN_DURATION_S);
      const eased = 1 - Math.pow(1 - progress, 3);
      scale = SPAWN_START_SCALE + eased * (1 - SPAWN_START_SCALE);
      if (progress >= 1) animCompleteRef.current = true;
    }
    if (expiresAt !== undefined && ttlMs !== undefined) {
      const rem = expiresAt - now;
      if (rem < 180) {
        scale *= Math.max(0.45, rem / 180);
      }
    }
    group.scale.setScalar(scale);

    // Apply switching dim / priority / tracking alignment material state cleanly
    if (stdMatRef.current) {
      const isAligned =
        isTrackingMode && trackingAlignedIdRef?.current === id;
      const targetOpacity = isDimmed ? 0.34 : 1;
      if (stdMatRef.current.transparent !== (targetOpacity < 1)) {
        stdMatRef.current.transparent = targetOpacity < 1;
        stdMatRef.current.needsUpdate = true;
      }
      stdMatRef.current.opacity = targetOpacity;
      stdMatRef.current.emissiveIntensity = isAligned
        ? 0.95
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
  const pointerHandler = isDying ? undefined : handlePointerDown;

  const renderMesh = () => {
    if (shape === 'custom' && customTexture) {
      return (
        <mesh
          ref={meshRef}
          onPointerDown={pointerHandler}
          raycast={raycastOverride}
        >
          <planeGeometry args={[radius * 2, radius * 2]} />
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

    switch (shape) {
      case 'box':
        return (
          <mesh
            ref={meshRef}
            onPointerDown={pointerHandler}
            raycast={raycastOverride}
            rotation={[0.28, 0.38, 0]}
          >
            <boxGeometry args={[radius * 1.7, radius * 1.7, radius * 1.7]} />
            <meshStandardMaterial
              ref={stdMatRef}
              color={isPriority && !isDimmed && sequenceNumber === undefined ? '#ffaa00' : '#ff6b35'}
              emissive={isPriority && !isDimmed && sequenceNumber === undefined ? '#cc7700' : '#9e2a00'}
              emissiveIntensity={0.35}
              roughness={0.28}
              metalness={0.35}
            />
          </mesh>
        );

      case 'cylinder':
        return (
          <mesh
            ref={meshRef}
            onPointerDown={pointerHandler}
            raycast={raycastOverride}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[radius, radius, radius * 0.32, 64]} />
            <meshStandardMaterial
              ref={stdMatRef}
              color="#ffaa00"
              emissive="#996300"
              emissiveIntensity={0.35}
              roughness={0.28}
              metalness={0.35}
            />
          </mesh>
        );

      case 'torus':
        return (
          <mesh
            ref={meshRef}
            onPointerDown={pointerHandler}
            raycast={raycastOverride}
          >
            <torusGeometry args={[radius * 0.7, radius * 0.26, 28, 64]} />
            <meshStandardMaterial
              ref={stdMatRef}
              color={isPriority && !isDimmed && sequenceNumber === undefined ? '#ffaa00' : '#b5179e'}
              emissive={isPriority && !isDimmed && sequenceNumber === undefined ? '#cc7700' : '#6d0c5f'}
              emissiveIntensity={0.4}
              roughness={0.25}
              metalness={0.4}
            />
          </mesh>
        );

      case 'diamond':
        return (
          <mesh
            ref={meshRef}
            onPointerDown={pointerHandler}
            raycast={raycastOverride}
            rotation={[0, 0.4, 0]}
          >
            <octahedronGeometry args={[radius * 1.1, 0]} />
            <meshStandardMaterial
              ref={stdMatRef}
              color={isPriority && !isDimmed && sequenceNumber === undefined ? '#ffaa00' : '#4cc9f0'}
              emissive={isPriority && !isDimmed && sequenceNumber === undefined ? '#cc7700' : '#127399'}
              emissiveIntensity={0.35}
              roughness={0.2}
              metalness={0.45}
            />
          </mesh>
        );

      case 'triangle':
        return (
          <mesh
            ref={meshRef}
            onPointerDown={pointerHandler}
            raycast={raycastOverride}
            rotation={[0, 0, 0]}
          >
            <coneGeometry args={[radius, radius * 2, 3, 1]} />
            <meshStandardMaterial
              ref={stdMatRef}
              color={isPriority && !isDimmed && sequenceNumber === undefined ? '#ffaa00' : '#00f59b'}
              emissive={isPriority && !isDimmed && sequenceNumber === undefined ? '#cc7700' : '#006b42'}
              emissiveIntensity={0.35}
              roughness={0.28}
              metalness={0.35}
            />
          </mesh>
        );

      default:
        return (
          <mesh
            ref={meshRef}
            onPointerDown={pointerHandler}
            raycast={raycastOverride}
          >
            <sphereGeometry args={[radius, 48, 48]} />
            <meshStandardMaterial
              ref={stdMatRef}
              color={isPriority && !isDimmed && sequenceNumber === undefined ? '#ffaa00' : '#00f0ff'}
              emissive={isPriority && !isDimmed && sequenceNumber === undefined ? '#cc7700' : '#006b75'}
              emissiveIntensity={0.35}
              roughness={0.25}
              metalness={0.35}
            />
          </mesh>
        );
    }
  };

  return (
    <group ref={groupRef} position={position}>
      {renderMesh()}

      {/* Non-blocking sprite label for Switching sequence numbers or Priority star */}
      {badgeTexture && (
        <sprite
          position={[0, radius + 0.14, 0.05]}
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
