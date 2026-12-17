import React from 'react';
import type { Screen } from '../../types';
import {
  BackgroundIntensity,
  SpaceParticleBackground,
} from '../three/SpaceParticleBackground';

interface ShellProps {
  children: React.ReactNode;
  screen?: Screen;
}

/**
 * Global Lab Viewport Shell:
 * - Mounts background at per-page intensity (dashboard/auth=medium, briefing/results/history=low).
 * - Unmounts background completely during active 3D gameplay ('arena') so zero GPU/CPU budget is shared.
 * - Includes center content-protection vignette so foreground typography stays AA legible.
 */
export const Shell: React.FC<ShellProps> = ({ children, screen = 'dashboard' }) => {
  const isGameplay = screen === 'arena';
  const bgIntensity: BackgroundIntensity =
    screen === 'dashboard' || screen === 'auth' ? 'medium' : 'low';

  return (
    <div className="relative min-h-[calc(100vh-4rem)] flex flex-col justify-between overflow-x-clip">
      {/* Unmounted cleanly during 3D Arena gameplay */}
      {!isGameplay && (
        <>
          <SpaceParticleBackground intensity={bgIntensity} />
          {/* Light readability vignette letting glowing cyan/emerald waves shine cleanly */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[1] bg-[radial-gradient(ellipse_at_50%_42%,rgba(11,11,11,0.10)_0%,rgba(11,11,11,0.22)_58%,rgba(6,6,6,0.44)_100%)]"
          />
        </>
      )}

      {/* Main Content Area aligned with unified PageFrame / Navbar gutters */}
      <main className="relative z-10 flex-1 w-full max-w-[1440px] min-[1800px]:max-w-[1640px] min-[2300px]:max-w-[1780px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
