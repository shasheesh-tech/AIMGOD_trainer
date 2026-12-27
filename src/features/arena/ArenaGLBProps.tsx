import React, { Component, Suspense, useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { ArenaArchetype } from '../../engine/arenas';
import { getArenaThemeDefinition } from '../../engine/arenas';
import type { ArenaTheme } from '../../types';

const NO_RAYCAST: THREE.Object3D['raycast'] = () => {};

export const ENV_GLB_PATHS = {
  gate: '/models/environments/kenney-space/gate.glb',
  wall: '/models/environments/kenney-space/template-wall.glb',
  pillar: '/models/environments/kenney-space/template-detail.glb',
  barrel: '/models/environments/polyhaven/barrel_03_1k.glb',
  crate: '/models/environments/polyhaven/plastic_container_1k.glb',
} as const;

export type EnvGlbKey = keyof typeof ENV_GLB_PATHS;

export function getEnvironmentGlbPathsForArchetype(archetype: ArenaArchetype): string[] {
  switch (archetype) {
    case 'indoor_range':
    case 'industrial_complex':
    case 'outdoor_facility':
      return [ENV_GLB_PATHS.barrel, ENV_GLB_PATHS.crate];
    case 'cosmic_chamber':
    case 'futuristic_facility':
      return [ENV_GLB_PATHS.gate, ENV_GLB_PATHS.wall, ENV_GLB_PATHS.pillar];
    case 'neon_combat':
    default:
      return [];
  }
}

const preloadedEnvThemes = new Set<ArenaTheme>();

/** Preloads all GLB props required by the selected arena biome ahead of live play */
export function preloadEnvironmentAssets(theme: ArenaTheme): void {
  if (preloadedEnvThemes.has(theme)) return;
  preloadedEnvThemes.add(theme);
  const { archetype } = getArenaThemeDefinition(theme);
  for (const path of getEnvironmentGlbPathsForArchetype(archetype)) {
    try {
      useGLTF.preload(path);
    } catch {
      // ignore preload failures; EnvGlbErrorBoundary handles fallback gracefully
    }
  }
}

class EnvGlbErrorBoundary extends Component<
  { fallback?: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback ?? null;
    return this.props.children;
  }
}

const GlbPropInner: React.FC<{
  path: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  tint?: string;
}> = ({ path, position, rotation = [0, 0, 0], scale = 1, tint }) => {
  const { scene } = useGLTF(path);

  const cloned = useMemo(() => {
    const obj = scene.clone(true);
    obj.traverse((child) => {
      child.raycast = NO_RAYCAST;
      child.castShadow = false;
      child.receiveShadow = false;
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh && mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (std.isMeshStandardMaterial) {
            std.envMapIntensity = 1.45;
            if (tint) {
              const clonedMat = std.clone();
              clonedMat.color.lerp(new THREE.Color(tint), 0.35);
              mesh.material = clonedMat;
            }
          }
        });
      }
    });
    return obj;
  }, [scene, tint]);

  const scaleArr: [number, number, number] = Array.isArray(scale)
    ? scale
    : [scale, scale, scale];

  return (
    <primitive
      object={cloned}
      position={position}
      rotation={rotation}
      scale={scaleArr}
    />
  );
};

/**
 * Reusable cached CC0 GLB environment prop wrapper with Suspense & ErrorBoundary fallback.
 * Always disables target raycast interference so clicking targets remains 100% authoritative.
 */
export const EnvGLBProp: React.FC<{
  asset: EnvGlbKey;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  tint?: string;
}> = ({ asset, position, rotation, scale, tint }) => {
  return (
    <EnvGlbErrorBoundary>
      <Suspense fallback={null}>
        <GlbPropInner
          path={ENV_GLB_PATHS[asset]}
          position={position}
          rotation={rotation}
          scale={scale}
          tint={tint}
        />
      </Suspense>
    </EnvGlbErrorBoundary>
  );
};

const ReadyPing: React.FC<{ onReady: () => void }> = ({ onReady }) => {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
};

const GlbWaiter: React.FC<{ paths: string[]; onReady: () => void }> = ({ paths, onReady }) => {
  for (const p of paths) {
    // Wait on each unique biome GLB so onReady fires strictly once all props are decoded
    useGLTF(p);
  }
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
};

/**
 * Suspends invisibly until all GLB props for the active arena biome have resolved (or errored safely),
 * notifying the Arena scene that environment meshes & textures are ready to compile before play.
 */
export const ArenaEnvReadyBarrier: React.FC<{
  archetype: ArenaArchetype;
  onReady: () => void;
}> = ({ archetype, onReady }) => {
  const paths = useMemo(() => getEnvironmentGlbPathsForArchetype(archetype), [archetype]);

  if (paths.length === 0) {
    return <ReadyPing onReady={onReady} />;
  }

  return (
    <EnvGlbErrorBoundary fallback={<ReadyPing onReady={onReady} />}>
      <Suspense fallback={null}>
        <GlbWaiter paths={paths} onReady={onReady} />
      </Suspense>
    </EnvGlbErrorBoundary>
  );
};
