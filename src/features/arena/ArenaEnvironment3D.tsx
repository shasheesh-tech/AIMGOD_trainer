import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { ArenaTheme } from '../../types';
import { getArenaThemeDefinition } from '../../engine/arenas';
import {
  buildBrushedMetalTexture,
  buildConcreteTexture,
  buildHazardStripeTexture,
} from './ArenaTextures';
import { ArenaSkyboxDome } from './ArenaSkyboxDome';
import { EnvGLBProp } from './ArenaGLBProps';

interface ArenaEnvironment3DProps {
  theme: ArenaTheme;
  onMiss: (e: ThreeEvent<PointerEvent>) => void;
}

const NO_RAYCAST: THREE.Object3D['raycast'] = () => {};
const FLOOR_Y = -3.35;

/**
 * Modular, multi-archetype 3D FPS training environment builder.
 * Combines Drei Stars, GLSL volumetric skybox dome, procedural PBR concrete/steel/hazard
 * textures, architectural gantries/baffles, and CC0 Kenney Space & PolyHaven GLB props.
 * Keeps target corridor (X: [-3.9, 3.9], Y: [-2.15, 1.85], Z >= -0.8) 100% clear.
 */
export const ArenaEnvironment3D: React.FC<ArenaEnvironment3DProps> = React.memo(({
  theme,
  onMiss,
}) => {
  const spec = getArenaThemeDefinition(theme);
  const { archetype, room } = spec;

  const textures = useMemo(() => {
    const concrete = buildConcreteTexture(
      room.tileColorA,
      room.tileColorB,
      room.tileLineColor,
      10,
      6,
      0.28
    );
    const floorTex = buildConcreteTexture(
      room.floorTileA,
      room.floorTileB,
      room.tileLineColor,
      10,
      10,
      0.24
    );
    const steelTex = buildBrushedMetalTexture(room.steelColor, room.tileLineColor, 4, 4);
    const hazardTex = buildHazardStripeTexture(
      archetype === 'industrial_complex' ? '#f59e0b' : room.accentColor,
      '#14161b',
      14
    );
    return { concrete, floorTex, steelTex, hazardTex };
  }, [archetype, room]);

  useEffect(() => {
    return () => {
      textures.concrete.dispose();
      textures.floorTex.dispose();
      textures.steelTex.dispose();
      textures.hazardTex.dispose();
    };
  }, [textures]);

  const skyMode: 'daylight' | 'cosmos' | 'synth' =
    archetype === 'outdoor_facility'
      ? 'daylight'
      : archetype === 'cosmic_chamber'
        ? 'cosmos'
        : 'synth';

  const mountainPeaks = useMemo(
    () => [
      { pos: [-22, -1.2, -32] as [number, number, number], r: 10, h: 11, rot: 0.4 },
      { pos: [-10, -1.5, -36] as [number, number, number], r: 12, h: 13, rot: 1.1 },
      { pos: [3, -1.6, -38] as [number, number, number], r: 13, h: 12, rot: 0.2 },
      { pos: [16, -1.3, -34] as [number, number, number], r: 11, h: 14, rot: 0.9 },
      { pos: [26, -1.4, -29] as [number, number, number], r: 9, h: 10, rot: 1.7 },
    ],
    []
  );

  return (
    <group name={`arena-env-${archetype}`}>
      {/* Volumetric Skybox Dome for outdoor, cosmic, synth & windowed vistas */}
      <ArenaSkyboxDome
        mode={skyMode}
        zenithColor={room.skyZenith}
        horizonColor={room.skyHorizon}
        sunTintColor={room.skySunTint}
        groundColor={room.fogColor}
      />

      {/* Deep-space starfield for Cosmic Chamber */}
      {archetype === 'cosmic_chamber' && (
        <Stars
          radius={52}
          depth={26}
          count={2800}
          factor={3.4}
          saturation={0.35}
          fade
          speed={0.35}
        />
      )}

      {/* Invisible miss-capture backdrop behind deepest target corridor (z = -12.5 incoming / -2.6 long-range micro) */}
      <mesh position={[0, 0.2, -14.5]} onPointerDown={onMiss}>
        <planeGeometry args={[64, 36]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Main Firing Range Floor Deck (All biomes share grounded firing deck at FLOOR_Y) */}
      <mesh
        position={[0, FLOOR_Y, -3.5]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={onMiss}
      >
        <planeGeometry args={[28, 30]} />
        <meshStandardMaterial
          map={archetype === 'cosmic_chamber' || archetype === 'futuristic_facility' ? textures.steelTex : textures.floorTex}
          roughness={archetype === 'futuristic_facility' ? 0.38 : 0.78}
          metalness={archetype === 'futuristic_facility' || archetype === 'cosmic_chamber' ? 0.55 : 0.16}
        />
      </mesh>

      {/* Raised Firing Line Deck Platform beneath eye camera (extends behind z=7.5) */}
      <mesh position={[0, FLOOR_Y + 0.08, 6.0]} onPointerDown={onMiss}>
        <boxGeometry args={[14, 0.16, 6.2]} />
        <meshStandardMaterial
          map={textures.steelTex}
          roughness={0.48}
          metalness={0.62}
        />
      </mesh>

      {/* Firing Line Illuminated Accent Strip */}
      <mesh position={[0, FLOOR_Y + 0.165, 3.05]} raycast={NO_RAYCAST}>
        <boxGeometry args={[12.8, 0.025, 0.09]} />
        <meshStandardMaterial
          color={room.accentColor}
          emissive={room.accentColor}
          emissiveIntensity={1.6}
          toneMapped={false}
        />
      </mesh>

      {/* Downrange Lane Marker Guides */}
      {[-1.5, -4.5, -7.5].map((z) => (
        <React.Fragment key={`lane-${z}`}>
          <mesh position={[-4.55, FLOOR_Y + 0.02, z]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.07, 0.02, 2.0]} />
            <meshStandardMaterial
              color={room.secondaryAccent}
              emissive={room.secondaryAccent}
              emissiveIntensity={0.85}
            />
          </mesh>
          <mesh position={[4.55, FLOOR_Y + 0.02, z]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.07, 0.02, 2.0]} />
            <meshStandardMaterial
              color={room.secondaryAccent}
              emissive={room.secondaryAccent}
              emissiveIntensity={0.85}
            />
          </mesh>
        </React.Fragment>
      ))}

      {/* ═══════════════════════════════════════════════════════════════════════
          ARCHETYPE 1: TACTICAL INDOOR SHOOTING RANGE
         ═══════════════════════════════════════════════════════════════════════ */}
      {archetype === 'indoor_range' && (
        <group name="indoor-range-architecture">
          {/* Downrange Backstop Bunker Wall */}
          <mesh position={[0, 0.6, -7.2]} onPointerDown={onMiss}>
            <boxGeometry args={[20, 9.2, 0.6]} />
            <meshStandardMaterial
              map={textures.concrete}
              roughness={0.88}
              metalness={0.08}
            />
          </mesh>

          {/* Lower Backstop Berm Parapet */}
          <mesh position={[0, FLOOR_Y + 0.65, -6.1]} onPointerDown={onMiss}>
            <boxGeometry args={[18.8, 1.3, 1.8]} />
            <meshStandardMaterial
              map={textures.concrete}
              roughness={0.85}
              metalness={0.12}
            />
          </mesh>

          {/* Side Concrete Walls + Acoustic Vertical Baffle Ribs */}
          {([-9.2, 9.2] as const).map((xPos, sideIdx) => (
            <group key={`indoor-wall-${sideIdx}`}>
              <mesh
                position={[xPos, 0.6, 0.5]}
                rotation={[0, xPos < 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
                onPointerDown={onMiss}
              >
                <planeGeometry args={[18, 9.2]} />
                <meshStandardMaterial
                  map={textures.concrete}
                  roughness={0.86}
                  metalness={0.1}
                />
              </mesh>
              {[-5.2, -2.6, 0, 2.6, 5.2].map((zRib) => (
                <group key={`rib-${sideIdx}-${zRib}`}>
                  <mesh position={[xPos + (xPos < 0 ? 0.25 : -0.25), 0.6, zRib]} raycast={NO_RAYCAST}>
                    <boxGeometry args={[0.35, 8.6, 0.28]} />
                    <meshStandardMaterial map={textures.steelTex} roughness={0.45} metalness={0.72} />
                  </mesh>
                  <mesh position={[xPos + (xPos < 0 ? 0.44 : -0.44), 0.7, zRib]} raycast={NO_RAYCAST}>
                    <boxGeometry args={[0.04, 2.8, 0.08]} />
                    <meshStandardMaterial
                      color={room.accentColor}
                      emissive={room.accentColor}
                      emissiveIntensity={1.4}
                      toneMapped={false}
                    />
                  </mesh>
                </group>
              ))}
            </group>
          ))}

          {/* Overhead Steel Ceiling Deck & Skylight Banks */}
          <mesh position={[0, 5.0, 0.5]} rotation={[Math.PI / 2, 0, 0]} onPointerDown={onMiss}>
            <planeGeometry args={[19, 18]} />
            <meshStandardMaterial map={textures.steelTex} roughness={0.75} metalness={0.35} />
          </mesh>
          {[-4.2, -0.8, 2.6].map((zSkylight) => (
            <mesh key={`skybank-${zSkylight}`} position={[0, 4.92, zSkylight]} rotation={[Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
              <planeGeometry args={[8.4, 1.15]} />
              <meshBasicMaterial color={room.skylightColor} toneMapped={false} />
            </mesh>
          ))}

          {/* Overhead Steel Target Gantry Rail Beams */}
          {[-2.8, -5.0].map((zGantry) => (
            <group key={`gantry-${zGantry}`}>
              <mesh position={[0, 3.45, zGantry]} raycast={NO_RAYCAST}>
                <boxGeometry args={[17.8, 0.22, 0.24]} />
                <meshStandardMaterial map={textures.steelTex} roughness={0.4} metalness={0.78} />
              </mesh>
              <mesh position={[-7.6, 0.4, zGantry]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.26, 7.6, 0.26]} />
                <meshStandardMaterial map={textures.steelTex} roughness={0.4} metalness={0.78} />
              </mesh>
              <mesh position={[7.6, 0.4, zGantry]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.26, 7.6, 0.26]} />
                <meshStandardMaterial map={textures.steelTex} roughness={0.4} metalness={0.78} />
              </mesh>
            </group>
          ))}

          {/* Staged PolyHaven PBR Range Equipment Props (Barrels & Containers outside target lane) */}
          <EnvGLBProp asset="barrel" position={[-6.4, FLOOR_Y, -4.4]} scale={1.15} />
          <EnvGLBProp asset="barrel" position={[-7.1, FLOOR_Y, -3.7]} rotation={[0, 0.8, 0]} scale={1.1} />
          <EnvGLBProp asset="crate" position={[6.1, FLOOR_Y, -4.4]} rotation={[0, -0.35, 0]} scale={1.3} />
          <EnvGLBProp asset="crate" position={[6.2, FLOOR_Y + 0.56, -4.4]} rotation={[0, 0.15, 0]} scale={1.2} />
          <EnvGLBProp asset="barrel" position={[7.2, FLOOR_Y, -2.5]} rotation={[0, 1.4, 0]} scale={1.12} />
        </group>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          ARCHETYPE 2: COSMIC SHOOTING CHAMBER (Open Starfield + Space Gates)
         ═══════════════════════════════════════════════════════════════════════ */}
      {archetype === 'cosmic_chamber' && (
        <group name="cosmic-shooting-chamber">
          {/* Glowing Orbital Deck Edge Framing */}
          {([-6.4, 6.4] as const).map((xEdge, idx) => (
            <mesh key={`deck-edge-${idx}`} position={[xEdge, FLOOR_Y + 0.04, -3.2]} raycast={NO_RAYCAST}>
              <boxGeometry args={[0.22, 0.12, 22]} />
              <meshStandardMaterial
                color={room.accentColor}
                emissive={room.accentColor}
                emissiveIntensity={1.3}
                toneMapped={false}
              />
            </mesh>
          ))}

          {/* Distant Orbital Ring Halo & Downrange Space Structure */}
          <mesh position={[0, 0.2, -16]} raycast={NO_RAYCAST}>
            <torusGeometry args={[12.5, 0.24, 14, 72]} />
            <meshStandardMaterial
              color={room.steelColor}
              emissive={room.accentColor}
              emissiveIntensity={0.45}
              metalness={0.85}
              roughness={0.25}
            />
          </mesh>

          {/* Overhead Sci-Fi Space Bridge Beam */}
          <mesh position={[0, 3.85, -3.8]} raycast={NO_RAYCAST}>
            <boxGeometry args={[14.5, 0.28, 0.55]} />
            <meshStandardMaterial map={textures.steelTex} roughness={0.35} metalness={0.8} />
          </mesh>

          {/* CC0 Kenney Space Kit Architectural Gates & Pylons framing firing platform */}
          <EnvGLBProp asset="gate" position={[-6.7, FLOOR_Y, -3.6]} rotation={[0, 0.55, 0]} scale={1.35} tint={room.accentColor} />
          <EnvGLBProp asset="gate" position={[6.7, FLOOR_Y, -3.6]} rotation={[0, -0.55, 0]} scale={1.35} tint={room.accentColor} />
          <EnvGLBProp asset="pillar" position={[-5.9, FLOOR_Y, 0.4]} rotation={[0, 0.2, 0]} scale={1.45} tint={room.accentColor} />
          <EnvGLBProp asset="pillar" position={[5.9, FLOOR_Y, 0.4]} rotation={[0, -0.2, 0]} scale={1.45} tint={room.accentColor} />
          <EnvGLBProp asset="wall" position={[-7.5, FLOOR_Y, -7.8]} rotation={[0, 0.35, 0]} scale={1.4} />
          <EnvGLBProp asset="wall" position={[7.5, FLOOR_Y, -7.8]} rotation={[0, -0.35, 0]} scale={1.4} />
        </group>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          ARCHETYPE 3: FUTURISTIC TRAINING FACILITY (Kenney Sci-Fi Hangar Bay)
         ═══════════════════════════════════════════════════════════════════════ */}
      {archetype === 'futuristic_facility' && (
        <group name="futuristic-training-facility">
          {/* Modular Kenney Space Side Walls & Portal Framing */}
          <EnvGLBProp asset="wall" position={[-7.2, FLOOR_Y, -5.8]} rotation={[0, Math.PI / 2, 0]} scale={1.65} tint={room.accentColor} />
          <EnvGLBProp asset="wall" position={[-7.2, FLOOR_Y, -0.6]} rotation={[0, Math.PI / 2, 0]} scale={1.65} tint={room.accentColor} />
          <EnvGLBProp asset="wall" position={[7.2, FLOOR_Y, -5.8]} rotation={[0, -Math.PI / 2, 0]} scale={1.65} tint={room.accentColor} />
          <EnvGLBProp asset="wall" position={[7.2, FLOOR_Y, -0.6]} rotation={[0, -Math.PI / 2, 0]} scale={1.65} tint={room.accentColor} />

          <EnvGLBProp asset="gate" position={[-5.9, FLOOR_Y, -3.4]} rotation={[0, 0.45, 0]} scale={1.32} />
          <EnvGLBProp asset="gate" position={[5.9, FLOOR_Y, -3.4]} rotation={[0, -0.45, 0]} scale={1.32} />
          <EnvGLBProp asset="pillar" position={[-5.8, FLOOR_Y, 1.4]} scale={1.4} />
          <EnvGLBProp asset="pillar" position={[5.8, FLOOR_Y, 1.4]} scale={1.4} />

          {/* Lower Back Observation Retaining Wall + Glowing Data Trim */}
          <mesh position={[0, FLOOR_Y + 0.72, -7.6]} onPointerDown={onMiss}>
            <boxGeometry args={[17, 1.45, 0.7]} />
            <meshStandardMaterial map={textures.steelTex} roughness={0.38} metalness={0.76} />
          </mesh>
          <mesh position={[0, FLOOR_Y + 1.47, -7.25]} raycast={NO_RAYCAST}>
            <boxGeometry args={[16.2, 0.06, 0.08]} />
            <meshStandardMaterial
              color={room.accentColor}
              emissive={room.accentColor}
              emissiveIntensity={1.6}
              toneMapped={false}
            />
          </mesh>

          {/* Overhead Aerospace Hangar Trusses & Illuminated Rib Strips */}
          {[-4.2, -0.8, 2.6].map((zTruss) => (
            <group key={`sci-truss-${zTruss}`}>
              <mesh position={[0, 4.35, zTruss]} raycast={NO_RAYCAST}>
                <boxGeometry args={[16.5, 0.32, 0.45]} />
                <meshStandardMaterial map={textures.steelTex} roughness={0.4} metalness={0.8} />
              </mesh>
              <mesh position={[0, 4.16, zTruss]} raycast={NO_RAYCAST}>
                <boxGeometry args={[10.5, 0.05, 0.16]} />
                <meshBasicMaterial color={room.skylightColor} toneMapped={false} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          ARCHETYPE 4: INDUSTRIAL TRAINING COMPLEX (Steel Girders, Hazard Deck, PBR Props)
         ═══════════════════════════════════════════════════════════════════════ */}
      {archetype === 'industrial_complex' && (
        <group name="industrial-training-complex">
          {/* Warehouse Backstop Wall & Hazard Trim */}
          <mesh position={[0, 0.8, -7.8]} onPointerDown={onMiss}>
            <boxGeometry args={[20, 9.2, 0.6]} />
            <meshStandardMaterial map={textures.steelTex} roughness={0.62} metalness={0.55} />
          </mesh>
          <mesh position={[0, FLOOR_Y + 0.12, -2.5]} rotation={[-Math.PI / 2, 0, 0]} raycast={NO_RAYCAST}>
            <planeGeometry args={[14.5, 0.55]} />
            <meshStandardMaterial map={textures.hazardTex} roughness={0.7} metalness={0.2} />
          </mesh>

          {/* Side Corrugated Warehouse Bays */}
          {([-9.0, 9.0] as const).map((xPos, idx) => (
            <mesh
              key={`ind-wall-${idx}`}
              position={[xPos, 0.8, 0]}
              rotation={[0, xPos < 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
              onPointerDown={onMiss}
            >
              <planeGeometry args={[19, 9.2]} />
              <meshStandardMaterial map={textures.concrete} roughness={0.8} metalness={0.22} />
            </mesh>
          ))}

          {/* Heavy Structural Steel I-Beam Columns & Overhead Crane Girders */}
          {[-4.8, -1.2, 2.4].map((zBeam) => (
            <group key={`ind-frame-${zBeam}`}>
              <mesh position={[-6.8, 0.6, zBeam]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.42, 8.4, 0.42]} />
                <meshStandardMaterial map={textures.steelTex} roughness={0.48} metalness={0.78} />
              </mesh>
              <mesh position={[6.8, 0.6, zBeam]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.42, 8.4, 0.42]} />
                <meshStandardMaterial map={textures.steelTex} roughness={0.48} metalness={0.78} />
              </mesh>
              <mesh position={[0, 4.15, zBeam]} raycast={NO_RAYCAST}>
                <boxGeometry args={[14.2, 0.46, 0.42]} />
                <meshStandardMaterial map={textures.steelTex} roughness={0.45} metalness={0.8} />
              </mesh>
              <mesh position={[0, 3.88, zBeam]} raycast={NO_RAYCAST}>
                <boxGeometry args={[6.4, 0.08, 0.16]} />
                <meshBasicMaterial color={room.skylightColor} toneMapped={false} />
              </mesh>
            </group>
          ))}

          {/* Staged PolyHaven PBR Barrels & Heavy Equipment Containers */}
          <EnvGLBProp asset="barrel" position={[-5.7, FLOOR_Y, -4.6]} scale={1.18} />
          <EnvGLBProp asset="barrel" position={[-6.4, FLOOR_Y, -4.1]} rotation={[0, 1.1, 0]} scale={1.18} />
          <EnvGLBProp asset="barrel" position={[-5.8, FLOOR_Y, -3.5]} rotation={[0, 2.2, 0]} scale={1.18} />
          <EnvGLBProp asset="crate" position={[5.6, FLOOR_Y, -4.8]} rotation={[0, -0.25, 0]} scale={1.38} />
          <EnvGLBProp asset="crate" position={[5.7, FLOOR_Y + 0.59, -4.8]} rotation={[0, 0.12, 0]} scale={1.3} />
          <EnvGLBProp asset="crate" position={[6.7, FLOOR_Y, -3.2]} rotation={[0, -0.7, 0]} scale={1.25} />
        </group>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          ARCHETYPE 5: NEON COMBAT ARENA (Stepped Geometric Monoliths & Horizon Glow)
         ═══════════════════════════════════════════════════════════════════════ */}
      {archetype === 'neon_combat' && (
        <group name="neon-combat-arena">
          {/* Flanking Geometric Tactical Monoliths & Illuminated Neon Ribs */}
          {([-6.2, 6.2] as const).map((xSide, idx) => (
            <group key={`neon-flank-${idx}`}>
              <mesh position={[xSide, FLOOR_Y + 1.85, -3.6]} onPointerDown={onMiss}>
                <boxGeometry args={[1.6, 3.7, 2.1]} />
                <meshStandardMaterial map={textures.steelTex} roughness={0.42} metalness={0.68} />
              </mesh>
              <mesh position={[xSide + (xSide < 0 ? 0.82 : -0.82), FLOOR_Y + 2.0, -3.6]} raycast={NO_RAYCAST}>
                <boxGeometry args={[0.06, 3.2, 0.16]} />
                <meshStandardMaterial
                  color={idx === 0 ? room.accentColor : room.secondaryAccent}
                  emissive={idx === 0 ? room.accentColor : room.secondaryAccent}
                  emissiveIntensity={1.8}
                  toneMapped={false}
                />
              </mesh>
              <mesh position={[xSide * 1.12, FLOOR_Y + 1.1, 0.2]} onPointerDown={onMiss}>
                <boxGeometry args={[1.4, 2.2, 1.8]} />
                <meshStandardMaterial map={textures.concrete} roughness={0.55} metalness={0.35} />
              </mesh>
            </group>
          ))}

          {/* Distant Stylized Horizon Skyline Towers */}
          {[-14, -8, -2, 6, 13].map((xTower, idx) => (
            <mesh
              key={`city-${xTower}`}
              position={[xTower, FLOOR_Y + 3.2 + (idx % 3) * 1.6, -24 - (idx % 2) * 5]}
              raycast={NO_RAYCAST}
            >
              <boxGeometry args={[3.2, 8 + (idx % 3) * 3, 3.2]} />
              <meshStandardMaterial
                color="#120926"
                emissive={idx % 2 === 0 ? room.accentColor : room.secondaryAccent}
                emissiveIntensity={0.18}
                roughness={0.7}
              />
            </mesh>
          ))}

          {/* Angular Overhead Neon Arch */}
          <mesh position={[0, 3.65, -3.6]} raycast={NO_RAYCAST}>
            <boxGeometry args={[14.4, 0.25, 0.35]} />
            <meshStandardMaterial
              color={room.steelColor}
              emissive={room.accentColor}
              emissiveIntensity={0.65}
              metalness={0.75}
              roughness={0.3}
            />
          </mesh>
        </group>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          ARCHETYPE 6: OUTDOOR SHOOTING FACILITY (Sunlit Skybox, Mountains, Gantry)
         ═══════════════════════════════════════════════════════════════════════ */}
      {archetype === 'outdoor_facility' && (
        <group name="outdoor-shooting-facility">
          {/* Open-Air Low Concrete Side Range Berms */}
          <mesh position={[-7.8, FLOOR_Y + 0.9, -2.5]} onPointerDown={onMiss}>
            <boxGeometry args={[1.4, 1.8, 20]} />
            <meshStandardMaterial map={textures.concrete} roughness={0.9} metalness={0.05} />
          </mesh>
          <mesh position={[7.8, FLOOR_Y + 0.9, -2.5]} onPointerDown={onMiss}>
            <boxGeometry args={[1.4, 1.8, 20]} />
            <meshStandardMaterial map={textures.concrete} roughness={0.9} metalness={0.05} />
          </mesh>

          {/* Low Downrange Concrete Range Parapet */}
          <mesh position={[0, FLOOR_Y + 0.45, -7.2]} onPointerDown={onMiss}>
            <boxGeometry args={[17, 0.9, 1.2]} />
            <meshStandardMaterial map={textures.concrete} roughness={0.9} metalness={0.05} />
          </mesh>

          {/* Open-Sky Steel Target Gantry Frame */}
          <mesh position={[-6.8, 0.35, -4.6]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.28, 7.6, 0.28]} />
            <meshStandardMaterial map={textures.steelTex} roughness={0.5} metalness={0.72} />
          </mesh>
          <mesh position={[6.8, 0.35, -4.6]} raycast={NO_RAYCAST}>
            <boxGeometry args={[0.28, 7.6, 0.28]} />
            <meshStandardMaterial map={textures.steelTex} roughness={0.5} metalness={0.72} />
          </mesh>
          <mesh position={[0, 3.85, -4.6]} raycast={NO_RAYCAST}>
            <boxGeometry args={[14.2, 0.28, 0.32]} />
            <meshStandardMaterial map={textures.steelTex} roughness={0.5} metalness={0.72} />
          </mesh>

          {/* Layered Distant Mountain Ridge Silhouettes */}
          {mountainPeaks.map((m, idx) => (
            <mesh
              key={`peak-${idx}`}
              position={m.pos}
              rotation={[0, m.rot, 0]}
              raycast={NO_RAYCAST}
            >
              <coneGeometry args={[m.r, m.h, 6]} />
              <meshStandardMaterial
                color={spec.id === 'arctic_white' ? '#b8cbe0' : '#8a745d'}
                roughness={0.95}
                metalness={0.02}
              />
            </mesh>
          ))}

          {/* Sunlit Outdoor PolyHaven Range Crates & Barrels */}
          <EnvGLBProp asset="crate" position={[-6.0, FLOOR_Y, -3.4]} rotation={[0, 0.4, 0]} scale={1.3} />
          <EnvGLBProp asset="barrel" position={[6.0, FLOOR_Y, -3.8]} rotation={[0, 0.6, 0]} scale={1.15} />
          <EnvGLBProp asset="crate" position={[6.1, FLOOR_Y, -2.4]} rotation={[0, -0.5, 0]} scale={1.2} />
        </group>
      )}
    </group>
  );
});
