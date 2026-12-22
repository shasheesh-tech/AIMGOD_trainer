import React, { useMemo } from 'react';
import * as THREE from 'three';

export const NO_RAYCAST: THREE.Object3D['raycast'] = () => {};

interface TacticalArmsRigProps {
  rightHandAnchor: [number, number, number];
  leftHandAnchor: [number, number, number];
  gripStyle: 'pistol_cup' | 'rifle_underbarrel';
}

interface ArmTransform {
  mid: [number, number, number];
  length: number;
  quat: [number, number, number, number];
  cuffPos: [number, number, number];
  handQuat: [number, number, number, number];
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);

function computeArmTransform(
  shoulderOrigin: [number, number, number],
  wristTarget: [number, number, number],
  rollRad: number
): ArmTransform {
  const start = new THREE.Vector3(...shoulderOrigin);
  const end = new THREE.Vector3(...wristTarget);
  const dir = end.clone().sub(start);
  const length = Math.max(0.08, dir.length());
  const dirNorm = dir.clone().normalize();

  const midVec = start.clone().add(end).multiplyScalar(0.5);
  const segQuat = new THREE.Quaternion().setFromUnitVectors(UP_AXIS, dirNorm);

  // Orient the glove back along the forearm axis toward the weapon forward (-Z)
  const forward = dirNorm.clone();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(forward, worldUp).normalize();
  if (right.lengthSq() < 0.001) {
    right.set(1, 0, 0);
  }
  const orthoUp = new THREE.Vector3().crossVectors(right, forward).normalize();
  const rotMat = new THREE.Matrix4().makeBasis(right, orthoUp, forward.clone().negate());
  const handQuatObj = new THREE.Quaternion().setFromRotationMatrix(rotMat);
  if (rollRad !== 0) {
    const rollQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rollRad);
    handQuatObj.multiply(rollQ);
  }

  const cuffVec = end.clone().sub(dirNorm.clone().multiplyScalar(0.032));

  return {
    mid: [midVec.x, midVec.y, midVec.z],
    length,
    quat: [segQuat.x, segQuat.y, segQuat.z, segQuat.w],
    cuffPos: [cuffVec.x, cuffVec.y, cuffVec.z],
    handQuat: [handQuatObj.x, handQuatObj.y, handQuatObj.z, handQuatObj.w],
  };
}

/**
 * Reusable first-person tactical sleeves + armored gloves rig.
 * Positioned in weapon-local space around per-weapon right/left hand anchors.
 */
export const TacticalArmsRig: React.FC<TacticalArmsRigProps> = React.memo(({
  rightHandAnchor,
  leftHandAnchor,
  gripStyle,
}) => {
  const sleeveMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1b2029',
        roughness: 0.88,
        metalness: 0.08,
      }),
    []
  );

  const cuffMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#12161d',
        roughness: 0.72,
        metalness: 0.18,
      }),
    []
  );

  const gloveMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#252b36',
        roughness: 0.76,
        metalness: 0.14,
      }),
    []
  );

  const armorMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#39414f',
        roughness: 0.45,
        metalness: 0.35,
      }),
    []
  );

  const rightArm = useMemo(() => {
    const origin: [number, number, number] =
      gripStyle === 'pistol_cup' ? [0.16, -0.18, 0.42] : [0.20, -0.22, 0.50];
    return computeArmTransform(origin, rightHandAnchor, -0.35);
  }, [rightHandAnchor, gripStyle]);

  const leftArm = useMemo(() => {
    const origin: [number, number, number] =
      gripStyle === 'pistol_cup' ? [-0.18, -0.20, 0.42] : [-0.26, -0.22, 0.38];
    const roll = gripStyle === 'pistol_cup' ? 0.42 : 0.78;
    return computeArmTransform(origin, leftHandAnchor, roll);
  }, [leftHandAnchor, gripStyle]);

  return (
    <group name="fps-tactical-arms-rig">
      {/* RIGHT TRIGGER ARM + GLOVE */}
      <mesh
        position={rightArm.mid}
        quaternion={rightArm.quat}
        material={sleeveMat}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.028, 0.043, rightArm.length, 14]} />
      </mesh>
      <mesh
        position={rightArm.cuffPos}
        quaternion={rightArm.quat}
        material={cuffMat}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.031, 0.032, 0.026, 14]} />
      </mesh>
      <group position={rightHandAnchor} quaternion={rightArm.handQuat}>
        {/* Palm & backhand */}
        <mesh
          position={[0.006, 0, 0]}
          material={gloveMat}
          raycast={NO_RAYCAST}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        >
          <boxGeometry args={[0.036, 0.048, 0.062]} />
        </mesh>
        {/* Knuckle guard */}
        <mesh
          position={[0.022, 0.008, -0.015]}
          material={armorMat}
          raycast={NO_RAYCAST}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        >
          <boxGeometry args={[0.012, 0.042, 0.024]} />
        </mesh>
        {/* Trigger finger resting forward */}
        <mesh
          position={[0.015, 0.018, -0.036]}
          rotation={[0.25, 0.15, 0]}
          material={gloveMat}
          raycast={NO_RAYCAST}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        >
          <capsuleGeometry args={[0.0075, 0.024, 6, 8]} />
        </mesh>
        {/* Wrapped grip fingers */}
        <mesh
          position={[-0.008, -0.008, -0.024]}
          rotation={[0, 0, Math.PI / 2]}
          material={gloveMat}
          raycast={NO_RAYCAST}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        >
          <capsuleGeometry args={[0.014, 0.03, 6, 10]} />
        </mesh>
        {/* Thumb */}
        <mesh
          position={[-0.016, 0.022, -0.012]}
          rotation={[0.7, 0, 0.25]}
          material={gloveMat}
          raycast={NO_RAYCAST}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        >
          <capsuleGeometry args={[0.008, 0.024, 6, 8]} />
        </mesh>
      </group>

      {/* LEFT SUPPORT ARM + GLOVE */}
      <mesh
        position={leftArm.mid}
        quaternion={leftArm.quat}
        material={sleeveMat}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.027, 0.042, leftArm.length, 14]} />
      </mesh>
      <mesh
        position={leftArm.cuffPos}
        quaternion={leftArm.quat}
        material={cuffMat}
        raycast={NO_RAYCAST}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.030, 0.031, 0.026, 14]} />
      </mesh>
      <group position={leftHandAnchor} quaternion={leftArm.handQuat}>
        {/* Support palm */}
        <mesh
          position={[0, -0.004, 0]}
          material={gloveMat}
          raycast={NO_RAYCAST}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        >
          <boxGeometry args={[0.044, 0.034, 0.062]} />
        </mesh>
        {/* Backhand armor plate */}
        <mesh
          position={[-0.014, -0.018, -0.008]}
          material={armorMat}
          raycast={NO_RAYCAST}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        >
          <boxGeometry args={[0.028, 0.012, 0.034]} />
        </mesh>
        {/* Curled support fingers under barrel/grip */}
        <mesh
          position={[0.014, 0.012, -0.014]}
          rotation={[0, 0, -0.35]}
          material={gloveMat}
          raycast={NO_RAYCAST}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        >
          <capsuleGeometry args={[0.013, 0.032, 6, 10]} />
        </mesh>
        {/* Support thumb */}
        <mesh
          position={[-0.016, 0.016, -0.018]}
          rotation={[0.85, -0.25, 0]}
          material={gloveMat}
          raycast={NO_RAYCAST}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        >
          <capsuleGeometry args={[0.008, 0.026, 6, 8]} />
        </mesh>
      </group>
    </group>
  );
});
