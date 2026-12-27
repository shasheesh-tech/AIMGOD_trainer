import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { AudioVolumeSettings } from '../../audio/types';

interface AudioMixSlidersProps {
  settings: AudioVolumeSettings;
  onChange: (partial: Partial<AudioVolumeSettings>) => void;
  compact?: boolean;
  spacious?: boolean;
}

const CHANNELS: {
  key: 'ui' | 'fire' | 'hit';
  volKey: 'uiVolume' | 'fireVolume' | 'hitVolume';
  muteKey: 'uiMuted' | 'fireMuted' | 'hitMuted';
  label: string;
  desc: string;
}[] = [
  {
    key: 'ui',
    volKey: 'uiVolume',
    muteKey: 'uiMuted',
    label: 'Interface',
    desc: 'Menu ticks, 3-2-1 countdown & start cue',
  },
  {
    key: 'fire',
    volKey: 'fireVolume',
    muteKey: 'fireMuted',
    label: 'Weapon Firing',
    desc: 'Pistol, rifle, sniper & DMR shots',
  },
  {
    key: 'hit',
    volKey: 'hitVolume',
    muteKey: 'hitMuted',
    label: 'Hit Feedback',
    desc: 'Target elimination & hit confirmation cues',
  },
];

export const AudioMixSliders: React.FC<AudioMixSlidersProps> = ({
  settings,
  onChange,
  compact = false,
  spacious = false,
}) => {
  return (
    <div className={spacious ? 'space-y-4' : compact ? 'space-y-2' : 'space-y-3'}>
      {CHANNELS.map((ch) => {
        const rawVol = settings[ch.volKey];
        const muted = settings[ch.muteKey];
        const pct = Math.round((muted ? 0 : rawVol) * 100);

        return (
          <div key={ch.key} className={spacious ? 'space-y-1.5' : 'space-y-1'}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span
                  className={`${
                    spacious ? 'text-xs' : 'text-[11px]'
                  } font-mono uppercase tracking-wider text-lab-ink font-medium`}
                >
                  {ch.label}
                </span>
                {!compact && (
                  <p
                    className={`${
                      spacious ? 'text-xs' : 'text-[10px]'
                    } font-mono text-lab-label truncate`}
                  >
                    {ch.desc}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`${
                    spacious ? 'text-xs sm:text-sm w-10' : 'text-[11px] w-9'
                  } font-mono font-bold text-console-cyan tabular-nums text-right`}
                >
                  {pct}%
                </span>
                <button
                  type="button"
                  onClick={() => onChange({ [ch.muteKey]: !muted } as Partial<AudioVolumeSettings>)}
                  aria-label={muted ? `Unmute ${ch.label} audio` : `Mute ${ch.label} audio`}
                  title={muted ? 'Unmute' : 'Mute'}
                  className={`${
                    spacious ? 'p-1.5' : 'p-1'
                  } rounded-sm border transition-colors cursor-pointer ${
                    muted
                      ? 'border-signal-warn/50 bg-signal-warn/10 text-signal-warn'
                      : 'border-lab-rule bg-lab-recess text-lab-label hover:text-console-cyan hover:border-console-cyan/45'
                  }`}
                >
                  {muted || rawVol === 0 ? (
                    <VolumeX className={spacious ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
                  ) : (
                    <Volume2 className={spacious ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
                  )}
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(rawVol * 100)}
              onChange={(e) => {
                const nextVol = Number(e.target.value) / 100;
                onChange({
                  [ch.volKey]: nextVol,
                  ...(nextVol > 0 && muted ? { [ch.muteKey]: false } : {}),
                } as Partial<AudioVolumeSettings>);
              }}
              aria-label={`${ch.label} volume percentage`}
              className={`w-full rounded-full appearance-none cursor-pointer bg-lab-bevel [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-console-cyan [&::-webkit-slider-thumb]:cursor-pointer console-focus ${
                spacious
                  ? 'h-2 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4'
                  : 'h-1.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5'
              }`}
            />
          </div>
        );
      })}
    </div>
  );
};
