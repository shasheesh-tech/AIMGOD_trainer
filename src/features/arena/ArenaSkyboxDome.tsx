import React, { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface ArenaSkyboxDomeProps {
  mode: 'daylight' | 'cosmos' | 'synth';
  zenithColor: string;
  horizonColor: string;
  sunTintColor: string;
  groundColor?: string;
}

const NO_RAYCAST: THREE.Object3D['raycast'] = () => {};

/**
 * Volumetric FBM skybox dome adapted from ZofDuty's procedural GLSL sky shader (MIT).
 * Renders distant sun disc, corona, drifting layered clouds / cosmic nebula haze, and horizon glow.
 */
export const ArenaSkyboxDome: React.FC<ArenaSkyboxDomeProps> = ({
  mode,
  zenithColor,
  horizonColor,
  sunTintColor,
  groundColor = '#1a1e26',
}) => {
  const uniforms = useMemo(
    () => ({
      uSunDir: { value: new THREE.Vector3(-0.48, 0.36, -0.78).normalize() },
      uZenith: { value: new THREE.Color(zenithColor) },
      uHorizon: { value: new THREE.Color(horizonColor) },
      uGround: { value: new THREE.Color(groundColor) },
      uSunTint: { value: new THREE.Color(sunTintColor) },
      uMode: { value: mode === 'daylight' ? 0 : mode === 'synth' ? 1 : 2 },
      uTime: { value: 0 },
    }),
    []
  );

  useEffect(() => {
    uniforms.uZenith.value.set(zenithColor);
    uniforms.uHorizon.value.set(horizonColor);
    uniforms.uGround.value.set(groundColor);
    uniforms.uSunTint.value.set(sunTintColor);
    uniforms.uMode.value = mode === 'daylight' ? 0 : mode === 'synth' ? 1 : 2;
  }, [uniforms, mode, zenithColor, horizonColor, sunTintColor, groundColor]);

  useFrame((_, delta) => {
    uniforms.uTime.value += delta;
  });

  const shaderMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uSunDir, uZenith, uHorizon, uGround, uSunTint;
          uniform float uTime;
          uniform int uMode;
          varying vec3 vDir;

          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float vnoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                       mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          float fbm(vec2 p) {
            float v = 0.0, a = 0.5;
            for (int i = 0; i < 4; i++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; }
            return v;
          }

          void main() {
            vec3 dir = normalize(vDir);
            float y = dir.y;
            float t = pow(clamp(y, 0.0, 1.0), 0.55);
            vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.85, t));

            if (y < 0.0) {
              col = mix(uHorizon, uGround, clamp(-y * 4.5, 0.0, 1.0));
            }

            float sunAmt = max(dot(dir, uSunDir), 0.0);

            if (uMode == 0) {
              // Daylight: crisp sun disc + corona + drifting clouds
              col += uSunTint * pow(sunAmt, 1400.0) * 3.2;
              col += uSunTint * pow(sunAmt, 160.0) * 0.55;
              col += uSunTint * pow(sunAmt, 14.0) * 0.25;
              if (y > 0.02) {
                vec2 cuv = dir.xz / (y + 0.18) * vec2(1.0, 2.2);
                float den = fbm(cuv * 1.9 + vec2(uTime * 0.008, 0.0));
                den = smoothstep(0.50, 0.78, den) * smoothstep(0.02, 0.14, y) * (1.0 - smoothstep(0.45, 0.92, y));
                vec3 cloudCol = mix(uHorizon, vec3(1.0), 0.55 + 0.35 * pow(sunAmt, 2.0));
                col = mix(col, cloudCol, den * 0.58);
              }
            } else if (uMode == 1) {
              // Synth: glowing horizon band + stylized sun disc
              float horizonGlow = exp(-abs(y) * 11.0);
              col += uSunTint * horizonGlow * 0.38;
              col += uSunTint * pow(sunAmt, 42.0) * 0.45;
            } else {
              // Cosmos: soft FBM nebula wisps across sky dome
              vec2 nuv = dir.xz / (abs(y) + 0.45) * 1.6;
              float neb = fbm(nuv + vec2(uTime * 0.003, -uTime * 0.002));
              col += uSunTint * smoothstep(0.45, 0.85, neb) * 0.16;
              float band = exp(-abs(y + dir.x * 0.22) * 7.5);
              col += uSunTint * band * 0.10;
            }

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [uniforms]
  );

  useEffect(() => {
    return () => {
      shaderMaterial.dispose();
    };
  }, [shaderMaterial]);

  return (
    <mesh raycast={NO_RAYCAST} frustumCulled={false}>
      <sphereGeometry args={[75, 32, 20]} />
      <primitive object={shaderMaterial} attach="material" />
    </mesh>
  );
};
