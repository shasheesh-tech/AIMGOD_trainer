import React, { useMemo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { TargetShape, ArenaTheme, ShootingMode, WeaponId } from '../../types';
import { TargetMesh } from './TargetMesh';
import { AimSimulation, EngineTarget, DyingTarget } from '../../engine/simulation';
import { getScenarioDefinition } from '../../engine/scenarios/registry';
import { getArenaThemeDefinition } from '../../engine/arenas';
import { ArenaEnvironment3D } from './ArenaEnvironment3D';
import { WeaponViewModel } from './WeaponViewModel';
import type { WeaponShotEvent } from './WeaponEffects';

interface ArenaSceneProps {
  targets: EngineTarget[];
  dyingTargets: DyingTarget[];
  simulationRef: React.MutableRefObject<AimSimulation | null>;
  isPlayingRef: React.MutableRefObject<boolean>;
  isPausedRef: React.MutableRefObject<boolean>;
  mode: ShootingMode;
  shape: TargetShape;
  /** Effective scene-space target radius */
  targetRadius: number;
  customUrl?: string;
  theme: ArenaTheme;
  weaponId: WeaponId;
  shotEventRef: React.MutableRefObject<WeaponShotEvent | null>;
  onTargetHit: (
    id: string,
    pointerNdc?: [number, number],
    targetNdc?: [number, number]
  ) => void;
  onMissClick: (
    pointerNdc?: [number, number],
    nearestTargetNdc?: [number, number]
  ) => void;
}

const NO_RAYCAST = () => {};
const TMP_VEC = new THREE.Vector3();

/** Soft floor shadow disc synced directly to target X/Z coordinates on range floor */
const TargetFloorShadow: React.FC<{
  targetId: string;
  initialPos: [number, number, number];
  radius: number;
  positionsMapRef: React.MutableRefObject<Map<string, [number, number, number]>>;
}> = ({ targetId, initialPos, radius, positionsMapRef }) => {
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
      raycast={NO_RAYCAST}
    >
      <circleGeometry args={[1, 20]} />
      <meshBasicMaterial color="#020305" transparent opacity={0.28} depthWrite={false} />
    </mesh>
  );
};

const ArenaSceneInner: React.FC<ArenaSceneProps> = ({
  targets,
  dyingTargets,
  simulationRef,
  isPlayingRef,
  isPausedRef,
  mode,
  shape,
  targetRadius,
  customUrl,
  theme,
  weaponId,
  shotEventRef,
  onTargetHit,
  onMissClick,
}) => {
  const { camera, pointer } = useThree();
  const themeSpec = getArenaThemeDefinition(theme);
  const room = themeSpec.room;
  const meshMapRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const positionsMapRef = useRef<Map<string, [number, number, number]>>(new Map());
  const hpRatiosMapRef = useRef<Map<string, number>>(new Map());
  const simTimeMsRef = useRef<number>(0);
  const trackingAlignedIdRef = useRef<string | null>(null);
  const [customTexture, setCustomTexture] = useState<THREE.Texture | null>(null);

  const scenario = useMemo(() => getScenarioDefinition(mode), [mode]);
  const isTrackingMode = scenario.isTracking;
  const hasHpBar = scenario.hp !== undefined;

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

  const projectWorldToNdc = (pos: [number, number, number]): [number, number] => {
    TMP_VEC.set(pos[0], pos[1], pos[2]).project(camera);
    return [TMP_VEC.x, TMP_VEC.y];
  };

  useEffect(() => {
    const sim = simulationRef.current;
    if (sim) {
      sim.setNdcProjector((pos) => {
        TMP_VEC.set(pos[0], pos[1], pos[2]).project(camera);
        return [TMP_VEC.x, TMP_VEC.y];
      });
    }
    return () => {
      simulationRef.current?.setNdcProjector(undefined);
    };
  }, [simulationRef, camera, targets.length]);

  // Drive simulation movement, cursor trajectory capture & continuous tracking inside R3F frame loop
  useFrame((state, delta) => {
    const sim = simulationRef.current;
    if (!sim || !isPlayingRef.current || isPausedRef.current) return;

    sim.sampleCursorFrame(state.pointer.x, state.pointer.y, delta);
    sim.tick(delta);
    simTimeMsRef.current = sim.activeTimeMs;
    positionsMapRef.current = sim.positions;
    hpRatiosMapRef.current = sim.hpRatios;

    if (isTrackingMode) {
      const meshes = Array.from(meshMapRef.current.values());
      let alignedId: string | null = null;
      if (meshes.length > 0) {
        state.raycaster.setFromCamera(state.pointer, state.camera);
        const hits = state.raycaster.intersectObjects(meshes, false);
        if (hits.length > 0) {
          alignedId = (hits[0].object.userData.targetId as string) ?? null;
        }
      }

      // Compute crosshair-to-nearest-target NDC deviation for smoothness telemetry
      let minDist: number | null = null;
      for (const pos of sim.positions.values()) {
        const [tx, ty] = projectWorldToNdc(pos);
        const d = Math.hypot(state.pointer.x - tx, state.pointer.y - ty);
        if (minDist === null || d < minDist) minDist = d;
      }

      trackingAlignedIdRef.current = alignedId;
      sim.handleTrackingFrame(alignedId, delta, undefined, minDist, [
        state.pointer.x,
        state.pointer.y,
      ]);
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

      <ArenaEnvironment3D theme={theme} onMiss={handleMiss} />

      {/* Cover Pillars for Bot Peek scenario (opaque ballistic cover occluding retreated bots) */}
      {scenario.hasCoverPillars && (
        <group>
          {[-2.55, 2.55].map((px) => (
            <mesh
              key={`cover-${px}`}
              position={[px, -0.35, 0.35]}
              onPointerDown={handleMiss}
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
          key={`sh-${target.id}`}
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
          key={target.id}
          id={target.id}
          position={target.position}
          positionsMapRef={positionsMapRef}
          hpRatiosMapRef={hpRatiosMapRef}
          simTimeMsRef={simTimeMsRef}
          meshMapRef={meshMapRef}
          shape={shape}
          radius={targetRadius * target.radiusScale}
          customTexture={customTexture}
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
          onHit={handleTargetClick}
        />
      ))}

      {dyingTargets.map((target) => (
        <TargetMesh
          key={target.id}
          id={target.id}
          position={target.position}
          simTimeMsRef={simTimeMsRef}
          shape={shape}
          radius={targetRadius * target.radiusScale}
          customTexture={customTexture}
          variant={target.variant}
          isDying
          hitTime={target.hitTime}
        />
      ))}

      <WeaponViewModel weaponId={weaponId} shotEventRef={shotEventRef} />
    </>
  );
};

export const ArenaScene = React.memo(ArenaSceneInner);
