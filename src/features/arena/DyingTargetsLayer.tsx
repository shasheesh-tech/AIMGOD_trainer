import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { DyingTarget } from '../../engine/simulation';
import type { TargetShape } from '../../types';
import {
  HIT_DURATION_S,
  NO_RAYCAST,
  resolveShapeGeometry,
  resolveTargetColors,
  UNIT_GEOMETRIES,
} from './TargetMesh';

interface DyingTargetsLayerProps {
  dyingQueueRef: React.MutableRefObject<DyingTarget[]>;
  simTimeMsRef: React.MutableRefObject<number>;
  shape: TargetShape;
  baseEffectiveRadius: number;
  customTexture?: THREE.Texture | null;
  targetColor?: string;
  warmupActive?: boolean;
}

const DYING_POOL_SIZE = 8;

interface SlotState {
  active: boolean;
  hitTime: number;
  radiusScale: number;
  isDecoy: boolean;
}

/**
 * Zero-React-re-render pool of pre-allocated dying target meshes.
 * Drains `dyingQueueRef` directly inside `useFrame` so rapid multi-target kills
 * create zero React updates, zero Three.js material allocations, and zero WebGL shader churn.
 */
export const DyingTargetsLayer: React.FC<DyingTargetsLayerProps> = React.memo(({
  dyingQueueRef,
  simTimeMsRef,
  shape,
  baseEffectiveRadius,
  customTexture,
  targetColor,
  warmupActive = false,
}) => {
  const groupRefs = useRef<(THREE.Group | null)[]>([]);
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const stdMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const basicMatRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const slotsRef = useRef<SlotState[]>(
    Array.from({ length: DYING_POOL_SIZE }, () => ({
      active: false,
      hitTime: 0,
      radiusScale: 1,
      isDecoy: false,
    }))
  );
  const nextIdxRef = useRef<number>(0);
  const warmedRef = useRef<boolean>(false);

  const isCustomMode = shape === 'custom' && Boolean(customTexture);
  const { geometry, rotation } = resolveShapeGeometry(shape);
  const stdColors = resolveTargetColors(shape, targetColor, false, false);
  const decoyColors = resolveTargetColors(shape, targetColor, true, false);

  useEffect(() => {
    const stds = stdMatRefs.current;
    const basics = basicMatRefs.current;
    return () => {
      stds.forEach((m) => m?.dispose());
      basics.forEach((m) => m?.dispose());
    };
  }, []);

  useFrame(() => {
    const queue = dyingQueueRef.current;
    const nowSim = simTimeMsRef.current || performance.now();

    // Pre-warm slot[0] shader silently at opacity=0 during countdown
    if (warmupActive && !warmedRef.current && queue.length === 0) {
      warmedRef.current = true;
      const g = groupRefs.current[0];
      const mat = stdMatRefs.current[0];
      const bmat = basicMatRefs.current[0];
      if (g) {
        g.scale.setScalar(0.0001);
        g.visible = true;
      }
      if (mat) mat.opacity = 0;
      if (bmat) bmat.opacity = 0;
      return;
    }

    if (warmedRef.current && !slotsRef.current[0].active) {
      const g0 = groupRefs.current[0];
      if (g0 && g0.visible) g0.visible = false;
    }

    while (queue.length > 0) {
      const dying = queue.shift()!;
      const slotIdx = nextIdxRef.current % DYING_POOL_SIZE;
      nextIdxRef.current += 1;
      const slot = slotsRef.current[slotIdx];
      slot.active = true;
      slot.hitTime = dying.hitTime;
      slot.radiusScale = dying.radiusScale;
      slot.isDecoy = dying.variant === 'decoy';

      const g = groupRefs.current[slotIdx];
      const m = meshRefs.current[slotIdx];
      const stdMat = stdMatRefs.current[slotIdx];
      if (g) {
        g.position.set(dying.position[0], dying.position[1], dying.position[2]);
        g.scale.setScalar(1);
        g.visible = true;
      }
      if (m) {
        m.scale.setScalar(baseEffectiveRadius * dying.radiusScale);
      }
      if (stdMat) {
        const c = slot.isDecoy ? decoyColors : stdColors;
        stdMat.color.set(c.color);
        stdMat.emissive.set(c.emissive);
        stdMat.opacity = 1;
        stdMat.emissiveIntensity = 0.95;
      }
    }

    for (let i = 0; i < DYING_POOL_SIZE; i += 1) {
      const slot = slotsRef.current[i];
      const g = groupRefs.current[i];
      if (!slot.active || !g) continue;

      const elapsed = Math.max(0, (nowSim - slot.hitTime) / 1000);
      const t = Math.min(1, elapsed / HIT_DURATION_S);

      if (t >= 1) {
        slot.active = false;
        g.visible = false;
        continue;
      }

      const scale =
        t < 0.22
          ? 1 + (t / 0.22) * 0.08
          : Math.max(0.001, 1.08 * (1 - Math.pow((t - 0.22) / 0.78, 2)));
      g.scale.setScalar(scale);

      const opacity = Math.max(0, 1 - Math.pow(t, 1.4));
      const stdMat = stdMatRefs.current[i];
      if (stdMat) {
        stdMat.opacity = opacity;
        stdMat.emissiveIntensity = 0.95 * (1 - t);
      }
      const basicMat = basicMatRefs.current[i];
      if (basicMat) {
        basicMat.opacity = opacity;
      }
    }
  });

  return (
    <group name="dying-targets-pool">
      {Array.from({ length: DYING_POOL_SIZE }, (_, idx) => (
        <group
          key={idx}
          ref={(el) => {
            groupRefs.current[idx] = el;
          }}
          visible={false}
        >
          {isCustomMode ? (
            <mesh
              ref={(el) => {
                meshRefs.current[idx] = el;
              }}
              geometry={UNIT_GEOMETRIES.plane}
              scale={baseEffectiveRadius}
              raycast={NO_RAYCAST}
            >
              <meshBasicMaterial
                ref={(el) => {
                  basicMatRefs.current[idx] = el;
                }}
                map={customTexture}
                transparent
                alphaTest={0.01}
                side={THREE.DoubleSide}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          ) : (
            <mesh
              ref={(el) => {
                meshRefs.current[idx] = el;
              }}
              geometry={geometry}
              rotation={rotation}
              scale={baseEffectiveRadius}
              raycast={NO_RAYCAST}
            >
              <meshStandardMaterial
                ref={(el) => {
                  stdMatRefs.current[idx] = el;
                }}
                color={stdColors.color}
                emissive={stdColors.emissive}
                emissiveIntensity={stdColors.isVeryDark ? 0.18 : 0.35}
                transparent
                opacity={1}
                roughness={shape === 'diamond' || stdColors.isVeryDark ? 0.2 : 0.26}
                metalness={stdColors.isVeryDark ? 0.5 : shape === 'diamond' || shape === 'torus' ? 0.42 : 0.35}
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
});
