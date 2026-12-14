import React from 'react';
import { SpaceParticleBackground } from '../three/SpaceParticleBackground';

interface ShellProps {
  children: React.ReactNode;
}

export const Shell: React.FC<ShellProps> = ({ children }) => {
  return (
    <div className="relative min-h-[calc(100vh-4rem)] flex flex-col justify-between overflow-x-clip">
      {/* Deep-Space Particle & Wavy Space Mat Background */}
      <SpaceParticleBackground />

      {/* Light edge scrim so foreground text stays crisp while glowing wave/particle margins shine through */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] bg-[radial-gradient(circle_at_50%_35%,rgba(8,10,12,0.06)_0%,rgba(6,8,10,0.30)_100%)]"
      />

      {/* Main Content Area aligned with Header (1440px max, consistent gutters) */}
      <main className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        {children}
      </main>

      {/* Subtle Tactical Footer */}
      <footer className="relative z-10 border-t border-console-raised bg-[#0B0B0B]/80 backdrop-blur-sm py-3 text-center text-xs font-mono text-console-text/85">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-console-cyan" />
            <span>SYSTEM READY // MISSION CONSOLE</span>
          </div>
          <div className="text-console-text/75">
            AimGOD Training Lab &bull; Browser 3D Precision Aim Trainer
          </div>
        </div>
      </footer>
    </div>
  );
};
