import React, { Component, Suspense, useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { WeaponDefinition } from '../../engine/weapons';
import { WEAPON_LIST } from '../../engine/weapons';
import { NO_RAYCAST } from './WeaponRig';

const preloadedWeapons = new Set<string>();

/** Preloads weapon GLB assets cleanly once (prioritizing the equipped weapon when specified) */
export function preloadWeaponModels(onlyWeaponId?: WeaponDefinition['id']): void {
  for (const weapon of WEAPON_LIST) {
    if (onlyWeaponId && weapon.id !== onlyWeaponId) continue;
    if (preloadedWeapons.has(weapon.id) || !weapon.modelPath) continue;
    preloadedWeapons.add(weapon.id);
    try {
      useGLTF.preload(weapon.modelPath);
    } catch {
      // Fallback modular weapons remain ready if preload fails
    }
  }
}

interface WeaponMeshProps {
  weapon: WeaponDefinition;
  onReady?: () => void;
}

const MAT_DARK_STEEL = new THREE.MeshStandardMaterial({
  color: '#202630',
  roughness: 0.36,
  metalness: 0.82,
});

const MAT_MATTE_POLYMER = new THREE.MeshStandardMaterial({
  color: '#161a20',
  roughness: 0.72,
  metalness: 0.18,
});

const MAT_GUNMETAL = new THREE.MeshStandardMaterial({
  color: '#3a4250',
  roughness: 0.32,
  metalness: 0.85,
});

const MAT_CARBON_RAIL = new THREE.MeshStandardMaterial({
  color: '#282e38',
  roughness: 0.52,
  metalness: 0.55,
});

const MAT_SCOPE_GLASS = new THREE.MeshStandardMaterial({
  color: '#38bdf8',
  emissive: '#0c4a6e',
  emissiveIntensity: 0.35,
  roughness: 0.1,
  metalness: 0.9,
});

const MAT_DMR_GLASS = new THREE.MeshStandardMaterial({
  color: '#fbbf24',
  emissive: '#78350f',
  emissiveIntensity: 0.25,
  roughness: 0.12,
  metalness: 0.88,
});

const MAT_SIGHT_DOT = new THREE.MeshStandardMaterial({
  color: '#e2e8f0',
  emissive: '#94a3b8',
  emissiveIntensity: 0.75,
  roughness: 0.2,
});

/** Shared helper that attaches NO_RAYCAST, disables shadows/culling, and ensures untextured dark metals stay readable under arena/hangar lighting */
function sanitizeWeaponObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    obj.raycast = NO_RAYCAST;
    obj.castShadow = false;
    obj.receiveShadow = false;
    obj.frustumCulled = false;

    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std && std.isMeshStandardMaterial && !std.map) {
          if (std.metalness > 0.55) std.metalness = 0.55;
          if (std.roughness > 0.55) std.roughness = 0.42;
          const lum = 0.2126 * std.color.r + 0.7152 * std.color.g + 0.0722 * std.color.b;
          if (lum < 0.06) {
            std.color.setRGB(
              Math.max(std.color.r, 0.14),
              Math.max(std.color.g, 0.155),
              Math.max(std.color.b, 0.175)
            );
          }
          std.needsUpdate = true;
        }
      });
    }
  });
}

interface GLBErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface GLBErrorBoundaryState {
  hasError: boolean;
}

class WeaponGLBErrorBoundary extends Component<GLBErrorBoundaryProps, GLBErrorBoundaryState> {
  state: GLBErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): GLBErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Fallback modular weapon renders seamlessly if GLB fails to load
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const GLBWeaponModel: React.FC<{
  path: string;
  targetLength: number;
  modelRotation: [number, number, number];
}> = React.memo(({ path, targetLength, modelRotation }) => {
  const gltf = useGLTF(path);

  const normalizedScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const container = new THREE.Group();
    const rotGroup = new THREE.Group();
    rotGroup.rotation.set(...modelRotation);
    rotGroup.add(clone);
    container.add(rotGroup);

    container.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(container);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = targetLength / maxDim;

    rotGroup.position.set(-center.x, -center.y, -center.z);
    container.scale.setScalar(scale);
    sanitizeWeaponObject(container);
    return container;
  }, [gltf.scene, targetLength, modelRotation]);

  return <primitive object={normalizedScene} />;
});

/** Multi-part PBR Tactical Pistol (MK-9 Sidearm) — barrel faces -Z */
export const ModularPistolMesh: React.FC = () => {
  return (
    <group name="modular-pistol">
      {/* Upper machined slide */}
      <mesh
        position={[0, 0.044, -0.02]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.036, 0.034, 0.255]} />
      </mesh>
      {/* Top chamfered slide rib */}
      <mesh
        position={[0, 0.062, -0.022]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.024, 0.006, 0.245]} />
      </mesh>
      {/* Exposed precision barrel tip */}
      <mesh
        position={[0, 0.044, -0.155]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.0095, 0.0095, 0.032, 12]} />
      </mesh>
      {/* Rear 2-dot iron sight + front blade */}
      <mesh
        position={[-0.01, 0.069, 0.095]}
        material={MAT_SIGHT_DOT}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.007, 0.008, 0.01]} />
      </mesh>
      <mesh
        position={[0.01, 0.069, 0.095]}
        material={MAT_SIGHT_DOT}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.007, 0.008, 0.01]} />
      </mesh>
      <mesh
        position={[0, 0.07, -0.135]}
        material={MAT_SIGHT_DOT}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.005, 0.009, 0.01]} />
      </mesh>
      {/* Lower polymer frame & dust cover rail */}
      <mesh
        position={[0, 0.018, -0.025]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.033, 0.024, 0.23]} />
      </mesh>
      {/* Underbarrel tactical accessory rail */}
      <mesh
        position={[0, 0.004, -0.1]}
        material={MAT_CARBON_RAIL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.025, 0.012, 0.065]} />
      </mesh>
      {/* Trigger guard & curved trigger */}
      <mesh
        position={[0, -0.01, 0.005]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.012, 0.008, 0.056]} />
      </mesh>
      <mesh
        position={[0, 0.002, -0.022]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.012, 0.028, 0.008]} />
      </mesh>
      <mesh
        position={[0, 0.002, 0.008]}
        rotation={[0.35, 0, 0]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.006, 0.02, 0.007]} />
      </mesh>
      {/* Angled pistol grip */}
      <mesh
        position={[0, -0.048, 0.072]}
        rotation={[-0.3, 0, 0]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.033, 0.115, 0.048]} />
      </mesh>
      {/* Magazine baseplate */}
      <mesh
        position={[0, -0.105, 0.088]}
        rotation={[-0.3, 0, 0]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.036, 0.015, 0.052]} />
      </mesh>
    </group>
  );
};

/** Multi-part PBR Assault Rifle fallback if GLB fails or while loading */
export const ModularAssaultRifleMesh: React.FC = () => {
  return (
    <group name="modular-assault-rifle">
      {/* Upper + lower receiver */}
      <mesh
        position={[0, 0.02, 0.02]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.048, 0.068, 0.23]} />
      </mesh>
      {/* M-LOK / Quad-rail handguard */}
      <mesh
        position={[0, 0.026, -0.165]}
        material={MAT_CARBON_RAIL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.046, 0.056, 0.18]} />
      </mesh>
      {/* Barrel + flash hider */}
      <mesh
        position={[0, 0.028, -0.295]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.01, 0.011, 0.11, 12]} />
      </mesh>
      {/* Holo optic housing */}
      <mesh
        position={[0, 0.078, -0.01]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.042, 0.042, 0.072]} />
      </mesh>
      {/* Curved magazine */}
      <mesh
        position={[0, -0.072, -0.045]}
        rotation={[0.2, 0, 0]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.028, 0.13, 0.054]} />
      </mesh>
      {/* Pistol grip */}
      <mesh
        position={[0, -0.06, 0.095]}
        rotation={[-0.36, 0, 0]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.032, 0.105, 0.044]} />
      </mesh>
      {/* Buffer tube + collapsible stock */}
      <mesh
        position={[0, 0.025, 0.21]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.015, 0.015, 0.16, 12]} />
      </mesh>
      <mesh
        position={[0, 0.004, 0.25]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.04, 0.092, 0.11]} />
      </mesh>
    </group>
  );
};

/** Multi-part PBR Sniper Rifle (L96 Precision Bolt Platform) — barrel faces -Z */
export const ModularSniperMesh: React.FC = () => {
  return (
    <group name="modular-sniper-rifle">
      {/* Precision chassis receiver */}
      <mesh
        position={[0, 0.015, 0.02]}
        material={MAT_CARBON_RAIL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.046, 0.062, 0.26]} />
      </mesh>
      {/* Bolt handle knob */}
      <mesh
        position={[0.034, 0.036, 0.075]}
        rotation={[0, 0, -0.5]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.007, 0.01, 0.038, 10]} />
      </mesh>
      {/* Forend chassis */}
      <mesh
        position={[0, 0.008, -0.16]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.042, 0.042, 0.18]} />
      </mesh>
      {/* Long fluted heavy barrel */}
      <mesh
        position={[0, 0.03, -0.24]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.012, 0.015, 0.36, 14]} />
      </mesh>
      {/* Heavy dual-chamber muzzle brake */}
      <mesh
        position={[0, 0.03, -0.425]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.032, 0.028, 0.056]} />
      </mesh>
      {/* Monolithic top Picatinny rail */}
      <mesh
        position={[0, 0.052, -0.02]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.024, 0.012, 0.22]} />
      </mesh>
      {/* Dual scope mounts */}
      <mesh
        position={[0, 0.074, 0.04]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.032, 0.034, 0.022]} />
      </mesh>
      <mesh
        position={[0, 0.074, -0.055]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.032, 0.034, 0.022]} />
      </mesh>
      {/* Telescopic scope main tube */}
      <mesh
        position={[0, 0.095, -0.008]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.018, 0.018, 0.18, 16]} />
      </mesh>
      {/* Scope objective bell (front) */}
      <mesh
        position={[0, 0.095, -0.11]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.028, 0.02, 0.055, 16]} />
      </mesh>
      {/* Scope eyepiece bell (rear) */}
      <mesh
        position={[0, 0.095, 0.095]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.022, 0.024, 0.05, 16]} />
      </mesh>
      {/* Coated optical glass discs */}
      <mesh
        position={[0, 0.095, 0.121]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_SCOPE_GLASS}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.02, 0.02, 0.003, 16]} />
      </mesh>
      {/* Scope elevation & windage turrets */}
      <mesh
        position={[0, 0.12, -0.008]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.012, 0.012, 0.018, 12]} />
      </mesh>
      <mesh
        position={[0.024, 0.095, -0.008]}
        rotation={[0, 0, Math.PI / 2]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.011, 0.011, 0.016, 12]} />
      </mesh>
      {/* Detachable 5-rd box magazine */}
      <mesh
        position={[0, -0.042, -0.015]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.032, 0.058, 0.072]} />
      </mesh>
      {/* Folded bipod legs under forend */}
      <mesh
        position={[-0.02, -0.022, -0.17]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.007, 0.007, 0.12, 10]} />
      </mesh>
      <mesh
        position={[0.02, -0.022, -0.17]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.007, 0.007, 0.12, 10]} />
      </mesh>
      {/* Pistol grip + Precision thumbhole buttstock */}
      <mesh
        position={[0, -0.046, 0.14]}
        rotation={[-0.32, 0, 0]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.034, 0.098, 0.046]} />
      </mesh>
      <mesh
        position={[0, 0.01, 0.25]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.038, 0.075, 0.22]} />
      </mesh>
      {/* Raised cheek rest */}
      <mesh
        position={[0, 0.052, 0.255]}
        material={MAT_CARBON_RAIL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.04, 0.022, 0.11]} />
      </mesh>
    </group>
  );
};

/** Multi-part PBR Designated Marksman Rifle (M14 DMR-X) — barrel faces -Z */
export const ModularDmrMesh: React.FC = () => {
  return (
    <group name="modular-dmr-rifle">
      {/* Billet upper/lower receiver */}
      <mesh
        position={[0, 0.018, 0.015]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.048, 0.064, 0.24]} />
      </mesh>
      {/* Ventilated M-LOK handguard shroud */}
      <mesh
        position={[0, 0.024, -0.175]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.044, 0.052, 0.22]} />
      </mesh>
      {/* Full-length top rail */}
      <mesh
        position={[0, 0.054, -0.06]}
        material={MAT_CARBON_RAIL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.024, 0.01, 0.38]} />
      </mesh>
      {/* Heavy marksman barrel + multi-port compensator */}
      <mesh
        position={[0, 0.028, -0.31]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.012, 0.013, 0.13, 12]} />
      </mesh>
      <mesh
        position={[0, 0.028, -0.375]}
        material={MAT_GUNMETAL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.026, 0.024, 0.042]} />
      </mesh>
      {/* Cantilever mount + LPVO Marksman optic */}
      <mesh
        position={[0, 0.072, -0.025]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.028, 0.028, 0.075]} />
      </mesh>
      <mesh
        position={[0, 0.092, -0.025]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_DARK_STEEL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.017, 0.017, 0.165, 16]} />
      </mesh>
      <mesh
        position={[0, 0.092, 0.06]}
        rotation={[Math.PI / 2, 0, 0]}
        material={MAT_DMR_GLASS}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.015, 0.015, 0.004, 14]} />
      </mesh>
      {/* Straight 20-rd marksman box mag */}
      <mesh
        position={[0, -0.052, -0.035]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.03, 0.105, 0.064]} />
      </mesh>
      {/* Angled foregrip under shroud */}
      <mesh
        position={[0, -0.016, -0.165]}
        rotation={[0.35, 0, 0]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.026, 0.038, 0.052]} />
      </mesh>
      {/* Grip + DMR skeletal adjustable stock */}
      <mesh
        position={[0, -0.054, 0.125]}
        rotation={[-0.34, 0, 0]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.033, 0.102, 0.045]} />
      </mesh>
      <mesh
        position={[0, 0.016, 0.235]}
        material={MAT_MATTE_POLYMER}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.036, 0.072, 0.195]} />
      </mesh>
      <mesh
        position={[0, 0.056, 0.24]}
        material={MAT_CARBON_RAIL}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <boxGeometry args={[0.038, 0.016, 0.095]} />
      </mesh>
    </group>
  );
};

/** Renders the modular Three.js weapon mesh matching the WeaponId */
export const ModularWeaponFallback: React.FC<WeaponMeshProps> = ({ weapon }) => {
  switch (weapon.id) {
    case 'pistol':
      return <ModularPistolMesh />;
    case 'sniper':
      return <ModularSniperMesh />;
    case 'dmr':
      return <ModularDmrMesh />;
    case 'assault_rifle':
    default:
      return <ModularAssaultRifleMesh />;
  }
};

const WeaponReadySignal: React.FC<{ onReady?: () => void }> = ({ onReady }) => {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  return null;
};

/**
 * Renders either the approved GLB asset (with Suspense + ErrorBoundary fallback)
 * or the clean modular PBR Three.js weapon model.
 */
export const WeaponModelContent: React.FC<WeaponMeshProps> = React.memo(({ weapon, onReady }) => {
  const fallback = useMemo(() => <ModularWeaponFallback weapon={weapon} />, [weapon]);

  if (!weapon.modelPath) {
    return (
      <>
        {fallback}
        <WeaponReadySignal onReady={onReady} />
      </>
    );
  }

  return (
    <WeaponGLBErrorBoundary
      fallback={
        <>
          {fallback}
          <WeaponReadySignal onReady={onReady} />
        </>
      }
    >
      <Suspense fallback={fallback}>
        <GLBWeaponModel
          path={weapon.modelPath}
          targetLength={weapon.targetLength}
          modelRotation={weapon.modelRotation}
        />
        <WeaponReadySignal onReady={onReady} />
      </Suspense>
    </WeaponGLBErrorBoundary>
  );
});
