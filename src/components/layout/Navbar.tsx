import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  ChevronDown,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
  ShieldCheck,
  Sliders,
  Target,
  Trophy,
  UserCog,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  clampFpsSensitivity,
  DEFAULT_FPS_SENSITIVITY,
  FPS_SENSITIVITY_MAX,
  FPS_SENSITIVITY_MIN,
  FPS_SENSITIVITY_STEP,
  Screen,
  UserProfile,
} from '../../types';
import { AimGodLogo } from '../brand/AimGodLogo';
import { OperativeAvatar } from '../brand/OperativeAvatar';
import { AudioMixSliders } from '../audio/AudioMixSliders';
import type { AudioVolumeSettings } from '../../audio/types';

export interface NavbarPlayerSummary {
  rankLabel?: string;
  ratingValue?: number | null;
  sessionCount: number;
}

interface NavbarProps {
  currentScreen: Screen;
  onNavigate: (screen: Screen) => void;
  user: UserProfile;
  onToggleAuth: () => void;
  playerSummary?: NavbarPlayerSummary;
  fpsSensitivity?: number;
  onUpdateSensitivity?: (value: number) => void;
  audioVolumeSettings?: AudioVolumeSettings;
  onUpdateAudioVolume?: (partial: Partial<AudioVolumeSettings>) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentScreen,
  onNavigate,
  user,
  onToggleAuth,
  playerSummary,
  fpsSensitivity,
  onUpdateSensitivity,
  audioVolumeSettings,
  onUpdateAudioVolume,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLDivElement>(null);

  const normalizedSensitivity = clampFpsSensitivity(
    fpsSensitivity ?? DEFAULT_FPS_SENSITIVITY
  );
  const [sensDraft, setSensDraft] = useState<string>(() =>
    normalizedSensitivity.toFixed(1)
  );

  useEffect(() => {
    setSensDraft(normalizedSensitivity.toFixed(1));
  }, [normalizedSensitivity]);

  const applySensitivity = (nextValue: number) => {
    const clamped = clampFpsSensitivity(nextValue);
    setSensDraft(clamped.toFixed(1));
    onUpdateSensitivity?.(clamped);
  };

  const isRegistered = user.isLoggedIn && user.authMode === 'supabase';
  const displayName = user.isLoggedIn ? user.username : 'Guest Operative';
  const accountStatusLabel = isRegistered
    ? 'Registered'
    : user.authMode === 'demo' && user.isLoggedIn
      ? 'Preview'
      : 'Guest';
  const sessionCount = playerSummary?.sessionCount ?? 0;

  useEffect(() => {
    if (!profileOpen && !audioOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (profileOpen && dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (audioOpen && audioRef.current && !audioRef.current.contains(e.target as Node)) {
        setAudioOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
        setAudioOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [profileOpen, audioOpen]);

  const navItems: { screen: Screen; label: string; icon: React.ReactNode }[] = [
    { screen: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { screen: 'arena', label: 'Arena', icon: <Target className="w-4 h-4" /> },
    { screen: 'results', label: 'Results', icon: <Trophy className="w-4 h-4" /> },
    { screen: 'history', label: 'History', icon: <History className="w-4 h-4" /> },
    { screen: 'leaderboard', label: 'Leaderboard', icon: <Award className="w-4 h-4" /> },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-lab-rule bg-[#0B0B0B]/92 backdrop-blur-md">
      <div className="max-w-[1440px] min-[1800px]:max-w-[1640px] min-[2300px]:max-w-[1780px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Preserved Brand / Logo */}
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex items-center cursor-pointer group select-none text-left console-focus rounded-sm min-w-0 shrink"
        >
          <AimGodLogo size="sm" subtitle="3D PRECISION PLATFORM" />
        </button>

        {/* Screen Switcher Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-1 bg-lab-recess p-1 rounded-sm border border-lab-rule"
        >
          {navItems.map((item) => {
            const isActive =
              currentScreen === item.screen ||
              (item.screen === 'arena' && currentScreen === 'arena_ready');
            return (
              <button
                key={item.screen}
                type="button"
                onClick={() => onNavigate(item.screen)}
                aria-current={isActive ? 'page' : undefined}
                className={`group apple-hover flex items-center gap-2 px-3.5 py-1.5 rounded-sm text-xs font-mono tracking-wider font-semibold uppercase cursor-pointer border console-focus ${
                  isActive
                    ? 'apple-tab-shiny text-lab-peak'
                    : 'text-lab-label hover:text-lab-peak hover:bg-lab-chassis/55 hover:border-lab-bevel border-transparent'
                }`}
              >
                {isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-console-cyan shrink-0" />
                )}
                <span
                  className={`inline-flex ${
                    isActive ? 'text-console-cyan' : 'text-lab-label group-hover:text-lab-ink'
                  }`}
                >
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Premium User Profile, Audio Mix & Auth Action */}
        <div className="flex items-center gap-2 shrink-0">
          {audioVolumeSettings && onUpdateAudioVolume && (
            <div ref={audioRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setAudioOpen((open) => !open);
                }}
                aria-expanded={audioOpen}
                aria-haspopup="dialog"
                aria-label="Open audio volume controls"
                title="Audio Mix"
                className={`p-2 rounded-full border transition-all cursor-pointer console-focus ${
                  audioOpen
                    ? 'bg-[#101822] border-console-cyan/70 text-console-cyan shadow-[0_0_16px_rgba(0,240,255,0.18)]'
                    : 'bg-lab-recess/95 border-lab-rule hover:border-console-cyan/45 text-lab-ink hover:text-console-cyan'
                }`}
              >
                {audioVolumeSettings.uiMuted &&
                audioVolumeSettings.fireMuted &&
                audioVolumeSettings.hitMuted ? (
                  <VolumeX className="w-4 h-4 text-signal-warn" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>

              {audioOpen && (
                <div
                  role="dialog"
                  aria-label="Audio Volume Controls"
                  style={{ backgroundColor: 'rgba(10, 14, 20, 0.97)' }}
                  className="absolute right-0 top-[calc(100%+10px)] w-72 rounded-md border border-console-cyan/45 shadow-[0_20px_54px_rgba(0,0,0,0.88),0_0_28px_rgba(0,240,255,0.14)] backdrop-blur-xl overflow-hidden animate-fade-in z-50"
                >
                  <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-console-cyan/80 to-transparent" />
                  <div className="p-3.5 space-y-3">
                    <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider">
                      <span className="text-console-cyan font-semibold flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5" />
                        Audio Mix
                      </span>
                      <span className="text-lab-label">3 Channels</span>
                    </div>
                    <AudioMixSliders
                      settings={audioVolumeSettings}
                      onChange={onUpdateAudioVolume}
                      compact
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div ref={dropdownRef} className="relative flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAudioOpen(false);
                setProfileOpen((open) => !open);
              }}
            aria-expanded={profileOpen}
            aria-haspopup="menu"
            aria-label="Open player profile menu"
            className={`group apple-hover flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-full border transition-all cursor-pointer console-focus ${
              profileOpen
                ? 'bg-[#101822] border-console-cyan/70 shadow-[0_0_20px_rgba(0,240,255,0.18)]'
                : 'bg-lab-recess/95 border-lab-rule hover:border-console-cyan/45 hover:bg-lab-chassis/85'
            }`}
          >
            <OperativeAvatar size={32} isRegistered={isRegistered} />

            <div className="hidden sm:flex flex-col items-start text-left min-w-0 pr-0.5">
              <span className="text-xs font-display font-bold tracking-wide text-lab-peak truncate max-w-[132px]">
                {displayName}
              </span>
              <span className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-lab-label">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isRegistered ? 'bg-console-cyan shadow-[0_0_6px_rgba(0,240,255,0.85)]' : 'bg-lab-muted'
                  }`}
                />
                <span className={isRegistered ? 'text-console-cyan' : 'text-lab-label'}>
                  {accountStatusLabel}
                </span>
              </span>
            </div>

            <ChevronDown
              className={`w-3.5 h-3.5 text-lab-label group-hover:text-console-cyan transition-transform duration-150 ${
                profileOpen ? 'rotate-180 text-console-cyan' : ''
              }`}
            />
          </button>

          {/* Direct Quick Sign In / Sign Out Action */}
          {user.isLoggedIn ? (
            <button
              type="button"
              onClick={onToggleAuth}
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-lab-recess hover:bg-lab-chassis border border-lab-rule hover:border-console-cyan/45 text-[11px] font-mono uppercase tracking-wider text-lab-ink hover:text-lab-peak transition-colors cursor-pointer console-focus"
            >
              <LogOut className="w-3.5 h-3.5 text-console-cyan" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-console-cyan/12 hover:bg-console-cyan/20 border border-console-cyan/45 hover:border-console-cyan text-[11px] font-mono font-semibold uppercase tracking-wider text-console-cyan transition-all cursor-pointer console-focus whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          )}

          {/* Elegant Profile Dropdown Card */}
          {profileOpen && (
            <div
              role="menu"
              aria-label="Player Profile Details"
              style={{ backgroundColor: 'rgba(10, 14, 20, 0.97)' }}
              className="absolute right-0 top-[calc(100%+10px)] w-80 rounded-md border border-console-cyan/45 shadow-[0_20px_54px_rgba(0,0,0,0.88),0_0_28px_rgba(0,240,255,0.14)] backdrop-blur-xl overflow-hidden animate-fade-in z-50"
            >
              {/* Top Cyan Rim Accent */}
              <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-console-cyan/80 to-transparent" />

              <div className="p-4 space-y-4">
                {/* Identity Row */}
                <div className="flex items-center gap-3.5">
                  <OperativeAvatar size={48} isRegistered={isRegistered} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="font-display font-bold text-sm tracking-wide text-lab-peak truncate">
                      {displayName}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider border ${
                          isRegistered
                            ? 'bg-console-cyan/12 border-console-cyan/45 text-console-cyan'
                            : 'bg-lab-void border-lab-bevel text-lab-label'
                        }`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        {accountStatusLabel}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Activity Readout */}
                <div className="flex items-center justify-between px-3 py-2.5 rounded-sm bg-lab-void/90 border border-lab-rule">
                  <span className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-lab-label">
                    <Target className="w-3.5 h-3.5 text-console-cyan" />
                    <span>Completed Sessions</span>
                  </span>
                  <span className="font-display font-bold text-xs text-console-cyan tabular-nums">
                    {sessionCount} {sessionCount === 1 ? 'Run' : 'Runs'}
                  </span>
                </div>

                {/* Mouse / Touchpad Sensitivity Setting (0.0 – 5.0 in 0.1 steps) */}
                {onUpdateSensitivity && (
                  <div className="p-2.5 rounded-sm bg-lab-void/90 border border-lab-rule space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-lab-label">
                        <Sliders className="w-3 h-3 text-console-cyan" />
                        <span>Mouse / Touchpad Sens</span>
                      </span>
                      <span
                        data-testid="profile-sens-value"
                        className="text-xs font-mono font-bold text-console-cyan tabular-nums"
                      >
                        {normalizedSensitivity.toFixed(1)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          applySensitivity(normalizedSensitivity - FPS_SENSITIVITY_STEP)
                        }
                        disabled={normalizedSensitivity <= FPS_SENSITIVITY_MIN}
                        aria-label="Decrease sensitivity by 0.1"
                        className="px-1.5 py-1 rounded-sm border border-lab-rule bg-lab-recess text-[11px] font-mono text-lab-ink hover:border-lab-bevel hover:text-lab-peak disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        -0.1
                      </button>
                      <input
                        type="range"
                        min={FPS_SENSITIVITY_MIN}
                        max={FPS_SENSITIVITY_MAX}
                        step={FPS_SENSITIVITY_STEP}
                        value={normalizedSensitivity}
                        onChange={(e) => applySensitivity(Number(e.target.value))}
                        aria-label="Profile mouse and touchpad sensitivity"
                        className="flex-1 min-w-0 h-1.5 rounded-full appearance-none cursor-pointer bg-lab-bevel [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-console-cyan [&::-webkit-slider-thumb]:cursor-pointer console-focus"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          applySensitivity(normalizedSensitivity + FPS_SENSITIVITY_STEP)
                        }
                        disabled={normalizedSensitivity >= FPS_SENSITIVITY_MAX}
                        aria-label="Increase sensitivity by 0.1"
                        className="px-1.5 py-1 rounded-sm border border-lab-rule bg-lab-recess text-[11px] font-mono text-lab-ink hover:border-lab-bevel hover:text-lab-peak disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        +0.1
                      </button>
                      <input
                        type="number"
                        min={FPS_SENSITIVITY_MIN}
                        max={FPS_SENSITIVITY_MAX}
                        step={FPS_SENSITIVITY_STEP}
                        value={sensDraft}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setSensDraft(raw);
                          const parsed = Number(raw);
                          if (raw.trim() !== '' && Number.isFinite(parsed)) {
                            onUpdateSensitivity(clampFpsSensitivity(parsed));
                          }
                        }}
                        onBlur={() => setSensDraft(normalizedSensitivity.toFixed(1))}
                        aria-label="Exact sensitivity value"
                        className="w-14 px-1.5 py-1 rounded-sm border border-lab-rule bg-lab-recess text-right font-mono text-xs text-lab-peak tabular-nums focus:outline-none focus:border-console-cyan"
                      />
                    </div>

                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { label: '0.3 Low', val: 0.3 },
                        { label: '0.5 Std', val: 0.5 },
                        { label: '1.2 High', val: 1.2 },
                        { label: '2.5 Pad', val: 2.5 },
                      ].map((preset) => {
                        const active =
                          Math.abs(normalizedSensitivity - preset.val) < 0.05;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => applySensitivity(preset.val)}
                            className={`py-1 px-1 rounded-sm border text-[10px] font-mono transition-colors cursor-pointer ${
                              active
                                ? 'border-console-cyan/60 bg-console-cyan/10 text-console-cyan font-semibold'
                                : 'border-lab-rule bg-lab-recess text-lab-label hover:text-lab-ink hover:border-lab-bevel'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Action Controls */}
                <div className="pt-2 border-t border-lab-rule space-y-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileOpen(false);
                      onNavigate('auth');
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-sm bg-lab-recess hover:bg-lab-chassis border border-lab-rule hover:border-lab-bevel text-xs font-mono text-lab-ink hover:text-lab-peak transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <UserCog className="w-3.5 h-3.5 text-console-cyan" />
                      <span>{user.isLoggedIn ? 'Account Settings' : 'Sign In / Create Account'}</span>
                    </span>
                  </button>

                  {user.isLoggedIn && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileOpen(false);
                        onToggleAuth();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-sm bg-lab-void hover:bg-rose-500/12 border border-lab-rule hover:border-rose-400/45 text-xs font-mono text-lab-label hover:text-rose-300 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
          </div>
        </div>
      </div>

      {/* Mobile nav bar */}
      <div className="md:hidden grid grid-cols-5 gap-1 py-1.5 border-t border-lab-rule bg-[#0B0B0B]/95 px-1.5">
        {navItems.map((item) => {
          const isActive =
            currentScreen === item.screen ||
            (item.screen === 'arena' && currentScreen === 'arena_ready');
          return (
            <button
              key={item.screen}
              type="button"
              onClick={() => onNavigate(item.screen)}
              className={`group tactile-press flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-sm text-[9.5px] font-mono uppercase tracking-tight console-focus min-w-0 ${
                isActive
                  ? 'text-lab-peak bg-lab-chassis border border-lab-bevel font-semibold'
                  : 'text-lab-label'
              }`}
            >
              <span className={`inline-flex shrink-0 ${isActive ? 'text-console-cyan' : ''}`}>
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
};
