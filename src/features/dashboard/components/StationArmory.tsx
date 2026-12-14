import React from 'react';
import { SessionConfig } from '../../../types';
import { WEAPON_LIST, getWeaponDefinition } from '../../../engine/weapons';
import { WeaponPreview, WeaponSilhouette } from '../../arena/WeaponPreview';
import { StationHeader } from './StationHeader';

interface StationArmoryProps {
  config: SessionConfig;
  onUpdateConfig: (partial: Partial<SessionConfig>) => void;
}

/**
 * Station 02 — Armory & Weapon Loadout.
 * Preserves the exact GLB WeaponPreview, 4 weapon cards, synergy/equipped badges,
 * silhouettes, and suggested-drill metadata inside the unified Mission Console frame.
 */
export const StationArmory: React.FC<StationArmoryProps> = ({
  config,
  onUpdateConfig,
}) => {
  const activeWeaponDef = getWeaponDefinition(config.weapon);

  return (
    <div className="lab-panel console-panel rounded-lg overflow-hidden">
      <StationHeader
        eyebrow="02 / ARMORY & WEAPON LOADOUT"
        title="Weapon Loadout & 3D Inspection"
        titleClassName="title-cyan-chrome"
        description="Equip your first-person viewmodel & tactical rig — mode selection always remains open."
        statusLabel="EQUIPPED"
        statusValue={activeWeaponDef.shortName}
      />

      <div className="p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 5 Cols: Preserved Interactive 3D Weapon GLB Stage */}
          <div className="lg:col-span-5 flex flex-col justify-center gap-2.5">
            <WeaponPreview
              weaponId={config.weapon}
              className="w-full aspect-[16/11] min-h-[250px] max-h-[360px]"
            />
            <div className="px-3.5 py-2.5 rounded-md console-well flex items-center justify-between gap-3 text-[11px] font-mono">
              <span className="text-console-text/85 truncate">
                {activeWeaponDef.assetNote}
              </span>
              <span className="text-console-bright uppercase shrink-0">
                {activeWeaponDef.category}
              </span>
            </div>
          </div>

          {/* Right 7 Cols: Preserved 4 Weapon Cards */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {WEAPON_LIST.map((w) => {
              const selected = activeWeaponDef.id === w.id;
              const isRecommended = w.recommendedModes.includes(config.mode);

              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onUpdateConfig({ weapon: w.id })}
                  aria-pressed={selected}
                  className={`group interactive-tile text-left p-3.5 rounded-lg flex flex-col justify-between gap-2.5 cursor-pointer console-focus ${
                    selected
                      ? 'console-card-selected shadow-[0_0_22px_rgba(0,240,255,0.14)]'
                      : 'console-card hover:border-console-muted'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-widest text-console-text/75">
                          {w.category}
                        </div>
                        <div
                          className={`font-display font-bold text-sm uppercase tracking-wide ${
                            selected ? 'title-cyan-chrome' : 'title-chrome'
                          }`}
                        >
                          {w.name}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isRecommended && (
                          <span className="px-1.5 py-0.5 rounded bg-console-base border border-console-cyan/35 text-[9px] font-mono uppercase text-console-cyan">
                            SYNERGY
                          </span>
                        )}
                        {selected && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-console-bright text-console-base font-mono font-bold text-[9px] uppercase shadow-[0_0_12px_rgba(0,240,255,0.3)]">
                            <span className="w-1.5 h-1.5 rounded-full bg-console-cyan animate-pulse" />
                            EQUIPPED
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="h-12 rounded-md console-well flex items-center justify-center overflow-hidden">
                      <WeaponSilhouette weaponId={w.id} active={selected} />
                    </div>

                    <p className="text-xs leading-relaxed text-console-text/85">
                      {w.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-console-raised flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="text-console-text/75 uppercase">
                      SUGGESTED: {w.recommendedLabel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
