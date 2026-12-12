import React, { Component, Suspense, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

const NO_RAYCAST: THREE.Object3D['raycast'] = () => {};

export const ENV_GLB_PATHS = {
  gate: '/models/environments/kenney-space/gate.glb',
  wall: '/models/environments/kenney-space/template-wall.glb',
  pillar: '/models/environments/kenney-space/template-detail.glb',
  barrel: '/models/environments/polyhaven/barrel_03_1k.glb',
  crate: '/models/environments/polyhaven/plastic_container_1k.glb',
} as const;

export type EnvGlbKey = keyof typeof ENV_GLB_PATHS;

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
