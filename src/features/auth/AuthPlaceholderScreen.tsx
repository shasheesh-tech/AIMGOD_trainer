import React, { useState, useMemo, useEffect } from 'react';
import {
  LogIn,
  UserPlus,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  KeyRound,
  ArrowRight,
  Crosshair,
  Cpu,
  Layers,
  Fingerprint,
  Sparkles,
} from 'lucide-react';
import { UserProfile } from '../../types';
import { Button } from '../../components/ui/Button';
import { AimGodLogo } from '../../components/brand/AimGodLogo';
import { InteractiveAimGodLogo } from '../../components/brand/InteractiveAimGodLogo';
import { TargetSwitchingPreviewCanvas } from './TargetSwitchingPreviewCanvas';
import {
  authService,
  AuthViewMode,
  evaluatePasswordStrength,
  OAuthProviderId,
} from '../../services/authService';

interface AuthPlaceholderScreenProps {
  initialView?: AuthViewMode;
  currentUser?: UserProfile;
  onLoginSuccess: (user: UserProfile) => void;
  onProfileUpdated?: (user: UserProfile) => void;
  onSignOut?: () => void | Promise<void>;
  onContinueGuest: () => void;
}

const REMEMBER_PREF_KEY = 'aimgod_auth_remember_pref_v1';

export const AuthPlaceholderScreen: React.FC<AuthPlaceholderScreenProps> = ({
  initialView = 'login',
  currentUser,
  onLoginSuccess,
  onProfileUpdated,
  onSignOut,
  onContinueGuest,
}) => {
  const [view, setView] = useState<AuthViewMode>(initialView);
  const [pendingEmail, setPendingEmail] = useState('');
  const [canResendFromLogin, setCanResendFromLogin] = useState(false);
  const [profileCallsign, setProfileCallsign] = useState(currentUser?.username ?? '');

  // Form states — intentionally empty (no hardcoded credentials or defaults)
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    try {
      return localStorage.getItem(REMEMBER_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // Visibility & keyboard state
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Submission & feedback state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [authenticatedUser, setAuthenticatedUser] = useState<{
    profile: UserProfile;
    message: string;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(REMEMBER_PREF_KEY, rememberMe ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, [rememberMe]);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    if (currentUser?.isLoggedIn && currentUser.authMode === 'supabase') {
      setProfileCallsign(currentUser.username);
    }
  }, [currentUser?.id, currentUser?.isLoggedIn, currentUser?.authMode, currentUser?.username]);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const switchView = (nextView: AuthViewMode) => {
    setView(nextView);
    setBannerError(null);
    setStatusNotice(null);
    setFieldErrors({});
    setResetSentTo(null);
    setCanResendFromLogin(false);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setCapsLockOn(false);
  };

  const clearFieldError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
    if (bannerError) setBannerError(null);
    if (statusNotice) setStatusNotice(null);
  };

  const handleCapsCheck = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    setStatusNotice(null);
    setFieldErrors({});
    setCanResendFromLogin(false);
    setIsSubmitting(true);

    try {
      const res = await authService.signIn({ email, password, rememberMe });
      if (!res.ok || !res.data) {
        setFieldErrors(res.fieldErrors ?? {});
        const errMsg = res.error ?? 'Authentication could not be completed.';
        setBannerError(errMsg);
        if (errMsg.toLowerCase().includes('not confirmed')) {
          setPendingEmail(email.trim());
          setCanResendFromLogin(true);
        }
        return;
      }

      setAuthenticatedUser({
        profile: res.data,
        message: res.message ?? 'Operative terminal authenticated.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    setStatusNotice(null);
    setFieldErrors({});
    setCanResendFromLogin(false);
    setIsSubmitting(true);

    try {
      const res = await authService.signUp({
        username,
        email,
        password,
        confirmPassword,
      });
      if (!res.ok) {
        setFieldErrors(res.fieldErrors ?? {});
        setBannerError(res.error ?? 'Registration could not be completed.');
        return;
      }

      if (res.pendingConfirmation || !res.data) {
        const targetEmail = res.unconfirmedEmail ?? email.trim();
        setPendingEmail(targetEmail);
        setPassword('');
        setConfirmPassword('');
        setView('pending_confirmation');
        setStatusNotice(
          res.message ??
            `Verification link sent to ${targetEmail}. Confirm your email before signing in.`
        );
        return;
      }

      setAuthenticatedUser({
        profile: res.data,
        message: res.message ?? 'Operative cloud profile initialized.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    const targetEmail = (pendingEmail || email).trim();
    if (!targetEmail) return;
    setBannerError(null);
    setStatusNotice(null);
    setIsSubmitting(true);
    try {
      const res = await authService.resendConfirmation(targetEmail);
      if (!res.ok) {
        setBannerError(res.error ?? 'Could not resend confirmation email.');
        return;
      }
      setStatusNotice(res.message ?? `Verification email re-dispatched to ${targetEmail}.`);
      setCanResendFromLogin(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdatePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    setStatusNotice(null);
    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const res = await authService.updatePassword(password, confirmPassword);
      if (!res.ok || !res.data) {
        setFieldErrors(res.fieldErrors ?? {});
        setBannerError(res.error ?? 'Could not update password.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setAuthenticatedUser({
        profile: res.data,
        message: res.message ?? 'Password updated and session secured.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveProfileCallsign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser?.isLoggedIn || currentUser.authMode !== 'supabase') return;
    setBannerError(null);
    setStatusNotice(null);
    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const res = await authService.updateProfile(currentUser.id, profileCallsign);
      if (!res.ok || !res.data) {
        setFieldErrors(res.fieldErrors ?? {});
        setBannerError(res.error ?? 'Could not update callsign.');
        return;
      }
      onProfileUpdated?.(res.data);
      setStatusNotice(res.message ?? 'Operative callsign updated.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isActiveCloudSession =
    Boolean(currentUser?.isLoggedIn && currentUser.authMode === 'supabase') &&
    !authenticatedUser &&
    view !== 'update_password';

  const handleMagicLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    setStatusNotice(null);
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const res = await authService.requestMagicLink({ email });
      if (!res.ok) {
        setFieldErrors(res.fieldErrors ?? {});
        setBannerError(res.error ?? 'Could not dispatch magic access link.');
        return;
      }
      setStatusNotice(res.message ?? 'Encrypted magic access link prepared.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    setStatusNotice(null);
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const res = await authService.requestPasswordReset({ email });
      if (!res.ok || !res.data) {
        setFieldErrors(res.fieldErrors ?? {});
        setBannerError(res.error ?? 'Could not process recovery request.');
        return;
      }
      setResetSentTo(res.data.email);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasskey = async () => {
    setBannerError(null);
    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const res = await authService.signInWithPasskey();
      if (!res.ok) {
        setBannerError(res.error ?? 'Passkey authentication is unavailable.');
      } else {
        setStatusNotice(res.message ?? 'Awaiting FIDO2 Passkey verification...');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOAuth = async (provider: OAuthProviderId) => {
    setBannerError(null);
    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const res = await authService.signInWithOAuth(provider);
      if (!res.ok) {
        setBannerError(res.error ?? `${provider} OAuth could not start.`);
      } else {
        setStatusNotice(res.message ?? 'OAuth handshake initiated...');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const strengthColor = (idx: number): string => {
    if (strength.score === 0 || idx >= strength.score) return 'bg-console-raised';
    if (strength.score === 1) return 'bg-brand-rose';
    if (strength.score === 2) return 'bg-brand-amber';
    if (strength.score === 3) return 'bg-brand-emerald';
    return 'bg-console-cyan shadow-[0_0_8px_rgba(0,240,255,0.65)]';
  };

  const strengthLabelColor =
    strength.score === 4
      ? 'text-console-cyan'
      : strength.score === 3
        ? 'text-brand-emerald'
        : strength.score === 2
          ? 'text-brand-amber'
          : strength.score === 1
            ? 'text-brand-rose'
            : 'text-console-text/70';

  return (
    <div className="min-h-[calc(100vh-11rem)] flex items-center justify-center py-4 sm:py-7">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* ── LEFT PANEL: INTERACTIVE FLAME-EMITTING LOGO & 3D TARGET-SWITCHING ARENA ── */}
        <section
          aria-label="AimGODLabX Brand Terminal"
          className="order-2 lg:order-1 lg:col-span-6 lab-panel console-panel rounded-lg p-5 sm:p-7 flex flex-col justify-between gap-5 relative overflow-hidden"
        >
          {/* Ambient radial cyan highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-console-cyan/10 blur-3xl"
          />

          <div className="relative z-10 space-y-5">
            {/* Top Telemetry Row */}
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.24em] text-console-cyan font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-console-cyan animate-pulse" />
                TERMINAL ACCESS // V2.4
              </span>
              <span className="px-2 py-0.5 rounded bg-console-base border border-console-raised text-[9px] font-mono uppercase tracking-wider text-console-text/80">
                {authService.isBackendConnected ? 'SUPABASE AUTH' : 'ENV MISSING'}
              </span>
            </div>

            {/* Interactive Light-Blue Flame & Particle Emitting Logo Lockup */}
            <div className="flex flex-col sm:flex-row items-center gap-5 pt-2">
              <InteractiveAimGodLogo />

              <div className="min-w-0 text-center sm:text-left space-y-1">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <span className="font-display font-black text-2xl sm:text-3xl tracking-[0.14em] uppercase leading-none">
                    <span className="title-chrome">AIM</span>
                    <span className="title-cyan-chrome">GOD</span>
                  </span>
                  <span className="px-2 py-0.5 rounded border border-console-cyan/40 bg-[#090F11]/90 font-mono font-bold text-[10px] uppercase tracking-[0.18em] text-console-cyan">
                    LABX
                  </span>
                </div>
                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-console-text/80">
                  PRECISION FPS TRAINING SYSTEM
                </p>
                <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-console-cyan/85">
                  HOVER FLAME &bull; CLICK TO PULSE
                </p>
              </div>
            </div>

            {/* Hero Copy */}
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-display font-extrabold uppercase tracking-wide title-chrome leading-tight">
                Calibrate Your Precision Profile
              </h1>
              <p className="text-xs sm:text-sm text-console-text/85 leading-relaxed max-w-xl">
                Enter your AimGODLabX terminal to organize multi-mode aim drills,
                first-person weapon loadouts, and 3D training telemetry.
              </p>
            </div>
          </div>

          {/* Interactive 3D Target-Switching Elimination Arena (from user's target-shooting line design) */}
          <div className="relative z-10 rounded-lg console-well overflow-hidden flex flex-col">
            <TargetSwitchingPreviewCanvas />
            <div className="px-3.5 py-2 border-t border-console-raised bg-[#101318]/90 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider">
              <span className="text-console-cyan font-semibold">3D TARGET SWITCHING ARENA</span>
              <span className="inline-flex items-center gap-1.5 text-console-cyan">
                <span className="w-1.5 h-1.5 rounded-full bg-console-cyan animate-pulse" />
                LIVE 3D
              </span>
            </div>
          </div>

          {/* Compact 3-Column System Telemetry Pillars */}
          <div className="relative z-10 grid grid-cols-3 gap-2.5">
            {[
              { icon: Crosshair, label: '17 DRILLS', sub: '5 Disciplines' },
              { icon: Layers, label: '10 RANGES', sub: '3D Arenas' },
              { icon: Cpu, label: 'SUPABASE', sub: authService.isBackendConnected ? 'Cloud RLS Active' : 'Env Required' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="p-3 rounded-md console-well text-left space-y-1"
                >
                  <Icon className="w-4 h-4 text-console-cyan" />
                  <div className="text-[11px] font-display font-bold uppercase text-console-bright tracking-wider tabular-nums">
                    {item.label}
                  </div>
                  <div className="text-[10px] font-mono text-console-text/75">
                    {item.sub}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── RIGHT PANEL: MODERN AUTHENTICATION TERMINAL ── */}
        <section
          aria-label="Operative Authentication Form"
          className="order-1 lg:order-2 lg:col-span-6 lab-panel console-panel rounded-lg p-5 sm:p-7 flex flex-col justify-between relative overflow-hidden"
        >
          {/* Animated loading scanning beam along top edge */}
          {isSubmitting && (
            <div
              aria-hidden="true"
              className="absolute top-0 left-0 right-0 h-0.5 bg-console-raised overflow-hidden z-20"
            >
              <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-console-cyan to-transparent animate-auth-scan" />
            </div>
          )}

          {/* Compact mobile brand lockup */}
          <div className="lg:hidden pb-4 mb-4 border-b border-console-raised flex items-center justify-between gap-3">
            <AimGodLogo size="sm" animated subtitle="TERMINAL ACCESS" />
            <span className="px-2 py-0.5 rounded bg-console-base border border-console-raised text-[9px] font-mono uppercase tracking-wider text-console-text/80 shrink-0">
              {authService.isBackendConnected ? 'SUPABASE' : 'OFFLINE'}
            </span>
          </div>

          {isActiveCloudSession && currentUser ? (
            /* ── ACTIVE CLOUD PROFILE & SECURITY CONSOLE ── */
            <div className="my-auto py-4 space-y-5 animate-auth-panel">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.22em] text-console-cyan font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-console-cyan animate-pulse" />
                    ACTIVE CLOUD ACCOUNT
                  </div>
                  <h2 className="text-2xl font-display font-extrabold uppercase tracking-wide title-cyan-chrome mt-0.5">
                    {currentUser.username}
                  </h2>
                </div>
                <span className="px-2.5 py-1 rounded bg-console-base border border-console-cyan/40 text-[10px] font-mono uppercase text-console-cyan">
                  RLS SYNCED
                </span>
              </div>

              {bannerError && (
                <div
                  role="alert"
                  className="p-3 rounded-md bg-brand-rose/10 border border-brand-rose/50 text-brand-rose text-xs font-mono flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{bannerError}</span>
                </div>
              )}

              {statusNotice && !bannerError && (
                <div
                  role="status"
                  className="p-3 rounded-md bg-console-cyan/10 border border-console-cyan/40 text-console-bright text-xs font-mono flex items-start gap-2.5"
                >
                  <ShieldCheck className="w-4 h-4 text-console-cyan shrink-0 mt-0.5" />
                  <span>{statusNotice}</span>
                </div>
              )}

              <div className="p-4 rounded-md console-well space-y-2 text-xs font-mono">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-console-text/70 uppercase">EMAIL</span>
                  <span className="text-console-bright truncate">{currentUser.email}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-console-text/70 uppercase">OPERATIVE ID</span>
                  <span className="text-console-cyan">#{currentUser.id.substring(0, 12)}</span>
                </div>
              </div>

              <form onSubmit={handleSaveProfileCallsign} className="space-y-2.5">
                <label
                  htmlFor="auth-profile-callsign"
                  className="flex items-center justify-between text-[11px] font-mono text-console-text uppercase tracking-wider"
                >
                  <span>Update Callsign</span>
                  {fieldErrors.username && (
                    <span className="text-[10px] text-brand-rose">{fieldErrors.username}</span>
                  )}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <User className="w-4 h-4 text-console-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-profile-callsign"
                      type="text"
                      value={profileCallsign}
                      onChange={(e) => {
                        setProfileCallsign(e.target.value);
                        clearFieldError('username');
                      }}
                      placeholder="CALLSIGN"
                      disabled={isSubmitting}
                      className="w-full bg-console-base border border-console-raised focus:border-console-cyan rounded-md pl-10 pr-4 py-2.5 text-xs text-console-bright placeholder:text-console-muted outline-none font-mono console-focus uppercase"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="secondary"
                    size="md"
                    disabled={isSubmitting || profileCallsign.trim().toUpperCase() === currentUser.username}
                    className="whitespace-nowrap shrink-0"
                  >
                    {isSubmitting ? 'Saving...' : 'Save Callsign'}
                  </Button>
                </div>
              </form>

              <div className="pt-2 border-t border-console-raised flex flex-col sm:flex-row items-center gap-2.5">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  fullWidth
                  icon={<ArrowRight className="w-4 h-4" />}
                  iconPosition="right"
                  onClick={onContinueGuest}
                >
                  Return to Dashboard
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={() => switchView('update_password')}
                  className="w-full sm:w-auto whitespace-nowrap shrink-0"
                >
                  Change Password
                </Button>
                {onSignOut && (
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={() => void onSignOut()}
                    className="w-full sm:w-auto whitespace-nowrap shrink-0"
                  >
                    Sign Out
                  </Button>
                )}
              </div>
            </div>
          ) : authenticatedUser ? (
            /* ── AUTHENTICATED SUCCESS VIEW ── */
            <div className="my-auto py-8 space-y-6 animate-auth-panel">
              <div className="w-14 h-14 rounded-lg bg-console-base border border-console-cyan/60 flex items-center justify-center text-console-cyan shadow-[0_0_24px_rgba(0,240,255,0.22)]">
                <CheckCircle2 className="w-7 h-7 symbol-active-spring" />
              </div>

              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-console-base border border-console-cyan/40 text-[10px] font-mono uppercase tracking-widest text-console-cyan">
                  <span className="w-1.5 h-1.5 rounded-full bg-console-cyan animate-pulse" />
                  {authenticatedUser.profile.authMode === 'supabase'
                    ? 'CLOUD SESSION ACTIVE'
                    : 'LOCAL SESSION ACTIVE'}
                </div>
                <h2 className="text-2xl sm:text-3xl font-display font-extrabold uppercase tracking-wide title-cyan-chrome">
                  Welcome, {authenticatedUser.profile.username}
                </h2>
                <p className="text-xs sm:text-sm text-console-text/85 leading-relaxed">
                  {authenticatedUser.message}
                </p>
              </div>

              <div className="p-4 rounded-md console-well space-y-2 text-xs font-mono">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-console-text/70 uppercase">CALLSIGN</span>
                  <span className="text-console-bright font-bold">
                    {authenticatedUser.profile.username}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-console-text/70 uppercase">EMAIL</span>
                  <span className="text-console-bright truncate">
                    {authenticatedUser.profile.email}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-console-text/70 uppercase">SESSION TYPE</span>
                  <span className="text-console-cyan uppercase">
                    {authenticatedUser.profile.authMode === 'supabase'
                      ? 'Supabase Authenticated'
                      : 'Local Preview'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  fullWidth
                  icon={<ArrowRight className="w-4 h-4" />}
                  iconPosition="right"
                  onClick={() => onLoginSuccess(authenticatedUser.profile)}
                  className="whitespace-nowrap"
                >
                  Enter Dashboard
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={() => setAuthenticatedUser(null)}
                  className="shrink-0 w-full sm:w-auto whitespace-nowrap"
                >
                  Switch Account
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-console-cyan/85 font-semibold">
                      {view === 'forgot_password' || view === 'update_password'
                        ? 'CREDENTIAL RECOVERY'
                        : view === 'pending_confirmation'
                          ? 'EMAIL VERIFICATION REQUIRED'
                          : 'OPERATIVE AUTHENTICATION'}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-display font-extrabold uppercase tracking-wide title-cyan-chrome mt-0.5">
                      {view === 'login'
                        ? 'Authenticate Session'
                        : view === 'signup'
                          ? 'Create Operative Account'
                          : view === 'magic_link'
                            ? 'Encrypted Magic Link'
                            : view === 'pending_confirmation'
                              ? 'Confirm Your Email'
                              : view === 'update_password'
                                ? 'Set New Password'
                                : 'Reset Access Key'}
                    </h2>
                  </div>

                  {(view === 'forgot_password' || view === 'pending_confirmation' || view === 'update_password') && (
                    <button
                      type="button"
                      onClick={() => switchView('login')}
                      className="tactile-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-console-base border border-console-raised hover:border-console-muted text-[11px] font-mono uppercase text-console-text hover:text-console-bright cursor-pointer console-focus"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      {currentUser?.isLoggedIn && currentUser.authMode === 'supabase'
                        ? 'Back to Profile'
                        : 'Back to Sign In'}
                    </button>
                  )}
                </div>

                {/* 3-Tab Segmented Switcher: Sign In | Create Account | Magic Link */}
                {view !== 'forgot_password' && view !== 'pending_confirmation' && view !== 'update_password' && (
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="grid grid-cols-3 gap-1 p-1 rounded-md bg-console-base border border-console-raised"
                  >
                    {(
                      [
                        { id: 'login', label: 'Sign In' },
                        { id: 'signup', label: 'Create Account' },
                        { id: 'magic_link', label: 'Magic Link' },
                      ] as const
                    ).map((tab) => {
                      const active = view === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => switchView(tab.id)}
                          className={`tactile-press py-2 px-2 rounded text-[11px] font-display font-bold uppercase tracking-wider cursor-pointer console-focus ${
                            active
                              ? 'bg-console-panel text-console-cyan border border-console-cyan/50 shadow-[0_0_12px_rgba(0,240,255,0.14)]'
                              : 'text-console-text/80 hover:text-console-bright border border-transparent'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Modern Passwordless Passkey & OAuth Grid */}
                {view !== 'forgot_password' && view !== 'pending_confirmation' && view !== 'update_password' && (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={handlePasskey}
                      disabled={isSubmitting}
                      className="tactile-press w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-console-base hover:bg-console-raised/50 border border-console-cyan/45 hover:border-console-cyan text-xs font-display font-bold uppercase tracking-wider text-console-cyan cursor-pointer console-focus disabled:opacity-60"
                    >
                      <Fingerprint className="w-4 h-4 shrink-0" />
                      <span>Continue with Passkey</span>
                    </button>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handleOAuth('google')}
                        disabled={isSubmitting}
                        className="tactile-press inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-console-base hover:bg-console-raised/60 border border-console-raised hover:border-console-cyan/50 text-xs font-mono text-console-text hover:text-console-bright cursor-pointer console-focus disabled:opacity-60"
                      >
                        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            fill="#EA4335"
                            d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                          />
                        </svg>
                        <span>Google</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOAuth('discord')}
                        disabled={isSubmitting}
                        className="tactile-press inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-console-base hover:bg-console-raised/60 border border-console-raised hover:border-console-cyan/50 text-xs font-mono text-console-text hover:text-console-bright cursor-pointer console-focus disabled:opacity-60"
                      >
                        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="#8AEBFF" aria-hidden="true">
                          <path d="M20.3 4.4A19.7 19.7 0 0 0 15.4 3l-.7 1.4a18.2 18.2 0 0 0-5.4 0L8.6 3a19.7 19.7 0 0 0-4.9 1.4C.6 9-.2 13.5.2 18a19.9 19.9 0 0 0 6 3l1.3-2.1a12.8 12.8 0 0 1-2-.9l.5-.4a14 14 0 0 0 12 0l.5.4a12.8 12.8 0 0 1-2 .9L17.8 21a19.9 19.9 0 0 0 6-3c.5-5.2-.8-9.7-3.5-13.6zM8.5 15.3c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2zm7 0c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2z" />
                        </svg>
                        <span>Discord</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOAuth('github')}
                        disabled={isSubmitting}
                        className="tactile-press inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-console-base hover:bg-console-raised/60 border border-console-raised hover:border-console-cyan/50 text-xs font-mono text-console-text hover:text-console-bright cursor-pointer console-focus disabled:opacity-60"
                      >
                        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.11.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.67.79.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
                        </svg>
                        <span>GitHub</span>
                      </button>
                    </div>

                    {/* Divider */}
                    <div className="flex items-center gap-2.5 pt-1">
                      <div className="h-px flex-1 bg-console-raised" />
                      <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-console-text/60">
                        OR WITH CREDENTIALS
                      </span>
                      <div className="h-px flex-1 bg-console-raised" />
                    </div>
                  </div>
                )}

                {/* Alert / Interactive Handshake Feedback Banners */}
                {bannerError && (
                  <div
                    role="alert"
                    className="p-3 rounded-md bg-brand-rose/10 border border-brand-rose/50 text-brand-rose text-xs font-mono space-y-2 animate-auth-panel"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{bannerError}</span>
                    </div>
                    {canResendFromLogin && (
                      <div className="pl-6">
                        <button
                          type="button"
                          onClick={handleResendConfirmation}
                          disabled={isSubmitting}
                          className="text-[11px] font-mono uppercase tracking-wider text-console-cyan underline underline-offset-4 hover:text-console-bright cursor-pointer"
                        >
                          Resend Confirmation Email
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {statusNotice && !bannerError && (
                  <div
                    role="status"
                    className="p-3 rounded-md bg-console-cyan/10 border border-console-cyan/40 text-console-bright text-xs font-mono flex items-start gap-2.5 animate-auth-panel"
                  >
                    <ShieldCheck className="w-4 h-4 text-console-cyan shrink-0 mt-0.5" />
                    <span>{statusNotice}</span>
                  </div>
                )}

                {/* ── VIEW 1: SIGN IN ── */}
                {view === 'login' && (
                  <form
                    key="view-login"
                    onSubmit={handleSignInSubmit}
                    noValidate
                    className="space-y-3.5 animate-auth-panel"
                  >
                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-login-email"
                        className="flex items-center justify-between text-[11px] font-mono text-console-text uppercase tracking-wider"
                      >
                        <span>Email Address</span>
                        {fieldErrors.email && (
                          <span className="text-[10px] text-brand-rose">{fieldErrors.email}</span>
                        )}
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-console-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="auth-login-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            clearFieldError('email');
                          }}
                          placeholder="operative@domain.com"
                          disabled={isSubmitting}
                          aria-invalid={Boolean(fieldErrors.email)}
                          className={`w-full bg-console-base border rounded-md pl-10 pr-4 py-2.5 text-xs text-console-bright placeholder:text-console-muted outline-none transition-all font-mono console-focus ${
                            fieldErrors.email
                              ? 'border-brand-rose/70 focus:border-brand-rose'
                              : 'border-console-raised focus:border-console-cyan'
                          }`}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="auth-login-password"
                          className="text-[11px] font-mono text-console-text uppercase tracking-wider"
                        >
                          Password
                        </label>
                        <div className="flex items-center gap-2">
                          {capsLockOn && (
                            <span className="text-[10px] font-mono uppercase text-brand-amber">
                              CAPS LOCK ON
                            </span>
                          )}
                          {fieldErrors.password && (
                            <span className="text-[10px] font-mono text-brand-rose">
                              {fieldErrors.password}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-console-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="auth-login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            clearFieldError('password');
                          }}
                          onKeyUp={handleCapsCheck}
                          placeholder="Enter your password"
                          disabled={isSubmitting}
                          aria-invalid={Boolean(fieldErrors.password)}
                          className={`w-full bg-console-base border rounded-md pl-10 pr-10 py-2.5 text-xs text-console-bright placeholder:text-console-muted outline-none transition-all font-mono console-focus ${
                            fieldErrors.password
                              ? 'border-brand-rose/70 focus:border-brand-rose'
                              : 'border-console-raised focus:border-console-cyan'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-console-muted hover:text-console-bright cursor-pointer console-focus"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <label className="inline-flex items-center gap-2 text-xs font-mono text-console-text/85 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="w-3.5 h-3.5 rounded border-console-raised bg-console-base accent-[#00F0FF] cursor-pointer"
                        />
                        <span>Remember session preference</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => switchView('forgot_password')}
                        className="text-xs font-mono text-console-cyan/90 hover:text-console-cyan underline underline-offset-4 cursor-pointer console-focus rounded"
                      >
                        Forgot password?
                      </button>
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      size="lg"
                      disabled={isSubmitting}
                      icon={<LogIn className="w-4 h-4" />}
                    >
                      {isSubmitting ? 'Authenticating Terminal...' : 'Enter Training Terminal'}
                    </Button>

                    <div className="text-center text-xs font-mono text-console-text/75">
                      New to AimGODLabX?{' '}
                      <button
                        type="button"
                        onClick={() => switchView('signup')}
                        className="text-console-cyan hover:text-console-bright underline underline-offset-4 cursor-pointer console-focus rounded"
                      >
                        Create an operative account
                      </button>
                    </div>
                  </form>
                )}

                {/* ── VIEW 2: CREATE ACCOUNT ── */}
                {view === 'signup' && (
                  <form
                    key="view-signup"
                    onSubmit={handleSignUpSubmit}
                    noValidate
                    className="space-y-3 animate-auth-panel"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="auth-signup-username"
                          className="flex items-center justify-between text-[11px] font-mono text-console-text uppercase tracking-wider"
                        >
                          <span>Operative Callsign</span>
                          {fieldErrors.username && (
                            <span className="text-[10px] text-brand-rose truncate ml-2">
                              {fieldErrors.username}
                            </span>
                          )}
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-console-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="auth-signup-username"
                            type="text"
                            autoComplete="username"
                            value={username}
                            onChange={(e) => {
                              setUsername(e.target.value);
                              clearFieldError('username');
                            }}
                            placeholder="CALLSIGN_01"
                            disabled={isSubmitting}
                            aria-invalid={Boolean(fieldErrors.username)}
                            className={`w-full bg-console-base border rounded-md pl-10 pr-3 py-2 text-xs text-console-bright placeholder:text-console-muted outline-none transition-all font-mono console-focus ${
                              fieldErrors.username
                                ? 'border-brand-rose/70 focus:border-brand-rose'
                                : 'border-console-raised focus:border-console-cyan'
                            }`}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="auth-signup-email"
                          className="flex items-center justify-between text-[11px] font-mono text-console-text uppercase tracking-wider"
                        >
                          <span>Email Address</span>
                          {fieldErrors.email && (
                            <span className="text-[10px] text-brand-rose truncate ml-2">
                              {fieldErrors.email}
                            </span>
                          )}
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-console-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="auth-signup-email"
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              clearFieldError('email');
                            }}
                            placeholder="operative@domain.com"
                            disabled={isSubmitting}
                            aria-invalid={Boolean(fieldErrors.email)}
                            className={`w-full bg-console-base border rounded-md pl-10 pr-3 py-2 text-xs text-console-bright placeholder:text-console-muted outline-none transition-all font-mono console-focus ${
                              fieldErrors.email
                                ? 'border-brand-rose/70 focus:border-brand-rose'
                                : 'border-console-raised focus:border-console-cyan'
                            }`}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="auth-signup-password"
                          className="flex items-center justify-between text-[11px] font-mono text-console-text uppercase tracking-wider"
                        >
                          <span>Password</span>
                          {fieldErrors.password && (
                            <span className="text-[10px] text-brand-rose">{fieldErrors.password}</span>
                          )}
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-console-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="auth-signup-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              clearFieldError('password');
                            }}
                            onKeyUp={handleCapsCheck}
                            placeholder="Min 6 characters"
                            disabled={isSubmitting}
                            aria-invalid={Boolean(fieldErrors.password)}
                            className={`w-full bg-console-base border rounded-md pl-10 pr-10 py-2 text-xs text-console-bright placeholder:text-console-muted outline-none transition-all font-mono console-focus ${
                              fieldErrors.password
                                ? 'border-brand-rose/70 focus:border-brand-rose'
                                : 'border-console-raised focus:border-console-cyan'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((s) => !s)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-console-muted hover:text-console-bright cursor-pointer console-focus"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="auth-signup-confirm"
                          className="flex items-center justify-between text-[11px] font-mono text-console-text uppercase tracking-wider"
                        >
                          <span>Confirm Password</span>
                          {fieldErrors.confirmPassword && (
                            <span className="text-[10px] text-brand-rose">
                              {fieldErrors.confirmPassword}
                            </span>
                          )}
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-console-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="auth-signup-confirm"
                            type={showConfirmPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => {
                              setConfirmPassword(e.target.value);
                              clearFieldError('confirmPassword');
                            }}
                            placeholder="Repeat password"
                            disabled={isSubmitting}
                            aria-invalid={Boolean(fieldErrors.confirmPassword)}
                            className={`w-full bg-console-base border rounded-md pl-10 pr-10 py-2 text-xs text-console-bright placeholder:text-console-muted outline-none transition-all font-mono console-focus ${
                              fieldErrors.confirmPassword
                                ? 'border-brand-rose/70 focus:border-brand-rose'
                                : confirmPassword && confirmPassword === password
                                  ? 'border-brand-emerald/70 focus:border-brand-emerald'
                                  : 'border-console-raised focus:border-console-cyan'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((s) => !s)}
                            aria-label={
                              showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                            }
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-console-muted hover:text-console-bright cursor-pointer console-focus"
                          >
                            {showConfirmPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Tactical Password Strength Meter */}
                    <div className="p-2.5 rounded-md console-well space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider">
                        <span className="text-console-text/75">PASSWORD INTEGRITY</span>
                        <span className={`font-bold ${strengthLabelColor}`}>{strength.label}</span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[0, 1, 2, 3].map((idx) => (
                          <div
                            key={idx}
                            className={`h-1.5 rounded-full transition-all duration-200 ${strengthColor(idx)}`}
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[10px] font-mono text-console-text/70">
                        <span className={strength.checks.minLength ? 'text-brand-emerald' : ''}>
                          {strength.checks.minLength ? '✓' : '•'} 8+ chars
                        </span>
                        <span className={strength.checks.hasMixedCase ? 'text-brand-emerald' : ''}>
                          {strength.checks.hasMixedCase ? '✓' : '•'} Mixed case
                        </span>
                        <span
                          className={
                            strength.checks.hasNumber || strength.checks.hasSymbol
                              ? 'text-brand-emerald'
                              : ''
                          }
                        >
                          {strength.checks.hasNumber || strength.checks.hasSymbol ? '✓' : '•'} Number
                          or symbol
                        </span>
                      </div>
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      size="lg"
                      disabled={isSubmitting}
                      icon={<UserPlus className="w-4 h-4" />}
                    >
                      {isSubmitting ? 'Provisioning Profile...' : 'Create Operative Profile'}
                    </Button>
                  </form>
                )}

                {/* ── VIEW 3: MAGIC LINK ── */}
                {view === 'magic_link' && (
                  <form
                    key="view-magic"
                    onSubmit={handleMagicLinkSubmit}
                    noValidate
                    className="space-y-4 animate-auth-panel"
                  >
                    <div className="p-3.5 rounded-md console-well text-xs text-console-text/85 leading-relaxed flex items-start gap-2.5">
                      <Sparkles className="w-4 h-4 text-console-cyan shrink-0 mt-0.5" />
                      <span>
                        We will dispatch a single-use encrypted sign-in link directly to your
                        inbox via Supabase Auth.
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-magic-email"
                        className="flex items-center justify-between text-[11px] font-mono text-console-text uppercase tracking-wider"
                      >
                        <span>Email Address</span>
                        {fieldErrors.email && (
                          <span className="text-[10px] text-brand-rose">{fieldErrors.email}</span>
                        )}
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-console-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="auth-magic-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            clearFieldError('email');
                          }}
                          placeholder="operative@domain.com"
                          disabled={isSubmitting}
                          aria-invalid={Boolean(fieldErrors.email)}
                          className={`w-full bg-console-base border rounded-md pl-10 pr-4 py-2.5 text-xs text-console-bright placeholder:text-console-muted outline-none transition-all font-mono console-focus ${
                            fieldErrors.email
                              ? 'border-brand-rose/70 focus:border-brand-rose'
                              : 'border-console-raised focus:border-console-cyan'
                          }`}
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      size="lg"
                      disabled={isSubmitting}
                      icon={<Mail className="w-4 h-4" />}
                    >
                      {isSubmitting ? 'Encrypting Dispatch...' : 'Send Magic Access Link'}
                    </Button>
                  </form>
                )}

                {/* ── VIEW 4: FORGOT PASSWORD ── */}
                {view === 'forgot_password' && (
                  <div key="view-forgot" className="pt-1 animate-auth-panel">
                    {resetSentTo ? (
                      <div className="p-5 rounded-md console-well border border-console-cyan/40 space-y-4">
                        <div className="flex items-start gap-3">
                          <CheckCircle2 className="w-5 h-5 text-console-cyan shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <h3 className="text-sm font-display font-bold uppercase tracking-wide title-cyan-chrome">
                              Recovery Link Dispatched
                            </h3>
                            <p className="text-xs text-console-text/85 leading-relaxed">
                              If an account exists for{' '}
                              <span className="font-mono text-console-bright">{resetSentTo}</span>,
                              Supabase Auth has sent a secure password reset link to your inbox.
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          <Button
                            type="button"
                            variant="primary"
                            size="md"
                            onClick={() => switchView('login')}
                          >
                            Return to Sign In
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="md"
                            onClick={() => setResetSentTo(null)}
                          >
                            Try Different Email
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleForgotSubmit} noValidate className="space-y-4">
                        <div className="p-3.5 rounded-md console-well text-xs text-console-text/85 leading-relaxed flex items-start gap-2.5">
                          <KeyRound className="w-4 h-4 text-console-cyan shrink-0 mt-0.5" />
                          <span>
                            Enter the email tied to your AimGODLabX account. Supabase Auth will
                            send a secure one-time password recovery link to your inbox.
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="auth-reset-email"
                            className="flex items-center justify-between text-[11px] font-mono text-console-text uppercase tracking-wider"
                          >
                            <span>Account Email</span>
                            {fieldErrors.email && (
                              <span className="text-[10px] text-brand-rose">{fieldErrors.email}</span>
                            )}
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-console-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="auth-reset-email"
                              type="email"
                              autoComplete="email"
                              value={email}
                              onChange={(e) => {
                                setEmail(e.target.value);
                                clearFieldError('email');
                              }}
                              placeholder="operative@domain.com"
                              disabled={isSubmitting}
                              aria-invalid={Boolean(fieldErrors.email)}
                              className={`w-full bg-console-base border rounded-md pl-10 pr-4 py-2.5 text-xs text-console-bright placeholder:text-console-muted outline-none transition-all font-mono console-focus ${
                                fieldErrors.email
                                  ? 'border-brand-rose/70 focus:border-brand-rose'
                                  : 'border-console-raised focus:border-console-cyan'
                              }`}
                            />
                          </div>
                        </div>

                        <Button
                          type="submit"
                          variant="primary"
                          fullWidth
                          size="lg"
                          disabled={isSubmitting}
                          icon={<KeyRound className="w-4 h-4" />}
                        >
                          {isSubmitting ? 'Dispatching Request...' : 'Request Password Reset'}
                        </Button>
                      </form>
                    )}
                  </div>
                )}
                {/* ── VIEW 5: PENDING EMAIL CONFIRMATION ── */}
                {view === 'pending_confirmation' && (
                  <div key="view-pending-confirm" className="pt-1 space-y-4 animate-auth-panel">
                    <div className="p-5 rounded-md console-well border border-console-cyan/40 space-y-3">
                      <div className="flex items-start gap-3">
                        <Mail className="w-5 h-5 text-console-cyan shrink-0 mt-0.5" />
                        <div className="space-y-1.5">
                          <h3 className="text-sm font-display font-bold uppercase tracking-wide title-cyan-chrome">
                            Verify Your Email Address
                          </h3>
                          <p className="text-xs text-console-text/85 leading-relaxed">
                            Your AimGODLabX account has been created, and a confirmation email was
                            sent to{' '}
                            <span className="font-mono text-console-bright">
                              {pendingEmail || email}
                            </span>
                            . Open the link in your inbox before signing in.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5 pt-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="md"
                          disabled={isSubmitting}
                          onClick={handleResendConfirmation}
                        >
                          {isSubmitting ? 'Sending...' : 'Resend Confirmation Email'}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="md"
                          onClick={() => switchView('login')}
                        >
                          Go to Sign In
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── VIEW 6: PASSWORD RECOVERY / SET NEW PASSWORD ── */}
                {view === 'update_password' && (
                  <form
                    key="view-update-password"
                    onSubmit={handleUpdatePasswordSubmit}
                    noValidate
                    className="space-y-3.5 animate-auth-panel"
                  >
                    <div className="p-3.5 rounded-md console-well text-xs text-console-text/85 leading-relaxed flex items-start gap-2.5">
                      <KeyRound className="w-4 h-4 text-console-cyan shrink-0 mt-0.5" />
                      <span>
                        Recovery token verified. Choose a strong new password for your AimGODLabX
                        account.
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="auth-new-password"
                          className="text-[11px] font-mono text-console-text uppercase tracking-wider"
                        >
                          New Password
                        </label>
                        {fieldErrors.password && (
                          <span className="text-[10px] font-mono text-brand-rose">
                            {fieldErrors.password}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-console-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="auth-new-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            clearFieldError('password');
                          }}
                          onKeyUp={handleCapsCheck}
                          placeholder="Minimum 8 characters"
                          disabled={isSubmitting}
                          className="w-full bg-console-base border border-console-raised focus:border-console-cyan rounded-md pl-10 pr-10 py-2.5 text-xs text-console-bright placeholder:text-console-muted outline-none font-mono console-focus"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-console-muted hover:text-console-bright cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 pt-1">
                        {[0, 1, 2, 3].map((idx) => (
                          <div
                            key={idx}
                            className={`h-1 rounded-full transition-colors duration-200 ${strengthColor(idx)}`}
                          />
                        ))}
                      </div>
                      <div className={`text-[10px] font-mono ${strengthLabelColor}`}>
                        Strength: {strength.label}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-new-confirm-password"
                        className="flex items-center justify-between text-[11px] font-mono text-console-text uppercase tracking-wider"
                      >
                        <span>Confirm New Password</span>
                        {fieldErrors.confirmPassword && (
                          <span className="text-[10px] text-brand-rose">
                            {fieldErrors.confirmPassword}
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-console-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="auth-new-confirm-password"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            clearFieldError('confirmPassword');
                          }}
                          placeholder="Repeat new password"
                          disabled={isSubmitting}
                          className="w-full bg-console-base border border-console-raised focus:border-console-cyan rounded-md pl-10 pr-10 py-2.5 text-xs text-console-bright placeholder:text-console-muted outline-none font-mono console-focus"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((s) => !s)}
                          aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-console-muted hover:text-console-bright cursor-pointer"
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      size="lg"
                      disabled={isSubmitting}
                      icon={<KeyRound className="w-4 h-4" />}
                    >
                      {isSubmitting ? 'Updating Password...' : 'Save New Password'}
                    </Button>
                  </form>
                )}
              </div>

              {/* Footer: Backend Status + Guest Access */}
              <div className="mt-5 pt-4 border-t border-console-raised flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[11px] font-mono text-console-text/80">
                  <ShieldCheck className="w-4 h-4 text-console-cyan shrink-0" />
                  <span>
                    {authService.isBackendConnected
                      ? 'Supabase Auth Connected • RLS Protected'
                      : 'Supabase Not Configured • Guest Mode Only'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onContinueGuest}
                  className="tactile-press inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded bg-console-base hover:bg-console-raised/60 border border-console-raised hover:border-console-cyan/50 text-xs font-mono text-console-text hover:text-console-bright cursor-pointer console-focus shrink-0"
                >
                  <span>Continue as Guest</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
