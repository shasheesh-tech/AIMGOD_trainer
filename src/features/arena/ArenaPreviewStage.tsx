import React from 'react';
import { Canvas } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { ArenaTheme } from '../../types';
import { getArenaThemeDefinition } from '../../engine/arenas';
import { WebGLErrorBoundary } from '../../components/ui/WebGLErrorBoundary';
import { ArenaEnvironment3D } from './ArenaEnvironment3D';

const NOOP = () => {};

/**
 * Clean standalone 3D Canvas renderer used via ?envPreview=<ArenaTheme>
 * to capture authentic WebGL screenshots of every 3D training environment.
 */
export const ArenaPreviewStage: React.FC<{ theme: ArenaTheme }> = ({ theme }) => {
  const spec = getArenaThemeDefinition(theme);
  const { room } = spec;

  return (
    <div className="w-screen h-screen bg-[#030406]">
      <WebGLErrorBoundary fallback={<div className="w-full h-full bg-[#060709]" />}>
        <Canvas
          camera={{ position: [0, 0.1, 7.6], fov: 56 }}
          gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
          dpr={[1, 2]}
        >
        <color attach="background" args={[room.fogColor]} />
        <fog attach="fog" args={[room.fogColor, room.fogNear, room.fogFar]} />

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
            intensity={0.95}
            color={room.accentColor}
            position={[-8, 2, -4]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[10, 4, 1]}
          />
          <Lightformer
            form="rect"
            intensity={0.75}
            color={room.dirLightColor}
            position={[8, 2, 2]}
            rotation={[0, -Math.PI / 2, 0]}
            scale={[10, 4, 1]}
          />
        </Environment>

        <hemisphereLight args={[room.skylightColor, room.floorTileB, 0.6]} />
        <ambientLight color={room.ambientColor} intensity={room.ambientIntensity} />
        <directionalLight
          position={[-3.5, 5.2, 6.5]}
          intensity={room.dirLightIntensity}
          color={room.dirLightColor}
        />
        <pointLight position={[-4.5, 2.2, 4.5]} intensity={0.5} color={room.accentColor} />
        <pointLight position={[4.5, -1.5, 4.5]} intensity={0.35} color={room.dirLightColor} />

        <ArenaEnvironment3D theme={spec.id} onMiss={NOOP} />

        {/* Sample 3 glowing cyan training targets floating in center range */}
        {(
          [
            [0, 0.95, 0],
            [-1.65, -0.35, 0],
            [1.65, -0.35, 0],
          ] as [number, number, number][]
        ).map((pos, idx) => (
          <mesh key={idx} position={pos}>
            <sphereGeometry args={[0.38, 28, 28]} />
            <meshStandardMaterial
              color="#00f0ff"
              emissive="#00a8c5"
              emissiveIntensity={0.45}
              roughness={0.22}
              metalness={0.25}
            />
          </mesh>
        ))}

        {/* Dummy THREE ref to guarantee THREE bundle usage */}
        <mesh visible={false}>
          <primitive object={new THREE.BufferGeometry()} attach="geometry" />
        </mesh>
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
};

export default ArenaPreviewStage;
