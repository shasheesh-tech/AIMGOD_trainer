import React from 'react';
import type { Screen } from '../../types';
import { AcidSquares } from '../background/AcidSquares';

export type BackgroundIntensity = 'medium' | 'low';

interface ShellProps {
  children: React.ReactNode;
  screen?: Screen;
  backgroundActive?: boolean;
}

/**
 * Global Lab Viewport Shell:
 * - Renders the interactive AcidSquares WebGL2 surface consistently across Dashboard, Auth, Briefing, Results, and History.
 * - Unmounts cleanly during active 3D gameplay ('arena') so zero GPU/CPU budget is shared with the shooting arena.
 */
export const Shell: React.FC<ShellProps> = ({
  children,
  screen = 'dashboard',
  backgroundActive = true,
}) => {
  const isGameplay = screen === 'arena';
  const bgIntensity: BackgroundIntensity =
    screen === 'dashboard' || screen === 'auth' ? 'medium' : 'low';
  const isFocusScreen = bgIntensity === 'low';

  return (
    <div className="relative min-h-[calc(100vh-4rem)] flex flex-col justify-between overflow-x-clip">
      {/* Global AcidSquares interactive background (unmounted during 3D Arena gameplay) */}
      {!isGameplay && backgroundActive && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#060709]"
        >
          <AcidSquares
            color="#121519"
            accentColor="#00f0ff"
            secondaryColor="#525d69"
            tileSize={1}
            gap={0.12}
            roundness={0.25}
            softness={0.5}
            bulge={0.32}
            rotation={35}
            gloss={0.78}
            waves={1}
            waveScale={1}
            speed={0.6}
            shape="square"
            pulse={1}
            pulseSpeed={0.45}
            pulseSpacing={1}
            pulseWidth={1}
            pulseOrigin="center"
            lighting="split"
            brightness={isFocusScreen ? 0.98 : 1.14}
            tilt={0.7}
            zoom={1}
            depth={11}
            grain={0.1}
            fade={0.08}
            opacity={isFocusScreen ? 0.9 : 1}
            intro={true}
            mouseInteraction={true}
            hoverEffect="press"
            mouseStrength={1}
            mouseRadius={0.35}
            pulseOnClick={true}
            detail="medium"
            dpr={1.5}
            data-testid="lab-background-canvas"
            data-intensity={bgIntensity}
          />
          {/* Subtle readability vignette keeping dark grey/cyan squares clear while preserving UI legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(6,7,9,0.06)_0%,rgba(6,7,9,0.20)_60%,rgba(3,4,6,0.46)_100%)]"
          />
        </div>
      )}

      {/* Main Content Area aligned with unified PageFrame / Navbar gutters */}
      <main
        className={`relative z-10 flex-1 w-full mx-auto px-4 sm:px-6 ${
          screen === 'arena_ready'
            ? 'max-w-[1720px] min-[1800px]:max-w-[1840px] lg:px-8 py-3 sm:py-4'
            : 'max-w-[1440px] min-[1800px]:max-w-[1640px] min-[2300px]:max-w-[1780px] lg:px-8 py-5 sm:py-6'
        }`}
      >
        {children}
      </main>

      {/* Neutral Optics Lab Footer */}
      {!isGameplay && (
        <footer className="relative z-10 border-t border-lab-rule bg-[#0B0B0B]/95 py-3 text-xs font-mono text-lab-label">
          <div className="max-w-[1440px] min-[1800px]:max-w-[1640px] min-[2300px]:max-w-[1780px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-console-cyan" />
              <span className="text-lab-ink/90">SYSTEM READY // PRECISION OPTICS LAB</span>
            </div>
            <div>AimGOD Training Lab &bull; Browser 3D Precision Aim Trainer</div>
          </div>
        </footer>
      )}
    </div>
  );
};
