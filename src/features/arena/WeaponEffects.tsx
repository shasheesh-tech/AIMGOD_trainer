import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { WeaponDefinition } from '../../engine/weapons';
import { NO_RAYCAST } from './WeaponRig';

export interface WeaponShotEvent {
  id: number;
  timeMs: number;
  hit: boolean;
  /** Optional world-space point where the user's ray intersected the target or wall */
  targetPoint?: [number, number, number];
}

interface WeaponEffectsProps {
  weapon: WeaponDefinition;
  muzzleRef: React.RefObject<THREE.Group | null>;
  shotEventRef: React.MutableRefObject<WeaponShotEvent | null>;
  isFpsMode?: boolean;
  warmupActive?: boolean;
}

const CENTER_NDC = new THREE.Vector2(0, 0);
const TRACER_POOL_SIZE = 6;
const TRACER_DURATION_MS = 85;
const IMPACT_DURATION_MS = 160;
const FLASH_DURATION_MS = 55;
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_TARGET_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

interface TracerSlot {
  active: boolean;
  startMs: number;
}

/**
 * Purely visual weapon firing VFX (muzzle flash, tracers, and target/wall impact rings).
 * Does NOT affect target hit detection, pointer raycasting, or scoring.
 */
export const WeaponEffects: React.FC<WeaponEffectsProps> = React.memo(({
  weapon,
  muzzleRef,
  shotEventRef,
  isFpsMode = false,
  warmupActive = false,
}) => {
  const { camera, pointer } = useThree();

  const lastShotIdRef = useRef<number>(0);
  const warmupFramesRef = useRef<number>(0);
  const flashGroupRef = useRef<THREE.Group>(null);
  const flashLightRef = useRef<THREE.PointLight>(null);
  const flashStartRef = useRef<number>(0);

  const tracerMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const tracerSlotsRef = useRef<TracerSlot[]>(
    Array.from({ length: TRACER_POOL_SIZE }, () => ({ active: false, startMs: 0 }))
  );
  const nextSlotRef = useRef<number>(0);

  const impactMeshRef = useRef<THREE.Mesh>(null);
  const impactMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const impactStartRef = useRef<number>(0);
  const impactHitRef = useRef<boolean>(false);

  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const muzzleWorld = useMemo(() => new THREE.Vector3(), []);
  const endWorld = useMemo(() => new THREE.Vector3(), []);
  const dirVec = useMemo(() => new THREE.Vector3(), []);
  const midVec = useMemo(() => new THREE.Vector3(), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);

  const tracerMaterials = useMemo(
    () =>
      Array.from({ length: TRACER_POOL_SIZE }, () => {
        return new THREE.MeshBasicMaterial({
          color: weapon.recoil.tracerColor,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          toneMapped: false,
        });
      }),
    [weapon.recoil.tracerColor]
  );

  const flashCoreMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    []
  );

  const flashHaloMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: weapon.recoil.muzzleColor,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [weapon.recoil.muzzleColor]
  );

  useFrame(() => {
    const now = performance.now();
    const pendingShot = shotEventRef.current;

    // Compile shader programs silently during countdown at opacity=0 before Shot #1
    if (warmupActive && !pendingShot && warmupFramesRef.current < 2) {
      warmupFramesRef.current += 1;
      if (warmupFramesRef.current === 1) {
        if (flashGroupRef.current) {
          flashGroupRef.current.scale.setScalar(0.0001);
          flashGroupRef.current.visible = true;
        }
        flashCoreMat.opacity = 0;
        flashHaloMat.opacity = 0;
        const t0 = tracerMeshRefs.current[0];
        if (t0) {
          t0.scale.setScalar(0.0001);
          t0.visible = true;
        }
        tracerMaterials[0].opacity = 0;
        if (impactMeshRef.current && impactMatRef.current) {
          impactMeshRef.current.scale.setScalar(0.0001);
          impactMeshRef.current.visible = true;
          impactMatRef.current.opacity = 0;
        }
        return;
      }
      if (flashGroupRef.current) flashGroupRef.current.visible = false;
      const t0 = tracerMeshRefs.current[0];
      if (t0) t0.visible = false;
      if (impactMeshRef.current) impactMeshRef.current.visible = false;
      flashCoreMat.opacity = 0.92;
      flashHaloMat.opacity = 0.65;
      return;
    }

    if (pendingShot && pendingShot.id !== lastShotIdRef.current) {
      lastShotIdRef.current = pendingShot.id;
      flashStartRef.current = now;

      // Determine world muzzle tip
      if (muzzleRef.current) {
        muzzleRef.current.getWorldPosition(muzzleWorld);
      } else {
        muzzleWorld.set(0.24, -0.18, camera.position.z - 0.85);
      }

      // Determine visual tracer destination along the active aim ray (center screen in FPS mode)
      if (pendingShot.targetPoint) {
        endWorld.set(...pendingShot.targetPoint);
      } else {
        raycaster.setFromCamera(isFpsMode ? CENTER_NDC : pointer, camera);
        const hitPlane = raycaster.ray.intersectPlane(Z_TARGET_PLANE, endWorld);
        if (!hitPlane || hitPlane.distanceTo(raycaster.ray.origin) > 22) {
          endWorld.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, 10);
        }
      }

      // Activate next pooled tracer aligned from muzzleWorld -> endWorld
      const slotIndex = nextSlotRef.current % TRACER_POOL_SIZE;
      nextSlotRef.current += 1;
      const tracerMesh = tracerMeshRefs.current[slotIndex];
      if (tracerMesh) {
        dirVec.copy(endWorld).sub(muzzleWorld);
        const dist = Math.max(0.2, dirVec.length());
        dirVec.normalize();
        midVec.copy(muzzleWorld).add(endWorld).multiplyScalar(0.5);
        quat.setFromUnitVectors(Y_AXIS, dirVec);

        tracerMesh.position.copy(midVec);
        tracerMesh.quaternion.copy(quat);
        tracerMesh.scale.set(1, dist, 1);
        tracerMesh.visible = true;
        tracerSlotsRef.current[slotIndex] = { active: true, startMs: now };
      }

      // Position subtle impact ring at target/wall point
      if (impactMeshRef.current && impactMatRef.current) {
        impactMeshRef.current.position.copy(endWorld);
        impactMeshRef.current.position.z += 0.04;
        impactMeshRef.current.visible = true;
        impactStartRef.current = now;
        impactHitRef.current = pendingShot.hit;
        impactMatRef.current.color.set(pendingShot.hit ? '#34d399' : '#94a3b8');
      }
    }

    // Animate muzzle flash
    const flashAge = now - flashStartRef.current;
    if (flashGroupRef.current) {
      if (flashStartRef.current > 0 && flashAge < FLASH_DURATION_MS && muzzleRef.current) {
        const progress = flashAge / FLASH_DURATION_MS;
        const scale = weapon.recoil.flashScale * (1.15 - progress * 0.65);
        muzzleRef.current.getWorldPosition(muzzleWorld);
        flashGroupRef.current.position.copy(muzzleWorld);
        flashGroupRef.current.rotation.z = (lastShotIdRef.current * 1.17) % (Math.PI * 2);
        flashGroupRef.current.scale.setScalar(scale);
        flashGroupRef.current.visible = true;

        flashCoreMat.opacity = (1 - progress) * 0.95;
        flashHaloMat.opacity = (1 - progress) * 0.65;

        if (flashLightRef.current) {
          flashLightRef.current.position.copy(muzzleWorld);
          flashLightRef.current.intensity = (1 - progress) * 1.8;
        }
      } else {
        flashGroupRef.current.visible = false;
        if (flashLightRef.current) {
          flashLightRef.current.intensity = 0;
        }
      }
    }

    // Animate pooled tracers
    for (let i = 0; i < TRACER_POOL_SIZE; i += 1) {
      const slot = tracerSlotsRef.current[i];
      const mesh = tracerMeshRefs.current[i];
      if (!slot.active || !mesh) continue;

      const age = now - slot.startMs;
      if (age >= TRACER_DURATION_MS) {
        slot.active = false;
        mesh.visible = false;
        tracerMaterials[i].opacity = 0;
      } else {
        const t = 1 - age / TRACER_DURATION_MS;
        tracerMaterials[i].opacity = t * t * 0.72;
      }
    }

    // Animate impact feedback ring
    if (impactMeshRef.current && impactMatRef.current && impactStartRef.current > 0) {
      const age = now - impactStartRef.current;
      if (age >= IMPACT_DURATION_MS) {
        impactMeshRef.current.visible = false;
      } else {
        const p = age / IMPACT_DURATION_MS;
        const baseScale = impactHitRef.current ? 0.14 : 0.08;
        impactMeshRef.current.scale.setScalar(baseScale + p * (impactHitRef.current ? 0.28 : 0.12));
        impactMatRef.current.opacity = (1 - p) * (impactHitRef.current ? 0.75 : 0.35);
      }
    }
  });

  return (
    <group name="weapon-effects-layer">
      {/* Subtle short-range muzzle flash light */}
      <pointLight
        ref={flashLightRef}
        color={weapon.recoil.muzzleColor}
        intensity={0}
        distance={1.8}
        decay={2}
      />

      {/* Starburst + core muzzle flash */}
      <group ref={flashGroupRef} visible={false}>
        <mesh material={flashCoreMat} raycast={NO_RAYCAST} frustumCulled={false}>
          <sphereGeometry args={[0.35, 8, 8]} />
        </mesh>
        <mesh material={flashHaloMat} raycast={NO_RAYCAST} frustumCulled={false}>
          <planeGeometry args={[1.65, 0.36]} />
        </mesh>
        <mesh
          rotation={[0, 0, Math.PI / 2]}
          material={flashHaloMat}
          raycast={NO_RAYCAST}
          frustumCulled={false}
        >
          <planeGeometry args={[1.65, 0.36]} />
        </mesh>
        <mesh
          rotation={[0, 0, Math.PI / 4]}
          material={flashHaloMat}
          raycast={NO_RAYCAST}
          frustumCulled={false}
        >
          <planeGeometry args={[1.1, 0.24]} />
        </mesh>
      </group>

      {/* Pooled ballistic tracer beams */}
      {tracerMaterials.map((mat, index) => (
        <mesh
          key={index}
          ref={(el) => {
            tracerMeshRefs.current[index] = el;
          }}
          visible={false}
          material={mat}
          raycast={NO_RAYCAST}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        >
          <cylinderGeometry args={[0.0045, 0.0075, 1, 6]} />
        </mesh>
      ))}

      {/* Subtle impact ring at shot point */}
      <mesh
        ref={impactMeshRef}
        visible={false}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <ringGeometry args={[0.72, 1.0, 20]} />
        <meshBasicMaterial
          ref={impactMatRef}
          color="#34d399"
          transparent
          opacity={0}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
});
