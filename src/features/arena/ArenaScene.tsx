import React, { useCallback, useMemo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { TargetShape, ArenaTheme, ShootingMode, WeaponId } from '../../types';
import { TargetMesh, warmBadgeTextures } from './TargetMesh';
import { AimSimulation, EngineTarget, DyingTarget } from '../../engine/simulation';
import { getScenarioDefinition } from '../../engine/scenarios/registry';
import { getArenaThemeDefinition } from '../../engine/arenas';
import { ArenaEnvironment3D } from './ArenaEnvironment3D';
import { WeaponViewModel } from './WeaponViewModel';
import type { WeaponShotEvent } from './WeaponEffects';
import { DyingTargetsLayer } from './DyingTargetsLayer';

interface ArenaSceneProps {
  targets: EngineTarget[];
  dyingQueueRef: React.MutableRefObject<DyingTarget[]>;
  simulationRef: React.MutableRefObject<AimSimulation | null>;
  isPlayingRef: React.MutableRefObject<boolean>;
  isPausedRef: React.MutableRefObject<boolean>;
  isFpsMode: boolean;
  fpsSensitivity: number;
  resetAimNonce: number;
  mode: ShootingMode;
  shape: TargetShape;
  /** Effective scene-space target radius */
  targetRadius: number;
  customUrl?: string;
  targetColor?: string;
  theme: ArenaTheme;
  weaponId: WeaponId;
  shotEventRef: React.MutableRefObject<WeaponShotEvent | null>;
  isCountingDown?: boolean;
  onSceneReady?: () => void;
  onTargetHit: (
    id: string,
    pointerNdc?: [number, number],
    targetNdc?: [number, number],
    targetPoint?: [number, number, number]
  ) => void;
  onMissClick: (
    pointerNdc?: [number, number],
    nearestTargetNdc?: [number, number],
    targetPoint?: [number, number, number]
  ) => void;
}

const NO_RAYCAST = () => {};
const NO_MISS = () => {};
const TMP_VEC = new THREE.Vector3();
const TMP_EULER = new THREE.Euler(0, 0, 0, 'YXZ');
const TMP_DIR = new THREE.Vector3();
const TMP_GAZE_PT = new THREE.Vector3();
const MISS_END_VEC = new THREE.Vector3();
const CENTER_NDC = new THREE.Vector2(0, 0);
const Z_TARGET_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const EYE_POSITION: [number, number, number] = [0, 0, 7.5];
const MAX_PITCH_RAD = (80 * Math.PI) / 180; // ±80 deg clamp prevents flipping upside down
// Valorant-feel yaw/pitch conversion: 0.07 deg per mouse count scaled by sensitivity
const DEG_PER_COUNT_BASE = 0.07;

const SHADOW_CIRCLE_GEOMETRY = new THREE.CircleGeometry(1, 20);
const SHADOW_CIRCLE_MATERIAL = new THREE.MeshBasicMaterial({
  color: '#020305',
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
});

/** Soft floor shadow disc synced directly to target X/Z coordinates on range floor */
const TargetFloorShadow: React.FC<{
  targetId: string;
  initialPos: [number, number, number];
  radius: number;
  positionsMapRef: React.MutableRefObject<Map<string, [number, number, number]>>;
}> = React.memo(({ targetId, initialPos, radius, positionsMapRef }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = meshRef.current;
    if (!m) return;
    const pos = positionsMapRef.current.get(targetId) ?? initialPos;
    const heightFactor = THREE.MathUtils.clamp(1 - (pos[1] + 2.4) / 8, 0.35, 1.0);
    m.position.set(pos[0], -3.33, pos[2]);
    m.scale.setScalar(Math.max(0.18, radius * 1.35 * heightFactor));
  });

  return (
    <mesh
      ref={meshRef}
      position={[initialPos[0], -3.33, initialPos[2]]}
      rotation={[-Math.PI / 2, 0, 0]}
      geometry={SHADOW_CIRCLE_GEOMETRY}
      material={SHADOW_CIRCLE_MATERIAL}
      raycast={NO_RAYCAST}
    />
  );
});

const ArenaSceneInner: React.FC<ArenaSceneProps> = ({
  targets,
  dyingQueueRef,
  simulationRef,
  isPlayingRef,
  isPausedRef,
  isFpsMode,
  fpsSensitivity,
  resetAimNonce,
  mode,
  shape,
  targetRadius,
  customUrl,
  targetColor,
  theme,
  weaponId,
  shotEventRef,
  isCountingDown = false,
  onSceneReady,
  onTargetHit,
  onMissClick,
}) => {
  const { camera, pointer, gl, scene } = useThree();
  const envReadyRef = useRef<boolean>(false);
  const weaponReadyRef = useRef<boolean>(false);
  const notifiedReadyKeyRef = useRef<string>('');
  const onSceneReadyRef = useRef(onSceneReady);
  onSceneReadyRef.current = onSceneReady;

  const tryFinalizeSceneReadiness = useCallback(() => {
    if (!envReadyRef.current || !weaponReadyRef.current) return;
    const readyKey = `${theme}:${weaponId}:${resetAimNonce}`;
    if (notifiedReadyKeyRef.current === readyKey) return;
    notifiedReadyKeyRef.current = readyKey;
    warmBadgeTextures();
    requestAnimationFrame(() => {
      try {
        gl.compile(scene, camera);
      } catch {
        // fallback if WebGL compile is unsupported in a headless mock
      }
      onSceneReadyRef.current?.();
    });
  }, [theme, weaponId, resetAimNonce, gl, scene, camera]);

  useEffect(() => {
    envReadyRef.current = false;
  }, [theme]);

  useEffect(() => {
    weaponReadyRef.current = false;
  }, [weaponId]);

  const handleEnvReady = useCallback(() => {
    envReadyRef.current = true;
    tryFinalizeSceneReadiness();
  }, [tryFinalizeSceneReadiness]);

  const handleWeaponReady = useCallback(() => {
    weaponReadyRef.current = true;
    tryFinalizeSceneReadiness();
  }, [tryFinalizeSceneReadiness]);
  const themeSpec = getArenaThemeDefinition(theme);
  const room = themeSpec.room;
  const meshMapRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const coverMeshesRef = useRef<(THREE.Mesh | null)[]>([null, null]);
  const positionsMapRef = useRef<Map<string, [number, number, number]>>(new Map());
  const hpRatiosMapRef = useRef<Map<string, number>>(new Map());
  const simTimeMsRef = useRef<number>(0);
  const trackingAlignedIdRef = useRef<string | null>(null);
  const yawRef = useRef<number>(0);
  const pitchRef = useRef<number>(0);
  const sensitivityRef = useRef<number>(fpsSensitivity);
  const fpsRaycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const [customTexture, setCustomTexture] = useState<THREE.Texture | null>(null);

  sensitivityRef.current = fpsSensitivity;

  const scenario = useMemo(() => getScenarioDefinition(mode), [mode]);
  const isTrackingMode = scenario.isTracking;
  const hasHpBar = scenario.hp !== undefined;

  // Fixed forward Reference Camera at the eye anchor for 2D replay NDC projection.
  // In FPS pointer-lock mode, world targets stay fixed and the eye gaze ray sweeps across
  // this fixed arena plane so 2D Replay captures true cursor flicks, overshoots, and hits.
  const refCamera = useMemo(() => {
    const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
    cam.position.set(EYE_POSITION[0], EYE_POSITION[1], EYE_POSITION[2]);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(0, 0, 0, 'YXZ');
    cam.updateMatrixWorld();
    return cam;
  }, []);

  const fogInstance = useMemo(
    () => new THREE.Fog(room.fogColor, room.fogNear, room.fogFar),
    [room.fogColor, room.fogNear, room.fogFar]
  );

  useEffect(() => {
    if (shape !== 'custom' || !customUrl) {
      setCustomTexture(null);
      return;
    }

    let cancelled = false;
    let loadedTex: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();

    loader.load(
      customUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        loadedTex = tex;
        setCustomTexture(tex);
      },
      undefined,
      (err) => {
        console.warn('Failed to load custom target texture, falling back to sphere', err);
        if (!cancelled) setCustomTexture(null);
      }
    );

    return () => {
      cancelled = true;
      if (loadedTex) {
        loadedTex.dispose();
      }
    };
  }, [shape, customUrl]);

  const syncRefCamera = () => {
    if (camera instanceof THREE.PerspectiveCamera) {
      let dirty = false;
      if (refCamera.aspect !== camera.aspect) {
        refCamera.aspect = camera.aspect;
        dirty = true;
      }
      if (refCamera.fov !== camera.fov) {
        refCamera.fov = camera.fov;
        dirty = true;
      }
      if (dirty) {
        refCamera.updateProjectionMatrix();
      }
    }
    refCamera.updateMatrixWorld();
  };

  const projectWorldToNdc = (pos: [number, number, number]): [number, number] => {
    if (isFpsMode) {
      syncRefCamera();
      TMP_VEC.set(pos[0], pos[1], pos[2]).project(refCamera);
      return [TMP_VEC.x, TMP_VEC.y];
    }
    TMP_VEC.set(pos[0], pos[1], pos[2]).project(camera);
    return [TMP_VEC.x, TMP_VEC.y];
  };

  const computeFpsGazeArenaNdc = (): [number, number] => {
    syncRefCamera();
    TMP_DIR.set(0, 0, -1).applyEuler(TMP_EULER.set(pitchRef.current, yawRef.current, 0, 'YXZ'));
    const sim = simulationRef.current;
    const firstTgt = sim?.targets[0];
    const planeZ =
      scenario.behavior === 'incoming' && firstTgt
        ? firstTgt.position[2]
        : scenario.spawnBounds.z;
    // Prevent perspective sign-flip if the camera turns past ~81 degrees from forward
    const projDirZ = Math.min(-0.15, TMP_DIR.z);
    const t = Math.max(1.5, (planeZ - EYE_POSITION[2]) / projDirZ);
    TMP_GAZE_PT.set(
      EYE_POSITION[0] + TMP_DIR.x * t,
      EYE_POSITION[1] + TMP_DIR.y * t,
      EYE_POSITION[2] + projDirZ * t
    ).project(refCamera);
    return [
      Math.max(-1.8, Math.min(1.8, TMP_GAZE_PT.x)),
      Math.max(-1.8, Math.min(1.8, TMP_GAZE_PT.y)),
    ];
  };

  useEffect(() => {
    const sim = simulationRef.current;
    if (sim) {
      sim.setNdcProjector((pos) => projectWorldToNdc(pos));
    }
    return () => {
      simulationRef.current?.setNdcProjector(undefined);
    };
  }, [simulationRef, camera, refCamera, isFpsMode]);

  // Reset virtual eye position & camera angles when drill/session resets or mode switches
  useEffect(() => {
    yawRef.current = 0;
    pitchRef.current = 0;
    camera.position.set(EYE_POSITION[0], EYE_POSITION[1], EYE_POSITION[2]);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(0, 0, 0, 'YXZ');
    camera.updateMatrixWorld();
  }, [camera, mode, isFpsMode, resetAimNonce]);

  // First-person raw/coalesced Pointer Lock look + instant center-screen ray fire
  useEffect(() => {
    if (!isFpsMode) return;
    const canvas = gl.domElement;
    let sawRawUpdate = false;

    const applyMovementSamples = (ev: PointerEvent | MouseEvent) => {
      if (
        !isPlayingRef.current ||
        isPausedRef.current ||
        document.pointerLockElement !== canvas
      ) {
        return;
      }

      const radPerCount =
        sensitivityRef.current * DEG_PER_COUNT_BASE * (Math.PI / 180);

      let dx = 0;
      let dy = 0;
      const coalesced =
        typeof (ev as PointerEvent).getCoalescedEvents === 'function'
          ? (ev as PointerEvent).getCoalescedEvents()
          : null;

      if (coalesced && coalesced.length > 0) {
        for (let i = 0; i < coalesced.length; i += 1) {
          dx += coalesced[i].movementX || 0;
          dy += coalesced[i].movementY || 0;
        }
      } else {
        dx = ev.movementX || 0;
        dy = ev.movementY || 0;
      }

      if (dx === 0 && dy === 0) return;

      // Accumulate pure relative mouse delta directly (no delta-time scaling, no smoothing, no clamping)
      yawRef.current -= dx * radPerCount;
      pitchRef.current = THREE.MathUtils.clamp(
        pitchRef.current - dy * radPerCount,
        -MAX_PITCH_RAD,
        MAX_PITCH_RAD
      );
      camera.position.set(EYE_POSITION[0], EYE_POSITION[1], EYE_POSITION[2]);
      camera.rotation.set(pitchRef.current, yawRef.current, 0, 'YXZ');
    };

    const handleRawPointerUpdate = (ev: Event) => {
      sawRawUpdate = true;
      applyMovementSamples(ev as PointerEvent);
    };

    const handlePointerMoveFallback = (ev: PointerEvent) => {
      if (sawRawUpdate) return;
      applyMovementSamples(ev);
    };

    const handlePointerLockReset = () => {
      if (document.pointerLockElement !== canvas) {
        sawRawUpdate = false;
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (
        !isPlayingRef.current ||
        isPausedRef.current ||
        document.pointerLockElement !== canvas
      ) {
        return;
      }

      // Sync exact camera matrix and cast unified ray from center of screen (0, 0)
      camera.position.set(EYE_POSITION[0], EYE_POSITION[1], EYE_POSITION[2]);
      camera.rotation.set(pitchRef.current, yawRef.current, 0, 'YXZ');
      camera.updateMatrixWorld();

      const raycaster = fpsRaycasterRef.current;
      raycaster.setFromCamera(CENTER_NDC, camera);

      const meshes = Array.from(meshMapRef.current.values());
      const hits = meshes.length > 0 ? raycaster.intersectObjects(meshes, false) : [];
      const pillars = coverMeshesRef.current.filter((m): m is THREE.Mesh => Boolean(m));
      const coverHits =
        pillars.length > 0
          ? raycaster.intersectObjects(pillars, false)
          : [];
      const coverBlockedPoint =
        coverHits.length > 0 &&
        (hits.length === 0 || coverHits[0].distance < hits[0].distance)
          ? coverHits[0].point
          : null;

      if (!coverBlockedPoint && hits.length > 0) {
        const hitId = hits[0].object.userData.targetId as string | undefined;
        if (hitId) {
          const pos = simulationRef.current?.positions.get(hitId);
          const tNdc = pos ? projectWorldToNdc(pos) : undefined;
          const pt = hits[0].point;
          const hitPointerNdc = projectWorldToNdc([pt.x, pt.y, pt.z]);
          onTargetHit(hitId, hitPointerNdc, tNdc, [pt.x, pt.y, pt.z]);
          return;
        }
      }

      let nearestNdc: [number, number] | undefined;
      let bestDist = Infinity;
      const sim = simulationRef.current;
      if (sim) {
        for (const pos of sim.positions.values()) {
          TMP_VEC.set(pos[0], pos[1], pos[2]).project(camera);
          const d = Math.hypot(TMP_VEC.x, TMP_VEC.y);
          if (d < bestDist) {
            bestDist = d;
            nearestNdc = projectWorldToNdc(pos);
          }
        }
      }

      const hitPlane = coverBlockedPoint ? null : raycaster.ray.intersectPlane(Z_TARGET_PLANE, MISS_END_VEC);
      const missPt: [number, number, number] = coverBlockedPoint
        ? [coverBlockedPoint.x, coverBlockedPoint.y, coverBlockedPoint.z]
        : hitPlane && hitPlane.distanceTo(raycaster.ray.origin) <= 22
          ? [hitPlane.x, hitPlane.y, hitPlane.z]
          : [
              raycaster.ray.origin.x + raycaster.ray.direction.x * 9.5,
              raycaster.ray.origin.y + raycaster.ray.direction.y * 9.5,
              raycaster.ray.origin.z + raycaster.ray.direction.z * 9.5,
            ];
      const missPointerNdc = computeFpsGazeArenaNdc();
      onMissClick(missPointerNdc, nearestNdc, missPt);
    };

    const supportsRaw = 'onpointerrawupdate' in window;
    if (supportsRaw) {
      window.addEventListener('pointerrawupdate', handleRawPointerUpdate);
    }
    window.addEventListener('pointermove', handlePointerMoveFallback);
    document.addEventListener('pointerlockchange', handlePointerLockReset);
    canvas.addEventListener('pointerdown', handlePointerDown);
    return () => {
      if (supportsRaw) {
        window.removeEventListener('pointerrawupdate', handleRawPointerUpdate);
      }
      window.removeEventListener('pointermove', handlePointerMoveFallback);
      document.removeEventListener('pointerlockchange', handlePointerLockReset);
      canvas.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isFpsMode, gl, camera, refCamera, scenario, isPlayingRef, isPausedRef, simulationRef, onTargetHit, onMissClick]);

  // Drive simulation movement, cursor trajectory capture & continuous tracking inside R3F frame loop
  useFrame((state, delta) => {
    const sim = simulationRef.current;
    if (!sim || !isPlayingRef.current || isPausedRef.current) return;

    if (isFpsMode) {
      camera.position.set(EYE_POSITION[0], EYE_POSITION[1], EYE_POSITION[2]);
      camera.rotation.set(pitchRef.current, yawRef.current, 0, 'YXZ');
      camera.updateMatrixWorld();
    }

    const [aimNdcX, aimNdcY] = isFpsMode
      ? computeFpsGazeArenaNdc()
      : [state.pointer.x, state.pointer.y];

    sim.sampleCursorFrame(aimNdcX, aimNdcY, delta);
    sim.tick(delta);
    simTimeMsRef.current = sim.activeTimeMs;
    positionsMapRef.current = sim.positions;
    hpRatiosMapRef.current = sim.hpRatios;

    if (isTrackingMode) {
      const meshes = Array.from(meshMapRef.current.values());
      let alignedId: string | null = null;
      if (meshes.length > 0) {
        state.raycaster.setFromCamera(
          isFpsMode ? CENTER_NDC : state.pointer,
          state.camera
        );
        const hits = state.raycaster.intersectObjects(meshes, false);
        if (hits.length > 0) {
          alignedId = (hits[0].object.userData.targetId as string) ?? null;
        }
      }

      // Compute crosshair-to-nearest-target NDC deviation for smoothness telemetry
      let minDist: number | null = null;
      for (const pos of sim.positions.values()) {
        const [tx, ty] = projectWorldToNdc(pos);
        const d = Math.hypot(aimNdcX - tx, aimNdcY - ty);
        if (minDist === null || d < minDist) minDist = d;
      }

      trackingAlignedIdRef.current = alignedId;
      sim.handleTrackingFrame(alignedId, delta, undefined, minDist, [aimNdcX, aimNdcY]);
      hpRatiosMapRef.current = sim.hpRatios;
    }
  });

  const handleTargetClick = (id: string) => {
    const pNdc: [number, number] = [pointer.x, pointer.y];
    const pos = simulationRef.current?.positions.get(id);
    const tNdc = pos ? projectWorldToNdc(pos) : undefined;
    onTargetHit(id, pNdc, tNdc);
  };

  const handleMiss = (e: ThreeEvent<PointerEvent>) => {
    if (typeof e.button === 'number' && e.button !== 0) return;
    e.stopPropagation();
    const pNdc: [number, number] = [pointer.x, pointer.y];
    let nearestNdc: [number, number] | undefined;
    let bestDist = Infinity;
    const sim = simulationRef.current;
    if (sim) {
      for (const pos of sim.positions.values()) {
        const ndc = projectWorldToNdc(pos);
        const d = Math.hypot(pNdc[0] - ndc[0], pNdc[1] - ndc[1]);
        if (d < bestDist) {
          bestDist = d;
          nearestNdc = ndc;
        }
      }
    }
    onMissClick(pNdc, nearestNdc);
  };

  return (
    <>
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.6}
          color={room.skylightColor}
          position={[0, 8, 2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[16, 12, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          color={room.accentColor}
          position={[-8, 2, -4]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[10, 4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.7}
          color={room.dirLightColor}
          position={[8, 2, 2]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[10, 4, 1]}
        />
      </Environment>

      <primitive object={fogInstance} attach="fog" />

      <hemisphereLight args={[room.skylightColor, room.floorTileB, 0.55]} />
      <ambientLight color={room.ambientColor} intensity={room.ambientIntensity} />
      <directionalLight
        position={[-3.5, 5.2, 6.5]}
        intensity={room.dirLightIntensity}
        color={room.dirLightColor}
        castShadow={false}
      />
      <pointLight position={[-4.5, 2.2, 4.5]} intensity={0.48} color={room.accentColor} />
      <pointLight position={[4.5, -1.5, 4.5]} intensity={0.35} color={room.dirLightColor} />

      <ArenaEnvironment3D
        theme={theme}
        onMiss={isFpsMode ? NO_MISS : handleMiss}
        onEnvReady={handleEnvReady}
      />

      {/* Cover Pillars for Bot Peek scenario (opaque ballistic cover occluding retreated bots) */}
      {scenario.hasCoverPillars && (
        <group>
          {[-2.55, 2.55].map((px, idx) => (
            <mesh
              key={`cover-${px}`}
              ref={(el) => {
                coverMeshesRef.current[idx] = el;
              }}
              position={[px, -0.35, 0.35]}
              onPointerDown={isFpsMode ? NO_MISS : handleMiss}
            >
              <boxGeometry args={[1.05, 3.6, 0.4]} />
              <meshStandardMaterial
                color="#1c212b"
                metalness={0.55}
                roughness={0.42}
              />
            </mesh>
          ))}
        </group>
      )}

      {targets.map((target) => (
        <TargetFloorShadow
          key={`sh-${target.slotIndex ?? target.id}`}
          targetId={target.id}
          initialPos={target.position}
          radius={targetRadius * target.radiusScale}
          positionsMapRef={positionsMapRef}
        />
      ))}

      {mode === 'survivalshot' && (
        <group position={[0, -0.1, -0.05]}>
          <mesh raycast={NO_RAYCAST}>
            <ringGeometry args={[0.52, 0.57, 32]} />
            <meshBasicMaterial color="#ff2e63" transparent opacity={0.45} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <mesh raycast={NO_RAYCAST}>
            <circleGeometry args={[0.52, 32]} />
            <meshBasicMaterial color="#ff2e63" transparent opacity={0.07} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        </group>
      )}

      {targets.map((target) => (
        <TargetMesh
          key={target.slotIndex ?? target.id}
          id={target.id}
          position={target.position}
          positionsMapRef={positionsMapRef}
          hpRatiosMapRef={hpRatiosMapRef}
          simTimeMsRef={simTimeMsRef}
          meshMapRef={meshMapRef}
          shape={shape}
          radius={targetRadius * target.radiusScale}
          customTexture={customTexture}
          targetColor={targetColor}
          variant={target.variant}
          sequenceNumber={target.sequenceNumber}
          isPriority={target.isPriority}
          isDimmed={target.isDimmed}
          expiresAt={target.expiresAt}
          ttlMs={target.ttlMs}
          popupOffsetY={target.popupOffsetY}
          isTrackingMode={isTrackingMode}
          hasHpBar={hasHpBar}
          trackingAlignedIdRef={trackingAlignedIdRef}
          disablePointerHit={isFpsMode}
          onHit={handleTargetClick}
        />
      ))}

      <DyingTargetsLayer
        dyingQueueRef={dyingQueueRef}
        simTimeMsRef={simTimeMsRef}
        shape={shape}
        baseEffectiveRadius={targetRadius}
        customTexture={customTexture}
        targetColor={targetColor}
        warmupActive={isCountingDown}
      />

      <WeaponViewModel
        weaponId={weaponId}
        shotEventRef={shotEventRef}
        isFpsMode={isFpsMode}
        onWeaponReady={handleWeaponReady}
        warmupActive={isCountingDown}
      />
    </>
  );
};

export const ArenaScene = React.memo(ArenaSceneInner);
