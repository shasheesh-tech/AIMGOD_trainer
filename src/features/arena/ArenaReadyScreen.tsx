import React from 'react';
import { Play, ArrowLeft, Crosshair, Target, Clock, Palette, Maximize2, Sliders, Activity } from 'lucide-react';
import {
  SessionConfig,
  SIZE_PRESETS,
  CUSTOM_SIZE_DEFAULT_MM,
} from '../../types';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { InteractiveParticleObject } from '../../components/three/InteractiveParticleObject';
import { CrosshairPreview, getCrosshairLabel } from '../../utils/crosshair';
import { getModeDefinition, getCategoryDefinition } from '../../engine/modes';
import { getWeaponDefinition } from '../../engine/weapons';
import { getArenaThemeDefinition } from '../../engine/arenas';

interface ArenaReadyScreenProps {
  config: SessionConfig;
  playlistStatus?: {
    name: string;
    stepIndex: number;
    totalSteps: number;
  } | null;
  onStartSession: () => void;
  onBackToDashboard: () => void;
}

export const ArenaReadyScreen: React.FC<ArenaReadyScreenProps> = ({
  config,
  playlistStatus = null,
  onStartSession,
  onBackToDashboard,
}) => {
  const modeDef = getModeDefinition(config.mode);
  const categoryDef = getCategoryDefinition(modeDef.category);
  const themeDef = getArenaThemeDefinition(config.arenaTheme);
  const weaponDef = getWeaponDefinition(config.weapon);

  const diameterMm =
    config.targetSize === 'custom'
      ? (config.customSizeMm ?? CUSTOM_SIZE_DEFAULT_MM)
      : SIZE_PRESETS[config.targetSize];

  const effectiveMm = Math.round(diameterMm * modeDef.radiusScale);

  const sizeLabel =
    modeDef.radiusScale !== 1
      ? `${effectiveMm}mm (${config.targetSize})`
      : config.targetSize === 'custom'
        ? `Custom — ${diameterMm}mm`
        : `${config.targetSize.charAt(0).toUpperCase() + config.targetSize.slice(1)} — ${diameterMm}mm`;

  const shapeLabel = config.targetShape === 'custom'
    ? 'Custom PNG'
    : config.targetShape.charAt(0).toUpperCase() + config.targetShape.slice(1);

  return (
    <div className="max-w-2xl mx-auto py-8 animate-fade-in space-y-8">
      {/* Interactive 3D Ballistic Projectile Hero */}
      <div className="text-center space-y-3">
        <div className="w-72 h-44 sm:w-80 sm:h-48 mx-auto rounded-lg bg-[#050608]/50 border border-[#35383E]/75 overflow-hidden">
          <InteractiveParticleObject
            variant="projectile"
            scale={1.18}
            className="w-full h-full"
            hint="DRAG 3D PROJECTILE"
          />
        </div>
        <div>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <Badge variant="cyan" size="md" pulse>
              {categoryDef.label} &bull; {(config.difficulty ?? 'standard').toUpperCase()}
            </Badge>
            {config.isBenchmark && (
              <Badge variant="amber" size="md">
                60S BENCHMARK
              </Badge>
            )}
            {playlistStatus && (
              <Badge variant="emerald" size="md">
                {playlistStatus.name} • STEP {playlistStatus.stepIndex + 1}/{playlistStatus.totalSteps}
              </Badge>
            )}
          </div>
          <h1 className="mt-2 text-3xl sm:text-4xl font-display font-extrabold uppercase tracking-wide title-cyan-chrome">
            {modeDef.name}
          </h1>
          <p className="text-sm text-[#9FA4AE] mt-1 max-w-lg mx-auto">
            {modeDef.objective}
          </p>
        </div>
      </div>

      {/* Config summary card */}
      <div className="lab-panel rounded-lg bg-[#0a0b0e]/55 border border-[#35383E]/75 backdrop-blur-[3px] overflow-hidden">
        {/* Card header */}
        <div className="px-6 py-3.5 border-b border-[#35383E]/60 flex items-center justify-between gap-3">
          <span className="text-xs font-mono text-console-cyan/85 uppercase tracking-widest font-semibold">Mission Parameters</span>
          <span className="text-[11px] font-mono text-console-bright uppercase title-chrome">{categoryDef.label}</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y divide-[#35383E]/55">
          {/* Mode */}
          <div className="p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#9FA4AE] uppercase tracking-widest">
              <Target className="w-3 h-3" /> Mode
            </div>
            <div className="text-xs font-display font-bold text-[#E4E2E3] uppercase">{modeDef.name}</div>
          </div>

          {/* Duration */}
          <div className="p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#9FA4AE] uppercase tracking-widest">
              <Clock className="w-3 h-3" /> Duration
            </div>
            <div className="text-lg font-display font-bold text-[#BEC7D7]">
              {config.duration}s
            </div>
          </div>

          {/* Shape */}
          <div className="p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#9FA4AE] uppercase tracking-widest">
              <Sliders className="w-3 h-3" /> Target
            </div>
            <div className="text-xs font-display font-bold text-[#E4E2E3] uppercase">{shapeLabel}</div>
          </div>

          {/* Size */}
          <div className="p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#9FA4AE] uppercase tracking-widest">
              <Maximize2 className="w-3 h-3" /> Size
            </div>
            <div className="text-xs font-display font-bold text-[#E4E2E3] uppercase leading-tight">{sizeLabel}</div>
          </div>

          {/* Target Behaviour & Equipped Weapon */}
          <div className="col-span-2 sm:col-span-3 p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#9FA4AE] uppercase tracking-widest">
              <Activity className="w-3 h-3" /> Target Behaviour
            </div>
            <div className="text-xs text-[#C5C6CC]">{modeDef.targetBehavior}</div>
          </div>

          <div className="col-span-2 sm:col-span-1 p-4 space-y-1">
            <div className="text-[10px] font-mono text-[#9FA4AE] uppercase tracking-widest">
              Weapon
            </div>
            <div className="text-xs font-display font-bold text-[#E4E2E3] uppercase leading-tight">
              {weaponDef.name}
            </div>
            <div className="text-[10px] font-mono text-[#9FA4AE] uppercase">
              {weaponDef.category}
            </div>
          </div>

          {/* Theme — spans half */}
          <div className="col-span-2 p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#9FA4AE] uppercase tracking-widest">
              <Palette className="w-3 h-3" /> Arena
            </div>
            <div className="flex items-center gap-2.5">
              <img
                src={themeDef.previewPng}
                alt={themeDef.label}
                className="w-12 h-7 rounded object-cover border border-[#4a5160]"
              />
              <div>
                <div className="text-xs font-display font-bold uppercase text-[#E4E2E3]">
                  {themeDef.label}
                </div>
                <div className="text-[10px] font-mono text-[#9FA4AE]">
                  {themeDef.lightingProfile}
                </div>
              </div>
            </div>
          </div>

          {/* Crosshair — spans half */}
          <div className="col-span-2 p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#9FA4AE] uppercase tracking-widest">
              <Crosshair className="w-3 h-3" /> Crosshair
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded bg-[#050608]/75 border border-[#8F9196]/55 flex items-center justify-center shrink-0">
                <CrosshairPreview style={config.crosshair ?? 'plus'} size={22} active />
              </div>
              <span className="text-xs font-display font-bold uppercase text-[#BEC7D7]">
                {getCrosshairLabel(config.crosshair ?? 'plus')}
              </span>
            </div>
          </div>

          {/* Custom PNG notice if applicable */}
          {config.targetShape === 'custom' && config.customTargetUrl && (
            <div className="col-span-2 sm:col-span-4 p-4 space-y-1">
              <div className="text-[10px] font-mono text-[#9FA4AE] uppercase tracking-widest">Custom PNG</div>
              <div className="flex items-center gap-2">
                <img
                  src={config.customTargetUrl}
                  alt="Custom target preview"
                  className="w-8 h-8 rounded object-contain bg-[#18191B] border border-[#35383E]"
                />
                <span className="text-xs text-[#BEC7D7] font-mono">Loaded</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Gameplay instructions */}
      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          { label: 'Aim', desc: 'Move mouse over targets' },
          {
            label: modeDef.isTracking ? 'Track' : 'Shoot',
            desc: modeDef.isTracking ? 'Stay aligned continuously' : 'Click to eliminate',
          },
          { label: 'Score', desc: modeDef.isTracking ? 'Time on target bonus' : 'Speed & accuracy bonus' },
        ].map((tip) => (
          <div key={tip.label} className="interactive-tile p-3 rounded-lg bg-[#0a0b0e]/55 border border-[#35383E]/70 hover:border-console-muted space-y-1">
            <div className="text-xs font-display font-bold uppercase tracking-wide title-chrome">{tip.label}</div>
            <div className="text-[11px] text-[#9FA4AE]">{tip.desc}</div>
          </div>
        ))}
      </div>

      {/* CTA Buttons */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <Button
          variant="ghost"
          size="md"
          icon={<ArrowLeft className="w-4 h-4" />}
          onClick={onBackToDashboard}
        >
          Back to Dashboard
        </Button>
        <Button
          variant="primary"
          size="lg"
          icon={<Play className="w-5 h-5 fill-current" />}
          onClick={onStartSession}
          className="sm:flex-1"
          fullWidth
        >
          Start Session
        </Button>
      </div>

      <p className="text-center text-[11px] font-mono text-[#8F9196]">
        FREE CURSOR AIM &bull; RAYCAST HIT DETECTION &bull; NO POINTER LOCK
      </p>
    </div>
  );
};
