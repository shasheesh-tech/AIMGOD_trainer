import React from 'react';
import { LayoutDashboard, Target, Trophy, History, UserCheck, LogIn } from 'lucide-react';
import { Screen, UserProfile } from '../../types';
import { Button } from '../ui/Button';
import { AimGodLogo } from '../brand/AimGodLogo';

interface NavbarProps {
  currentScreen: Screen;
  onNavigate: (screen: Screen) => void;
  user: UserProfile;
  onToggleAuth: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentScreen,
  onNavigate,
  user,
  onToggleAuth,
}) => {
  const navItems: { screen: Screen; label: string; icon: React.ReactNode }[] = [
    { screen: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { screen: 'arena', label: 'Arena', icon: <Target className="w-4 h-4" /> },
    { screen: 'results', label: 'Results', icon: <Trophy className="w-4 h-4" /> },
    { screen: 'history', label: 'History', icon: <History className="w-4 h-4" /> },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-console-raised bg-[#0B0B0B]/88 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand / Logo */}
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex items-center cursor-pointer group select-none text-left console-focus rounded"
        >
          <AimGodLogo size="sm" subtitle="3D PRECISION PLATFORM" />
        </button>

        {/* Screen Switcher Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-1 bg-console-base/80 p-1 rounded border border-console-raised"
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
                className={`group tactile-press flex items-center gap-2 px-3.5 py-1.5 rounded-sm text-xs font-display tracking-wider font-semibold uppercase cursor-pointer border console-focus ${
                  isActive
                    ? 'bg-console-panel text-console-bright border-console-bright shadow-[0_0_16px_rgba(0,240,255,0.12)]'
                    : 'text-console-text hover:text-console-bright hover:bg-console-raised/45 border-transparent'
                }`}
              >
                {isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-console-cyan shrink-0 animate-pulse" />
                )}
                <span className={`symbol-interactive inline-flex ${isActive ? 'text-console-cyan symbol-active-spring' : ''}`}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Auth Info & Screen Quick Links */}
        <div className="flex items-center gap-2.5">
          {user.isLoggedIn ? (
            <div className="flex items-center gap-2.5 bg-console-panel/90 border border-console-raised rounded py-1 px-3">
              <div className="w-2 h-2 rounded-full bg-console-cyan" />
              <div className="text-left hidden sm:block">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-display font-semibold text-console-bright uppercase tracking-wide">
                    {user.username}
                  </span>
                  {user.authMode === 'demo' && (
                    <span className="px-1 py-0.2 rounded bg-console-base border border-console-cyan/40 text-[8px] font-mono uppercase text-console-cyan">
                      PREVIEW
                    </span>
                  )}
                  {user.authMode === 'supabase' && (
                    <span className="px-1 py-0.2 rounded bg-console-base border border-console-cyan/50 text-[8px] font-mono uppercase text-console-cyan">
                      CLOUD
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-mono text-console-text/80 block -mt-0.5">
                  {user.authMode === 'supabase' ? `CLOUD // #${user.id.substring(0, 6)}` : `ID: #${user.id.substring(0, 6)}`}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleAuth}
                title="Sign out to Guest mode"
                className="text-[11px] text-console-text hover:text-console-bright font-mono underline underline-offset-4 ml-1 cursor-pointer console-focus rounded"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              icon={<LogIn className="w-3.5 h-3.5" />}
              onClick={() => onNavigate('auth')}
              className="whitespace-nowrap shrink-0"
            >
              Sign In
            </Button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className="p-1.5 rounded bg-console-panel hover:bg-console-raised/70 border border-console-raised hover:border-console-muted text-console-text hover:text-console-bright transition-colors cursor-pointer console-focus"
            title="Open Operative Authentication Terminal"
          >
            <UserCheck className={`w-4 h-4 ${user.isLoggedIn ? 'text-console-cyan' : 'text-console-muted'}`} />
          </button>
        </div>
      </div>

      {/* Mobile nav bar */}
      <div className="md:hidden flex items-center justify-around py-2 border-t border-console-raised bg-[#0B0B0B]/95 px-2 overflow-x-auto">
        {navItems.map((item) => {
          const isActive =
              currentScreen === item.screen ||
              (item.screen === 'arena' && currentScreen === 'arena_ready');
          return (
            <button
              key={item.screen}
              type="button"
              onClick={() => onNavigate(item.screen)}
              className={`group tactile-press flex items-center gap-1.5 px-3 py-1 rounded text-[11px] font-display uppercase tracking-wider console-focus ${
                isActive ? 'text-console-bright bg-console-panel border border-console-bright font-bold shadow-[0_0_12px_rgba(0,240,255,0.14)]' : 'text-console-text'
              }`}
            >
              <span className={`symbol-interactive inline-flex ${isActive ? 'text-console-cyan' : ''}`}>
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
};
