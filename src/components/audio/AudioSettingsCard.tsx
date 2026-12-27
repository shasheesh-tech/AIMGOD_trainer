import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Headphones,
  Play,
  Square,
  Volume2,
} from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { getAllAudioThemes, getAudioTheme } from '../../audio/themes/registry';
import type { AudioVolumeSettings, ThemePreloadReport } from '../../audio/types';
import type { AudioThemeId, WeaponId } from '../../types';
import { BracketChip } from '../ui/BracketChip';
import { AudioMixSliders } from './AudioMixSliders';

interface AudioSettingsCardProps {
  selectedThemeId: AudioThemeId;
  activeWeaponId: WeaponId;
  volumeSettings: AudioVolumeSettings;
  onSelectTheme: (themeId: AudioThemeId) => void;
  onUpdateVolume: (partial: Partial<AudioVolumeSettings>) => void;
  compactLayout?: boolean;
}

export const AudioSettingsCard: React.FC<AudioSettingsCardProps> = ({
  selectedThemeId,
  activeWeaponId,
  volumeSettings,
  onSelectTheme,
  onUpdateVolume,
  compactLayout = false,
}) => {
  const themes = getAllAudioThemes();
  const activeTheme = getAudioTheme(selectedThemeId);

  const [preloadReport, setPreloadReport] = useState<ThemePreloadReport | null>(() =>
    audioEngine.getCachedPreloadReport(activeTheme.id)
  );
  const [previewingThemeId, setPreviewingThemeId] = useState<AudioThemeId | null>(null);
  const [previewStepLabel, setPreviewStepLabel] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setPreloadReport(audioEngine.getCachedPreloadReport(activeTheme.id));
    void audioEngine.preloadTheme(activeTheme.id).then((report) => {
      if (active) setPreloadReport(report);
    });
    return () => {
      active = false;
    };
  }, [activeTheme.id]);

  useEffect(() => {
    return () => {
      audioEngine.cancelPreview();
    };
  }, []);

  const handlePreviewTheme = (themeId: AudioThemeId) => {
    if (previewingThemeId === themeId) {
      audioEngine.cancelPreview();
      setPreviewingThemeId(null);
      setPreviewStepLabel(null);
      return;
    }

    setPreviewingThemeId(themeId);
    setPreviewStepLabel('Loading theme cues...');
    void audioEngine.previewTheme(themeId, activeWeaponId, (label) => {
      if (label === null) {
        setPreviewingThemeId(null);
        setPreviewStepLabel(null);
      } else {
        setPreviewStepLabel(label);
      }
    });
  };

  const handleSelect = (themeId: AudioThemeId) => {
    audioEngine.playUiSelect();
    onSelectTheme(themeId);
  };

  return (
    <div className={compactLayout ? 'p-5 sm:p-6 space-y-4 flex-1 flex flex-col justify-between' : 'p-4 space-y-4'}>
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Headphones className="w-5 h-5 text-console-cyan shrink-0" />
          <div>
            <div className="text-xs sm:text-sm font-mono uppercase tracking-[0.18em] text-console-cyan font-semibold">
              Session Audio Engine
            </div>
            <div className="text-xs font-mono text-lab-label">
              Preloaded before launch &bull; Ranked-safe
            </div>
          </div>
        </div>

        {preloadReport ? (
          preloadReport.ready ? (
            preloadReport.flaggedCues.length > 0 ? (
              <BracketChip tone="warn" dot>
                Preloaded ({preloadReport.loadedCues}/{preloadReport.totalCues}) &bull; Unverified IP
              </BracketChip>
            ) : (
              <BracketChip tone="ok" dot>
                Preloaded ({preloadReport.loadedCues}/{preloadReport.totalCues})
              </BracketChip>
            )
          ) : (
            <BracketChip tone="warn" dot>
              Missing Cue(s) ({preloadReport.loadedCues}/{preloadReport.totalCues})
            </BracketChip>
          )
        ) : (
          <BracketChip tone="cyan">Preloading...</BracketChip>
        )}
      </div>

      {/* Modular Sound Theme Selector Cards (side-by-side on tablet/desktop) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {themes.map((theme) => {
          const isSelected = activeTheme.id === theme.id;
          const isPreviewing = previewingThemeId === theme.id;
          const isExternalUnverified = !theme.verified;

          return (
            <div
              key={theme.id}
              className={`rounded-sm border p-4 transition-all flex flex-col justify-between gap-3.5 ${
                isSelected
                  ? 'bg-lab-chassis/90 border-console-cyan/70 shadow-[0_0_20px_rgba(0,240,255,0.12)]'
                  : 'bg-lab-void/85 border-lab-rule hover:border-lab-bevel'
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelect(theme.id)}
                aria-pressed={isSelected}
                className="text-left space-y-2 cursor-pointer console-focus rounded-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-display font-bold text-base uppercase tracking-wide ${
                      isSelected ? 'text-console-cyan' : 'text-lab-peak'
                    }`}
                  >
                    {theme.name}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[10px] font-mono uppercase border shrink-0 whitespace-nowrap ${
                      isExternalUnverified
                        ? 'border-signal-warn/50 bg-signal-warn/10 text-signal-warn'
                        : isSelected
                          ? 'border-console-cyan/45 bg-console-cyan/10 text-console-cyan'
                          : 'border-lab-rule bg-lab-recess text-lab-label'
                    }`}
                  >
                    {isExternalUnverified ? (
                      <>
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>Ref WAV</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>DSP</span>
                      </>
                    )}
                  </span>
                </div>

                <p className="text-xs font-mono text-lab-ink/85 leading-relaxed">
                  {theme.tagline}
                </p>
              </button>

              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-lab-rule/80">
                <span className="text-xs font-mono text-lab-label truncate">
                  {isPreviewing && previewStepLabel
                    ? previewStepLabel
                    : (theme.weapons[activeWeaponId]?.label ?? activeWeaponId).replace(' Reference', '')}
                </span>
                <button
                  type="button"
                  onClick={() => handlePreviewTheme(theme.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer shrink-0 console-focus ${
                    isPreviewing
                      ? 'border-console-cyan bg-console-cyan/15 text-console-cyan'
                      : 'border-lab-bevel bg-lab-recess hover:border-console-cyan/55 text-lab-ink hover:text-lab-peak'
                  }`}
                >
                  {isPreviewing ? (
                    <>
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" />
                      <span>Preview</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Audition Row for Active Theme (All 4 Weapons + Hit Cues) */}
      <div className="p-3.5 rounded-sm console-well flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-mono uppercase tracking-wider text-lab-label flex items-center gap-1.5">
            <Crosshair className="w-3.5 h-3.5 text-console-cyan" />
            <span>{activeTheme.shortLabel} Fire:</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['pistol', 'assault_rifle', 'sniper', 'dmr'] as WeaponId[]).map((wId) => {
              const wCue = activeTheme.weapons[wId];
              const isEquipped = activeWeaponId === wId;
              return (
                <button
                  key={wId}
                  type="button"
                  onClick={() => void audioEngine.previewWeaponCue(activeTheme.id, wId)}
                  title={wCue.reference}
                  className={`px-2.5 py-1 rounded-sm border text-xs font-mono cursor-pointer transition-colors ${
                    isEquipped
                      ? 'border-console-cyan/60 bg-console-cyan/10 text-console-cyan font-semibold'
                      : 'border-lab-rule hover:border-console-cyan/55 bg-lab-recess text-lab-ink hover:text-console-cyan'
                  }`}
                >
                  {wCue.label.replace(' Reference', '')}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-lab-rule/60">
          <span className="text-xs font-mono uppercase tracking-wider text-lab-label">
            Hit Sequence:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {activeTheme.hits.map((h, idx) => (
              <button
                key={h.id}
                type="button"
                onClick={() => void audioEngine.previewHitCue(activeTheme.id, idx)}
                title={h.reference}
                className="px-2.5 py-1 rounded-sm border border-lab-rule hover:border-console-cyan/55 bg-lab-recess text-xs font-mono text-lab-ink hover:text-console-cyan cursor-pointer transition-colors"
              >
                {activeTheme.hits.length > 1 ? `Kill ${idx + 1}` : 'Hit Cue'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Explicit Asset Verification / Flagging Notice */}
      {preloadReport && !preloadReport.ready ? (
        <div className="p-3 rounded-sm bg-signal-warn/10 border border-signal-warn/45 text-xs font-mono text-signal-warn space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Missing / Failed Audio Cues Flagged (not substituted):</span>
          </div>
          {preloadReport.flaggedCues
            .filter((fc) => fc.severity === 'missing')
            .map((fc) => (
              <div key={fc.cueId} className="pl-5 text-[11px]">
                &bull; {fc.label} ({fc.cueId}): {fc.reason}
              </div>
            ))}
        </div>
      ) : (
        <p className="text-xs font-mono text-lab-label leading-relaxed">
          Audio Bank Notice: {activeTheme.license}.
        </p>
      )}

      {/* Independent 3-Channel Volume Controls */}
      <div className="pt-3 border-t border-lab-rule space-y-3">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-lab-label">
          <Volume2 className="w-4 h-4 text-console-cyan" />
          <span>Channel Volume Controls</span>
        </div>
        <AudioMixSliders
          settings={volumeSettings}
          onChange={onUpdateVolume}
          compact={compactLayout}
          spacious={compactLayout}
        />
      </div>
    </div>
  );
};
