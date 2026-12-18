import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { WeaponId } from '../../types';
import { getWeaponDefinition } from '../../engine/weapons';
import { WebGLErrorBoundary } from '../../components/ui/WebGLErrorBoundary';
import { isWebGLSupported } from '../../utils/webglSupport';
import { WeaponModelContent } from './WeaponMeshes';

interface WeaponPreviewCanvasProps {
  weaponId: WeaponId;
  className?: string;
}

const PREVIEW_GL = {
  antialias: true,
  alpha: true,
};

const WeaponHangarFallback: React.FC<{
  weaponId: WeaponId;
  tilt: { yaw: number; pitch: number };
}> = ({ weaponId, tilt }) => (
  <div className="w-full h-full flex flex-col items-center justify-center relative select-none">
    <div
      className="relative flex items-center justify-center transition-transform duration-100"
      style={{
        transform: `perspective(600px) rotateY(${tilt.yaw * 28}deg) rotateX(${-tilt.pitch * 22}deg) scale(1.75)`,
      }}
    >
      <div className="absolute w-44 h-44 rounded-full border border-console-cyan/25 -z-10" />
      <div className="absolute w-28 h-28 rounded-full border border-lab-bevel/50 -z-10" />
      <WeaponSilhouette weaponId={weaponId} active />
    </div>
    <span className="mt-10 px-2.5 py-0.5 rounded-sm bg-lab-chassis/90 border border-lab-rule text-[10px] font-mono uppercase tracking-wider text-lab-label">
      2D Tactical Blueprint (WebGL Unavailable)
    </span>
  </div>
);

const PreviewStage: React.FC<{
  weaponId: WeaponId;
  dragDeltaRef: React.MutableRefObject<{ yaw: number; pitch: number; dragging: boolean }>;
}> = ({ weaponId, dragDeltaRef }) => {
  const weapon = getWeaponDefinition(weaponId);
  const groupRef = useRef<THREE.Group>(null);
  const idleYawRef = useRef(0);

  // Scale normalized model length cleanly to fill the preview box uniformly
  const displayScale = useMemo(() => {
    const targetVisualWidth = 2.25;
    return targetVisualWidth / Math.max(0.25, weapon.targetLength);
  }, [weapon.targetLength]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!dragDeltaRef.current.dragging) {
      idleYawRef.current += dt * 0.42;
    }
    if (groupRef.current) {
      // Side profile base (-PI/2 around Y puts barrel -Z pointing left/right cleanly)
      groupRef.current.rotation.y =
        -Math.PI / 2 + 0.25 + idleYawRef.current + dragDeltaRef.current.yaw;
      groupRef.current.rotation.x = THREE.MathUtils.clamp(
        0.1 + dragDeltaRef.current.pitch,
        -0.55,
        0.55
      );
    }
  });

  return (
    <>
      {/* Calibrated studio hangar lighting: top-left key spotlight + opposing rim lights so dark steel separates clearly */}
      <hemisphereLight args={['#f5f5f5', '#222222', 1.25]} />
      <ambientLight intensity={0.95} color="#e5e5e5" />
      <directionalLight position={[2.8, 4.5, 4.2]} intensity={2.25} color="#ffffff" />
      <directionalLight position={[-3.5, 2.2, -3.2]} intensity={1.95} color="#e5e5e5" />
      <pointLight position={[0, 1.5, 2.8]} intensity={1.45} color="#ffffff" />
      <pointLight position={[-1.8, -0.2, 1.6]} intensity={0.85} color="#7ef5ff" />

      {/* Precision turntable calibration rings & subtle dark hangar platter */}
      <mesh position={[0, -0.455, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.84, 0.87, 64]} />
        <meshBasicMaterial color="#00F0FF" transparent opacity={0.28} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.46, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.62, 0.65, 64]} />
        <meshBasicMaterial color="#737373" transparent opacity={0.38} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.465, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.84, 64]} />
        <meshBasicMaterial color="#262626" transparent opacity={0.42} side={THREE.DoubleSide} />
      </mesh>

      <group ref={groupRef} scale={displayScale}>
        <WeaponModelContent weapon={weapon} />
      </group>
    </>
  );
};

/**
 * Single interactive 3D R3F preview stage for the selected weapon.
 * Supports drag-to-inspect + gentle idle rotation without spawning 4 WebGL contexts.
 */
export const WeaponPreview: React.FC<WeaponPreviewCanvasProps> = ({
  weaponId,
  className = '',
}) => {
  const weapon = getWeaponDefinition(weaponId);
  const [isDragging, setIsDragging] = useState(false);
  const [webglReady, setWebglReady] = useState<boolean>(() => isWebGLSupported());
  const [fallbackTilt, setFallbackTilt] = useState({ yaw: 0, pitch: 0 });
  const dragStateRef = useRef({
    yaw: 0,
    pitch: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStateRef.current.dragging = true;
    dragStateRef.current.lastX = e.clientX;
    dragStateRef.current.lastY = e.clientY;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.dragging) return;
    const dx = e.clientX - dragStateRef.current.lastX;
    const dy = e.clientY - dragStateRef.current.lastY;
    dragStateRef.current.lastX = e.clientX;
    dragStateRef.current.lastY = e.clientY;
    dragStateRef.current.yaw += dx * 0.012;
    dragStateRef.current.pitch = THREE.MathUtils.clamp(
      dragStateRef.current.pitch + dy * 0.008,
      -0.45,
      0.45
    );
    if (!webglReady) {
      setFallbackTilt({
        yaw: THREE.MathUtils.clamp(dragStateRef.current.yaw, -1, 1),
        pitch: dragStateRef.current.pitch,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStateRef.current.dragging = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const fallbackNode = <WeaponHangarFallback weaponId={weaponId} tilt={fallbackTilt} />;

  return (
    <div
      className={`relative rounded-md border border-lab-bevel bg-lab-void shadow-[inset_0_0_54px_rgba(255,255,255,0.05)] overflow-hidden select-none ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      } ${className}`}
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 50% 42%, rgba(72, 72, 72, 0.56) 0%, rgba(28, 28, 28, 0.88) 54%, #101010 100%)',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      title="Drag to inspect 3D weapon"
    >
      {webglReady ? (
        <WebGLErrorBoundary resetKey={weaponId} onError={() => setWebglReady(false)} fallback={fallbackNode}>
          <Canvas
            camera={{ position: [0, 0.15, 2.75], fov: 36 }}
            gl={PREVIEW_GL}
            dpr={[1, 2]}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener(
                'webglcontextlost',
                (ev) => {
                  ev.preventDefault();
                  setWebglReady(false);
                },
                { once: true }
              );
            }}
          >
            <PreviewStage weaponId={weaponId} dragDeltaRef={dragStateRef} />
          </Canvas>
        </WebGLErrorBoundary>
      ) : (
        fallbackNode
      )}

      <div className="absolute top-3 left-3 pointer-events-none flex items-center gap-2">
        <span className="px-2 py-0.5 rounded-sm bg-lab-chassis/95 border border-lab-bevel text-[11px] font-mono uppercase tracking-wider text-lab-peak">
          {weapon.assetStatus === 'glb' ? '3D GLB Asset' : 'Modular 3D Rig'}
        </span>
        <span className="text-[11px] font-mono uppercase tracking-wider text-lab-ink">
          {weapon.shortName}
        </span>
      </div>

      <div className="absolute bottom-2.5 right-3 pointer-events-none text-[11px] font-mono uppercase tracking-wider text-lab-label">
        Drag to Inspect 3D
      </div>
    </div>
  );
};

/** Clean monochrome tactical silhouette thumbnail per weapon card */
export const WeaponSilhouette: React.FC<{
  weaponId: WeaponId;
  active?: boolean;
}> = ({ weaponId, active = false }) => {
  const stroke = active ? '#00F0FF' : '#C8C8C8';
  const fill = active ? '#00F0FF' : '#808080';
  const motionClass = active
    ? 'symbol-weapon-hover'
    : 'symbol-weapon-hover opacity-85 group-hover:opacity-100';

  switch (weaponId) {
    case 'pistol':
      return (
        <svg viewBox="0 0 120 44" className={`w-24 h-9 ${motionClass}`} aria-hidden="true">
          <path
            d="M22 12 H96 V20 H54 L48 39 H32 L37 22 H22 Z"
            fill={fill}
            fillOpacity={active ? '0.28' : '0.22'}
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="64" y="20" width="12" height="5" rx="1" fill="none" stroke={stroke} strokeWidth="1.2" />
          <line x1="25" y1="10" x2="29" y2="10" stroke={stroke} strokeWidth="1.6" />
          <line x1="91" y1="10" x2="94" y2="10" stroke={stroke} strokeWidth="1.6" />
        </svg>
      );
    case 'assault_rifle':
      return (
        <svg viewBox="0 0 140 44" className={`w-28 h-9 ${motionClass}`} aria-hidden="true">
          <path
            d="M8 17 H30 L34 15 H78 L80 17 H126 V21 H92 L88 26 H70 L66 39 H57 L59 26 H47 L42 36 H34 L36 25 H22 L12 31 H8 Z"
            fill={fill}
            fillOpacity={active ? '0.28' : '0.22'}
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="52" y="9" width="16" height="6" rx="1" fill="none" stroke={stroke} strokeWidth="1.3" />
          <line x1="126" y1="19" x2="134" y2="19" stroke={stroke} strokeWidth="2" />
        </svg>
      );
    case 'sniper':
      return (
        <svg viewBox="0 0 156 44" className={`w-32 h-9 ${motionClass}`} aria-hidden="true">
          <path
            d="M6 19 H32 L38 17 H82 V22 H148 V24.5 H96 L84 26 H66 L64 35 H54 L53 26 H40 L34 36 H27 L29 25 H12 L6 29 Z"
            fill={fill}
            fillOpacity={active ? '0.28' : '0.22'}
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Telescopic scope */}
          <path
            d="M44 10 H82 L88 8 H96 V15 H88 L82 13 H44 Z"
            fill="none"
            stroke={stroke}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <rect x="145" y="20.5" width="7" height="6" rx="0.8" fill="none" stroke={stroke} strokeWidth="1.2" />
        </svg>
      );
    case 'dmr':
    default:
      return (
        <svg viewBox="0 0 148 44" className={`w-30 h-9 ${motionClass}`} aria-hidden="true">
          <path
            d="M8 17 H32 L36 15 H96 V22 H138 V25 H96 L88 26 H72 L70 38 H58 L57 26 H44 L38 36 H30 L32 25 H16 L8 28 Z"
            fill={fill}
            fillOpacity={active ? '0.28' : '0.22'}
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* LPVO Optic */}
          <rect x="50" y="9" width="32" height="5" rx="1" fill="none" stroke={stroke} strokeWidth="1.3" />
          <line x1="138" y1="23.5" x2="144" y2="23.5" stroke={stroke} strokeWidth="2" />
        </svg>
      );
  }
};
