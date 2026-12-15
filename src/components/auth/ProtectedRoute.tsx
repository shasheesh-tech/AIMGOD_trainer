import React from 'react';
import { ShieldAlert, LogIn, Play, Database } from 'lucide-react';
import { UserProfile } from '../../types';
import { Button } from '../ui/Button';

interface ProtectedRouteProps {
  user: UserProfile;
  isAuthInitializing?: boolean;
  hasLocalGuestSessions?: boolean;
  onRequestAuth: () => void;
  onReturnDashboard: () => void;
  allowGuestSandbox?: boolean;
  children: React.ReactNode;
}

/**
 * Route guard for user-owned cloud features (History Archive / Analytics).
 * Enforces that unauthenticated Guests see an explicit auth gate unless
 * they already have local guest runs in sandbox mode and wish to view them.
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  user,
  isAuthInitializing = false,
  hasLocalGuestSessions = false,
  onRequestAuth,
  onReturnDashboard,
  allowGuestSandbox = true,
  children,
}) => {
  if (isAuthInitializing) {
    return (
      <div className="max-w-lg mx-auto my-16 p-8 rounded-lg lab-panel console-panel text-center space-y-4">
        <div className="w-10 h-10 rounded-full border-2 border-console-cyan/30 border-t-console-cyan animate-spin mx-auto" />
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-[0.2em] text-console-cyan">
            Verifying Operative Session
          </div>
          <p className="text-xs text-console-text/80">
            Restoring encrypted authentication state...
          </p>
        </div>
      </div>
    );
  }

  const isAuthenticated = user.isLoggedIn && user.authMode === 'supabase';
  if (isAuthenticated) {
    return <>{children}</>;
  }

  // If Guest explicitly has local-only runs and sandbox preview is allowed,
  // render children with an explicit Guest isolation banner at the top.
  if (allowGuestSandbox && hasLocalGuestSessions) {
    return (
      <div className="space-y-4">
        <div className="p-3.5 rounded-lg bg-[#12161E]/95 border border-console-cyan/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Database className="w-4 h-4 text-console-cyan shrink-0 mt-0.5" />
            <div className="text-xs font-mono text-console-text/90">
              <span className="text-console-cyan font-semibold uppercase tracking-wider">
                Guest Local Sandbox:
              </span>{' '}
              Showing temporary browser runs only. Sign in to persist training history to your Supabase cloud profile.
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            icon={<LogIn className="w-3.5 h-3.5" />}
            onClick={onRequestAuth}
            className="shrink-0 whitespace-nowrap"
          >
            Sign In to Sync
          </Button>
        </div>
        {children}
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto my-14 p-7 rounded-lg lab-panel console-panel text-center space-y-5 animate-fade-in">
      <div className="w-14 h-14 rounded-lg bg-console-base border border-console-cyan/40 flex items-center justify-center mx-auto text-console-cyan shadow-[0_0_24px_rgba(0,240,255,0.16)]">
        <ShieldAlert className="w-7 h-7 symbol-active-float" />
      </div>

      <div className="space-y-2">
        <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-console-cyan">
          Protected Cloud Route
        </div>
        <h2 className="text-xl font-display font-extrabold uppercase tracking-wide title-chrome">
          Authentication Required
        </h2>
        <p className="text-xs sm:text-sm text-console-text/85 leading-relaxed">
          Your personal Cloud Training Archive, cross-device loadout settings, and
          historical analytics are isolated behind Supabase Row Level Security.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
        <Button
          variant="primary"
          size="md"
          icon={<LogIn className="w-4 h-4" />}
          onClick={onRequestAuth}
          className="w-full sm:w-auto whitespace-nowrap"
        >
          Sign In / Create Account
        </Button>
        <Button
          variant="outline"
          size="md"
          icon={<Play className="w-4 h-4" />}
          onClick={onReturnDashboard}
          className="w-full sm:w-auto whitespace-nowrap"
        >
          Train as Guest
        </Button>
      </div>
    </div>
  );
};
