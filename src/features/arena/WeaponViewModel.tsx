import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getWeaponDefinition } from '../../engine/weapons';
import type { WeaponId } from '../../types';
import { TacticalArmsRig } from './WeaponRig';
import { WeaponModelContent } from './WeaponMeshes';
import { WeaponEffects, type WeaponShotEvent } from './WeaponEffects';

interface WeaponViewModelProps {
  weaponId: WeaponId;
  shotEventRef: React.MutableRefObject<WeaponShotEvent | null>;
  isFpsMode?: boolean;
  onWeaponReady?: () => void;
  warmupActive?: boolean;
}

/**
 * First-person camera-synced weapon viewmodel with two-handed tactical rig,
 * recoil recovery, and muzzle/tracer VFX.
 * In FPS Pointer Lock mode, locks rigidly to camera orientation without cursor drift.
 */
export const WeaponViewModel: React.FC<WeaponViewModelProps> = ({
  weaponId,
  shotEventRef,
  isFpsMode = false,
  onWeaponReady,
  warmupActive = false,
}) => {
  const weapon = getWeaponDefinition(weaponId);

  const cameraRootRef = useRef<THREE.Group>(null);
  const hipRigRef = useRef<THREE.Group>(null);
  const weaponPivotRef = useRef<THREE.Group>(null);
  const muzzleRef = useRef<THREE.Group>(null);

  const lastShotIdRef = useRef<number>(0);
  const recoilRef = useRef({
    z: 0,
    y: 0,
    pitch: 0,
    roll: 0,
    swapDrop: -0.14,
  });
  const swayRef = useRef({
    x: 0,
    y: 0,
    aimYaw: weapon.hipRotation[1],
    aimPitch: weapon.hipRotation[0],
  });

  // Trigger brief draw-up ease when switching weapons
  useEffect(() => {
    recoilRef.current.swapDrop = -0.12;
  }, [weaponId]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const { camera, pointer } = state;

    // 1. Sync root strictly to active camera world transform
    if (cameraRootRef.current) {
      cameraRootRef.current.position.copy(camera.position);
      cameraRootRef.current.quaternion.copy(camera.quaternion);
    }

    // 2. Consume shot event for visual recoil kick
    const shot = shotEventRef.current;
    if (shot && shot.id !== lastShotIdRef.current) {
      lastShotIdRef.current = shot.id;
      const r = weapon.recoil;
      const rollSign = shot.id % 2 === 0 ? 1 : -1;
      recoilRef.current.z = Math.min(r.kickBack * 1.45, recoilRef.current.z + r.kickBack);
      recoilRef.current.y = Math.min(r.kickUp * 1.45, recoilRef.current.y + r.kickUp);
      recoilRef.current.pitch = Math.min(r.kickPitch * 1.45, recoilRef.current.pitch + r.kickPitch);
      recoilRef.current.roll = rollSign * r.kickRoll;
    }

    // 3. Smooth spring decay toward rest pose
    const decay = Math.exp(-weapon.recoil.recoverySpeed * dt);
    recoilRef.current.z *= decay;
    recoilRef.current.y *= decay;
    recoilRef.current.pitch *= decay;
    recoilRef.current.roll *= decay;
    recoilRef.current.swapDrop *= Math.exp(-14 * dt);

    // 4. Aim pose coupling: fixed stance locked to view in FPS mode, or cursor-coupled in free-cursor mode
    let targetShiftX = 0;
    let targetShiftY = 0;
    let targetYaw = weapon.hipRotation[1];
    let targetPitch = weapon.hipRotation[0];
    let pointerRoll = 0;

    if (!isFpsMode) {
      const persp = camera as THREE.PerspectiveCamera;
      const fovRad = THREE.MathUtils.degToRad(persp.fov ?? 50);
      const aspect = persp.aspect || 16 / 9;
      const aimDepth = 7.5; // target arena plane distance ahead of camera
      const halfH = Math.tan(fovRad * 0.5) * aimDepth;
      const halfW = halfH * aspect;

      targetShiftX = pointer.x * 0.145;
      targetShiftY = pointer.y * 0.095;

      const pivotCamX = weapon.hipPosition[0] + targetShiftX;
      const pivotCamY = weapon.hipPosition[1] + targetShiftY;
      const pivotCamZ = weapon.hipPosition[2];
      const toTargetX = pointer.x * halfW - pivotCamX;
      const toTargetY = pointer.y * halfH - pivotCamY;
      const toTargetZ = -aimDepth - pivotCamZ;

      const rawYaw = Math.atan2(-toTargetX, -toTargetZ);
      const rawPitch = Math.atan2(toTargetY, Math.hypot(toTargetX, toTargetZ));
      targetYaw = THREE.MathUtils.clamp(rawYaw * 0.92, -0.58, 0.58);
      targetPitch = THREE.MathUtils.clamp(rawPitch * 0.92, -0.44, 0.44);
      pointerRoll = -pointer.x * 0.055;
    }

    // Responsive 1:1 feel with slight high-frequency smoothing (34/s ≈ ~29ms time constant)
    const aimBlend = 1 - Math.exp(-34 * dt);
    swayRef.current.x += (targetShiftX - swayRef.current.x) * aimBlend;
    swayRef.current.y += (targetShiftY - swayRef.current.y) * aimBlend;
    swayRef.current.aimYaw += (targetYaw - swayRef.current.aimYaw) * aimBlend;
    swayRef.current.aimPitch += (targetPitch - swayRef.current.aimPitch) * aimBlend;

    const elapsed = state.clock.getElapsedTime();
    const breathY = Math.sin(elapsed * 2.1) * 0.0022;
    const breathX = Math.cos(elapsed * 1.05) * 0.0014;

    if (weaponPivotRef.current) {
      weaponPivotRef.current.position.set(
        swayRef.current.x + breathX,
        recoilRef.current.y + swayRef.current.y + breathY + recoilRef.current.swapDrop,
        recoilRef.current.z
      );

      weaponPivotRef.current.rotation.set(
        swayRef.current.aimPitch + recoilRef.current.pitch,
        swayRef.current.aimYaw,
        recoilRef.current.roll + pointerRoll
      );
    }
  });

  return (
    <>
      <group ref={cameraRootRef} name="fps-camera-viewmodel-root">
        {/* Soft dedicated viewmodel fill light near camera so dark gunmetal reads cleanly */}
        <pointLight
          position={[0.15, 0.35, -0.25]}
          intensity={0.55}
          distance={2.2}
          decay={2}
          color="#e2e8f0"
        />

        <group
          ref={hipRigRef}
          position={weapon.hipPosition}
          rotation={[0, 0, weapon.hipRotation[2]]}
        >
          <group ref={weaponPivotRef}>
            <WeaponModelContent weapon={weapon} onReady={onWeaponReady} />

            <TacticalArmsRig
              rightHandAnchor={weapon.rightHandAnchor}
              leftHandAnchor={weapon.leftHandAnchor}
              gripStyle={weapon.gripStyle}
            />

            {/* Barrel muzzle tip reference node in weapon-local space */}
            <group ref={muzzleRef} position={weapon.muzzleOffset} />
          </group>
        </group>
      </group>

      <WeaponEffects
        weapon={weapon}
        muzzleRef={muzzleRef}
        shotEventRef={shotEventRef}
        isFpsMode={isFpsMode}
        warmupActive={warmupActive}
      />
    </>
  );
};
