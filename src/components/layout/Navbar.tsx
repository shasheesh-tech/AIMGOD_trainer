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
                className={`group tactile-press flex items-center gap-2 px-3.5 py-1.5 rounded-sm text-xs font-mono tracking-wider font-semibold uppercase cursor-pointer border console-focus ${
                  isActive
                    ? 'bg-lab-chassis text-lab-peak border-lab-bevel shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                    : 'text-lab-label hover:text-lab-peak hover:bg-lab-chassis/50 border-transparent'
                }`}
              >
                {isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-console-cyan shrink-0" />
                )}
                <span className={`inline-flex ${isActive ? 'text-console-cyan' : 'text-lab-label group-hover:text-lab-ink'}`}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Auth Info & Screen Quick Links */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {user.isLoggedIn ? (
            <div className="flex items-center gap-2.5 bg-lab-recess border border-lab-rule rounded-sm py-1 px-3">
              <div className="w-1.5 h-1.5 rounded-full bg-console-cyan" />
              <div className="text-left hidden sm:block">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-mono font-semibold text-lab-peak uppercase tracking-wide">
                    {user.username}
                  </span>
                  {user.authMode === 'demo' && (
                    <span className="px-1.5 py-0.2 rounded-sm bg-lab-void border border-console-cyan/40 text-[10px] font-mono uppercase text-console-cyan">
                      PREVIEW
                    </span>
                  )}
                  {user.authMode === 'supabase' && (
                    <span className="px-1.5 py-0.2 rounded-sm bg-lab-void border border-console-cyan/50 text-[10px] font-mono uppercase text-console-cyan">
                      CLOUD
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-mono text-lab-label block -mt-0.5 tabular-nums">
                  {user.authMode === 'supabase' ? `CLOUD // #${user.id.substring(0, 6)}` : `ID: #${user.id.substring(0, 6)}`}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleAuth}
                title="Sign out to Guest mode"
                className="text-[11px] text-lab-ink hover:text-lab-peak font-mono underline underline-offset-4 ml-1 cursor-pointer console-focus rounded-sm"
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
            className={`p-2 rounded-sm bg-lab-recess hover:bg-lab-chassis border border-lab-rule hover:border-lab-bevel text-lab-ink hover:text-lab-peak transition-colors cursor-pointer console-focus ${
              user.isLoggedIn ? 'inline-flex' : 'hidden sm:inline-flex'
            }`}
            title="Open Operative Authentication Terminal"
            aria-label="Open Operative Authentication Terminal"
          >
            <UserCheck className={`w-4 h-4 ${user.isLoggedIn ? 'text-console-cyan' : 'text-lab-label'}`} />
          </button>
        </div>
      </div>

      {/* Mobile nav bar */}
      <div className="md:hidden grid grid-cols-4 gap-1 py-2 border-t border-lab-rule bg-[#0B0B0B]/95 px-2">
        {navItems.map((item) => {
          const isActive =
            currentScreen === item.screen ||
            (item.screen === 'arena' && currentScreen === 'arena_ready');
          return (
            <button
              key={item.screen}
              type="button"
              onClick={() => onNavigate(item.screen)}
              className={`group tactile-press flex items-center justify-center gap-1 px-1 py-1.5 rounded-sm text-[10px] font-mono uppercase tracking-normal console-focus min-w-0 ${
                isActive ? 'text-lab-peak bg-lab-chassis border border-lab-bevel font-semibold' : 'text-lab-label'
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
