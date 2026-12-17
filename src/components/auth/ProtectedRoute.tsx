import React from 'react';
import { ShieldAlert, LogIn, Play, Database } from 'lucide-react';
import { UserProfile } from '../../types';
import { Button } from '../ui/Button';
import { PageFrame } from '../ui/PageFrame';
import { InstrumentPanel } from '../ui/InstrumentPanel';
import { BracketChip } from '../ui/BracketChip';
import { SkeletonPanel } from '../ui/SkeletonPanel';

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
      <PageFrame tier="briefing" className="my-12">
        <InstrumentPanel variant="surface" className="max-w-lg mx-auto p-8 text-center space-y-5">
          <div className="space-y-1.5">
            <BracketChip tone="cyan" dot>
              Verifying Operative Session
            </BracketChip>
            <p className="text-[13px] font-sans text-lab-label pt-1">
              Restoring authentication state...
            </p>
          </div>
          <SkeletonPanel rows={3} />
        </InstrumentPanel>
      </PageFrame>
    );
  }

  const isAuthenticated = user.isLoggedIn && user.authMode === 'supabase';
  if (isAuthenticated) {
    return <>{children}</>;
  }

  // If Guest explicitly has local-only runs and sandbox preview is allowed,
  // render children with an explicit neutral Guest isolation banner at the top.
  if (allowGuestSandbox && hasLocalGuestSessions) {
    return (
      <div className="space-y-4">
        <PageFrame tier="standard">
          <InstrumentPanel
            variant="surface"
            className="px-4 py-3 border-console-cyan/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <Database className="w-4 h-4 text-console-cyan shrink-0 mt-0.5" />
              <div className="text-xs font-mono text-lab-ink">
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
          </InstrumentPanel>
        </PageFrame>
        {children}
      </div>
    );
  }

  return (
    <PageFrame tier="briefing" className="my-12 animate-fade-in">
      <InstrumentPanel variant="hero" className="max-w-lg mx-auto p-7 text-center space-y-5">
        <div className="w-12 h-12 rounded-md bg-console-well border border-console-cyan/45 flex items-center justify-center mx-auto text-console-cyan">
          <ShieldAlert className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <div className="flex justify-center">
            <BracketChip tone="cyan" dot>
              Protected Cloud Route
            </BracketChip>
          </div>
          <h2 className="text-xl font-display font-bold uppercase tracking-wide text-lab-peak pt-1">
            Authentication Required
          </h2>
          <p className="text-[13px] font-sans text-lab-ink/85 leading-relaxed">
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
      </InstrumentPanel>
    </PageFrame>
  );
};
