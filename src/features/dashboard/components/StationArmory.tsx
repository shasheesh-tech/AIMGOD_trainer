import React from 'react';
import { SessionConfig } from '../../../types';
import { WEAPON_LIST, getWeaponDefinition } from '../../../engine/weapons';
import { WeaponPreview, WeaponSilhouette } from '../../arena/WeaponPreview';
import { InstrumentPanel } from '../../../components/ui/InstrumentPanel';
import { BracketChip } from '../../../components/ui/BracketChip';
import { StationHeader } from './StationHeader';

interface StationArmoryProps {
  config: SessionConfig;
  onUpdateConfig: (partial: Partial<SessionConfig>) => void;
}

/**
 * Station 02 — Armory & Weapon Loadout Hangar.
 * Full-height lit 3D Hangar inspection stage paired with an equal-height 2x2 weapon selector grid.
 */
export const StationArmory: React.FC<StationArmoryProps> = ({
  config,
  onUpdateConfig,
}) => {
  const activeWeaponDef = getWeaponDefinition(config.weapon);

  return (
    <InstrumentPanel variant="surface" className="overflow-hidden">
      <StationHeader
        eyebrow="02 / ARMORY & WEAPON LOADOUT"
        title="Weapon Loadout & Hangar Inspection"
        description="Inspect your first-person 3D weapon rig — any weapon can be equipped on any drill."
        statusLabel="EQUIPPED"
        statusValue={activeWeaponDef.shortName}
      />

      <div className="p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 6 Cols: Lit Studio Hangar Stage filling height cleanly */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <WeaponPreview
              weaponId={config.weapon}
              className="w-full flex-1 min-h-[320px] lg:min-h-[390px]"
            />
            <div className="px-4 py-3 rounded-sm console-well flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-lab-ink">
                {activeWeaponDef.assetNote}
              </span>
              <BracketChip tone="neutral">{activeWeaponDef.category}</BracketChip>
            </div>
          </div>

          {/* Right 6 Cols: 2x2 Equal-Height Weapon Selector Cards */}
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-stretch">
            {WEAPON_LIST.map((w) => {
              const selected = activeWeaponDef.id === w.id;
              const isRecommended = w.recommendedModes.includes(config.mode);

              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onUpdateConfig({ weapon: w.id })}
                  aria-pressed={selected}
                  className={`group lock-on-card apple-hover h-full text-left p-4 rounded-md flex flex-col justify-between gap-3 cursor-pointer console-focus ${
                    selected
                      ? 'console-card-selected apple-tab-shiny'
                      : 'console-card hover:border-lab-bevel'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 min-h-[20px]">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-lab-label truncate">
                          {w.category}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {selected && (
                            <BracketChip tone="cyan" dot>
                              Equipped
                            </BracketChip>
                          )}
                          {isRecommended && (
                            <BracketChip tone="ok">Synergy</BracketChip>
                          )}
                        </div>
                      </div>
                      <div className={`font-display font-bold text-sm uppercase tracking-wide leading-snug ${selected ? 'title-cyan-chrome' : 'title-chrome'}`}>
                        {w.name}
                      </div>
                    </div>

                    <div className="h-14 rounded-sm console-well flex items-center justify-center overflow-hidden">
                      <WeaponSilhouette weaponId={w.id} active={selected} />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[13px] font-sans text-lab-ink/85 leading-relaxed">
                      {w.description}
                    </p>
                    <div className="pt-2 border-t border-lab-rule text-[11px] font-mono text-lab-label uppercase tracking-wide">
                      Suggested: {w.recommendedLabel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </InstrumentPanel>
  );
};
