import React, { useMemo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { TargetShape, ArenaTheme, ShootingMode, WeaponId } from '../../types';
import { TargetMesh } from './TargetMesh';
import { AimSimulation, EngineTarget, DyingTarget } from '../../engine/simulation';
import { getModeDefinition } from '../../engine/modes';
import { getArenaThemeDefinition } from '../../engine/arenas';
import { ArenaEnvironment3D } from './ArenaEnvironment3D';
import { WeaponViewModel } from './WeaponViewModel';
import type { WeaponShotEvent } from './WeaponEffects';

interface ArenaSceneProps {
  targets: EngineTarget[];
  dyingTargets: DyingTarget[];
  simulationRef: React.MutableRefObject<AimSimulation | null>;
  isPlayingRef: React.MutableRefObject<boolean>;
  sessionStartMsRef: React.MutableRefObject<number>;
  mode: ShootingMode;
  shape: TargetShape;
  /** Effective scene-space target radius */
  targetRadius: number;
  customUrl?: string;
  theme: ArenaTheme;
  weaponId: WeaponId;
  shotEventRef: React.MutableRefObject<WeaponShotEvent | null>;
  onTargetHit: (id: string) => void;
  onMissClick: () => void;
}

const NO_RAYCAST = () => {};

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
  sessionStartMsRef,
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
  const themeSpec = getArenaThemeDefinition(theme);
  const room = themeSpec.room;
  const meshMapRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const positionsMapRef = useRef<Map<string, [number, number, number]>>(new Map());
  const trackingAlignedIdRef = useRef<string | null>(null);
  const [customTexture, setCustomTexture] = useState<THREE.Texture | null>(null);

  const modeDef = useMemo(() => getModeDefinition(mode), [mode]);
  const isTrackingMode = !!modeDef.isTracking;

  const fogInstance = useMemo(
    () => new THREE.Fog(room.fogColor, room.fogNear, room.fogFar),
    [room.fogColor, room.fogNear, room.fogFar]
  );

  // Preload custom PNG texture once per URL so respawning targets never flicker or leak textures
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

  // Drive simulation movement & continuous tracking raycast inside R3F frame loop
  useFrame((state, delta) => {
    const sim = simulationRef.current;
    if (!sim || !isPlayingRef.current) return;

    const nowMs = performance.now();
    const elapsedSec = Math.max(0, (nowMs - sessionStartMsRef.current) / 1000);
    sim.tick(delta, elapsedSec, nowMs);
    positionsMapRef.current = sim.positions;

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
      trackingAlignedIdRef.current = alignedId;
      sim.handleTrackingFrame(alignedId, delta, nowMs);
    }
  });

  const handleMiss = (e: ThreeEvent<PointerEvent>) => {
    if (typeof e.button === 'number' && e.button !== 0) return;
    e.stopPropagation();
    onMissClick();
  };

  return (
    <>
      {/* Procedural IBL Environment Reflections for PBR weapons, barrels & steel structures */}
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

      {/* Scene-level fog */}
      <primitive object={fogInstance} attach="fog" />

      {/* Lighting */}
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

      {/* Full 3D enclosed shooting range bay (walls, tiled floor, skylight ceiling, parapet & corner crates) */}
      <ArenaEnvironment3D theme={theme} onMiss={handleMiss} />

      {/* Soft grounded floor shadows under active targets */}
      {targets.map((target) => (
        <TargetFloorShadow
          key={`sh-${target.id}`}
          targetId={target.id}
          initialPos={target.position}
          radius={targetRadius * target.radiusScale}
          positionsMapRef={positionsMapRef}
        />
      ))}

      {/* Survivalshot Central Danger Zone marker (only shown in survivalshot) */}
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

      {/* Active targets */}
      {targets.map((target) => (
        <TargetMesh
          key={target.id}
          id={target.id}
          position={target.position}
          positionsMapRef={positionsMapRef}
          meshMapRef={meshMapRef}
          shape={shape}
          radius={targetRadius * target.radiusScale}
          customTexture={customTexture}
          sequenceNumber={target.sequenceNumber}
          isPriority={target.isPriority}
          isDimmed={target.isDimmed}
          expiresAt={target.expiresAt}
          ttlMs={target.ttlMs}
          popupOffsetY={target.popupOffsetY}
          isTrackingMode={isTrackingMode}
          trackingAlignedIdRef={trackingAlignedIdRef}
          onHit={onTargetHit}
        />
      ))}

      {/* Brief non-interactive hit disappear transitions */}
      {dyingTargets.map((target) => (
        <TargetMesh
          key={target.id}
          id={target.id}
          position={target.position}
          shape={shape}
          radius={targetRadius * target.radiusScale}
          customTexture={customTexture}
          isDying
          hitTime={target.hitTime}
        />
      ))}

      {/* First-person camera-synced weapon viewmodel & visual firing effects */}
      <WeaponViewModel weaponId={weaponId} shotEventRef={shotEventRef} />
    </>
  );
};

export const ArenaScene = React.memo(ArenaSceneInner);
