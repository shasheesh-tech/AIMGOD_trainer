import type { User } from '@supabase/supabase-js';
import { UserProfile } from '../types';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type AuthViewMode =
  | 'login'
  | 'signup'
  | 'magic_link'
  | 'forgot_password'
  | 'pending_confirmation'
  | 'update_password';

export type OAuthProviderId = 'google' | 'discord' | 'github';

export type AuthLifecycleEvent =
  | 'SIGNED_IN'
  | 'SIGNED_OUT'
  | 'PASSWORD_RECOVERY'
  | 'USER_UPDATED';

export interface SignInPayload {
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface SignUpPayload {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface ResetPasswordPayload {
  email: string;
}

export interface AuthActionResult<T = UserProfile> {
  ok: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
  isDemoSession?: boolean;
  pendingConfirmation?: boolean;
  unconfirmedEmail?: string;
  message?: string;
}

export interface PasswordStrengthReport {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'EMPTY' | 'CRITICAL' | 'WEAK' | 'SOLID' | 'OPTIMAL';
  checks: {
    minLength: boolean;
    hasMixedCase: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
}

export interface AuthAdapter {
  readonly isBackendConnected: boolean;
  restoreSession(): Promise<{ profile: UserProfile | null; isRecovery: boolean }>;
  subscribeAuthState(
    onEvent: (event: AuthLifecycleEvent, profile: UserProfile | null) => void
  ): () => void;
  signIn(payload: SignInPayload): Promise<AuthActionResult<UserProfile>>;
  signUp(payload: SignUpPayload): Promise<AuthActionResult<UserProfile>>;
  resendConfirmation(email: string): Promise<AuthActionResult<{ email: string }>>;
  requestMagicLink(
    payload: ResetPasswordPayload
  ): Promise<AuthActionResult<{ email: string }>>;
  requestPasswordReset(
    payload: ResetPasswordPayload
  ): Promise<AuthActionResult<{ email: string }>>;
  updatePassword(
    newPassword: string,
    confirmPassword: string
  ): Promise<AuthActionResult<UserProfile>>;
  updateProfile(
    userId: string,
    username: string
  ): Promise<AuthActionResult<UserProfile>>;
  signInWithPasskey(): Promise<AuthActionResult<{ method: string }>>;
  signInWithOAuth(
    provider: OAuthProviderId
  ): Promise<AuthActionResult<{ provider: OAuthProviderId }>>;
  signOut(): Promise<UserProfile>;
  continueAsGuest(): UserProfile;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9_-]{3,20}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

export function evaluatePasswordStrength(password: string): PasswordStrengthReport {
  if (!password) {
    return {
      score: 0,
      label: 'EMPTY',
      checks: {
        minLength: false,
        hasMixedCase: false,
        hasNumber: false,
        hasSymbol: false,
      },
    };
  }

  const checks = {
    minLength: password.length >= 8,
    hasMixedCase: /[a-z]/.test(password) && /[A-Z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSymbol: /[^a-zA-Z0-9]/.test(password),
  };

  let raw = 0;
  if (password.length >= 6) raw += 1;
  if (checks.minLength) raw += 1;
  if (checks.hasMixedCase) raw += 1;
  if (checks.hasNumber || checks.hasSymbol) raw += 1;

  const score = Math.min(4, Math.max(1, raw)) as 1 | 2 | 3 | 4;
  const labels: Record<1 | 2 | 3 | 4, PasswordStrengthReport['label']> = {
    1: 'CRITICAL',
    2: 'WEAK',
    3: 'SOLID',
    4: 'OPTIMAL',
  };

  return {
    score,
    label: labels[score],
    checks,
  };
}

function buildGuestProfile(): UserProfile {
  return {
    id: 'guest_local',
    email: '',
    username: 'GUEST_OPERATIVE',
    displayName: 'Guest Operative',
    isLoggedIn: false,
    authMode: 'guest',
  };
}

function fallbackCallsign(authUser: User): string {
  const metaName =
    (authUser.user_metadata?.username as string | undefined) ||
    (authUser.user_metadata?.display_name as string | undefined) ||
    (authUser.email ? authUser.email.split('@')[0] : 'OPERATIVE');
  const cleaned = metaName.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase().slice(0, 20);
  return cleaned.length >= 3 ? cleaned : `OP_${authUser.id.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

async function resolveProfileFromSupabase(authUser: User): Promise<UserProfile> {
  if (!supabase) {
    return {
      id: authUser.id,
      email: authUser.email ?? '',
      username: fallbackCallsign(authUser),
      isLoggedIn: true,
      authMode: 'supabase',
    };
  }

  const { data: profileRow } = await supabase
    .from('profiles')
    .select('username, display_name')
    .eq('id', authUser.id)
    .maybeSingle();

  const username = profileRow?.username || fallbackCallsign(authUser);
  const displayName = profileRow?.display_name || username;

  return {
    id: authUser.id,
    email: authUser.email ?? '',
    username,
    displayName,
    isLoggedIn: true,
    authMode: 'supabase',
  };
}

function mapSupabaseAuthError(msg: string): string {
  const lower = msg.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password. Double-check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email address is not confirmed yet. Check your inbox or resend the verification email.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email is already registered. Try signing in instead.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many requests sent recently. Wait a brief moment before retrying.';
  }
  if (lower.includes('unsupported provider') || lower.includes('provider is not enabled')) {
    return 'This OAuth provider is not enabled in your Supabase Authentication Providers yet.';
  }
  return msg;
}

/**
 * Live Stage 2 Supabase Authentication Adapter.
 * Uses anon/publishable key + Supabase JWT session persistence & RLS.
 */
class SupabaseAuthAdapter implements AuthAdapter {
  readonly isBackendConnected = true;

  async restoreSession(): Promise<{ profile: UserProfile | null; isRecovery: boolean }> {
    if (!supabase) return { profile: null, isRecovery: false };

    const isRecoveryHash =
      typeof window !== 'undefined' && window.location.hash.includes('type=recovery');

    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.user) {
      return { profile: null, isRecovery: isRecoveryHash };
    }

    const profile = await resolveProfileFromSupabase(data.session.user);
    return { profile, isRecovery: isRecoveryHash };
  }

  subscribeAuthState(
    onEvent: (event: AuthLifecycleEvent, profile: UserProfile | null) => void
  ): () => void {
    if (!supabase) return () => {};

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        if (session?.user) {
          void resolveProfileFromSupabase(session.user).then((p) =>
            onEvent('PASSWORD_RECOVERY', p)
          );
        } else {
          onEvent('PASSWORD_RECOVERY', null);
        }
        return;
      }

      if (event === 'SIGNED_OUT' || !session?.user) {
        if (event === 'SIGNED_OUT') {
          onEvent('SIGNED_OUT', null);
        }
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        void resolveProfileFromSupabase(session.user).then((p) => {
          onEvent(event === 'USER_UPDATED' ? 'USER_UPDATED' : 'SIGNED_IN', p);
        });
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }

  async signIn(payload: SignInPayload): Promise<AuthActionResult<UserProfile>> {
    if (!supabase) return { ok: false, error: 'Supabase client is not configured.' };

    const email = payload.email.trim();
    const password = payload.password;
    const fieldErrors: Record<string, string> = {};

    if (!email) {
      fieldErrors.email = 'Email address is required.';
    } else if (!isValidEmail(email)) {
      fieldErrors.email = 'Enter a valid email format (e.g. name@domain.com).';
    }

    if (!password) {
      fieldErrors.password = 'Password is required.';
    } else if (password.length < 6) {
      fieldErrors.password = 'Password must be at least 6 characters.';
    }

    if (Object.keys(fieldErrors).length > 0) {
      return {
        ok: false,
        fieldErrors,
        error: 'Resolve the highlighted fields before authenticating.',
      };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      const isUnconfirmed = error.message.toLowerCase().includes('email not confirmed');
      return {
        ok: false,
        pendingConfirmation: isUnconfirmed,
        unconfirmedEmail: isUnconfirmed ? email : undefined,
        error: mapSupabaseAuthError(error.message),
      };
    }

    if (!data.user || !data.session) {
      return {
        ok: false,
        error: 'Authentication did not return an active session.',
      };
    }

    const profile = await resolveProfileFromSupabase(data.user);
    return {
      ok: true,
      data: profile,
      message: 'Authenticated with AimGODLabX Cloud. Your profile, settings, and history are synced.',
    };
  }

  async signUp(payload: SignUpPayload): Promise<AuthActionResult<UserProfile>> {
    if (!supabase) return { ok: false, error: 'Supabase client is not configured.' };

    const username = payload.username.trim();
    const email = payload.email.trim();
    const password = payload.password;
    const confirmPassword = payload.confirmPassword;
    const fieldErrors: Record<string, string> = {};

    if (!username) {
      fieldErrors.username = 'Callsign / display name is required.';
    } else if (!USERNAME_PATTERN.test(username)) {
      fieldErrors.username = 'Use 3–20 characters: letters, numbers, _ or -.';
    }

    if (!email) {
      fieldErrors.email = 'Email address is required.';
    } else if (!isValidEmail(email)) {
      fieldErrors.email = 'Enter a valid email format (e.g. name@domain.com).';
    }

    if (!password) {
      fieldErrors.password = 'Create a password to register.';
    } else if (password.length < 6) {
      fieldErrors.password = 'Minimum 6 characters required.';
    }

    if (!confirmPassword) {
      fieldErrors.confirmPassword = 'Confirm your password.';
    } else if (password !== confirmPassword) {
      fieldErrors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(fieldErrors).length > 0) {
      return {
        ok: false,
        fieldErrors,
        error: 'Complete all required registration fields accurately.',
      };
    }

    const cleanCallsign = username.toUpperCase();
    const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectTo,
        data: {
          username: cleanCallsign,
          display_name: username,
        },
      },
    });

    if (error) {
      return {
        ok: false,
        error: mapSupabaseAuthError(error.message),
      };
    }

    // When email confirmation is enabled, Supabase returns empty identities if email already exists
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        ok: false,
        error:
          'An account with this email may already exist. Try signing in or requesting a password reset.',
      };
    }

    // Confirm email enabled: user exists but no active session yet
    if (data.user && !data.session) {
      return {
        ok: true,
        pendingConfirmation: true,
        unconfirmedEmail: email,
        message: `Verification link dispatched to ${email}. Confirm your email inbox, then sign in or reload to enter the terminal.`,
      };
    }

    if (data.user && data.session) {
      const profile = await resolveProfileFromSupabase(data.user);
      return {
        ok: true,
        data: profile,
        message: 'Operative profile provisioned and authenticated.',
      };
    }

    return {
      ok: false,
      error: 'Registration finished without returning a user record.',
    };
  }

  async resendConfirmation(email: string): Promise<AuthActionResult<{ email: string }>> {
    if (!supabase) return { ok: false, error: 'Supabase client is not configured.' };
    const cleanEmail = email.trim();
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      return { ok: false, error: 'Enter a valid email address to resend confirmation.' };
    }

    const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: { emailRedirectTo: redirectTo },
    });

    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error.message) };
    }

    return {
      ok: true,
      data: { email: cleanEmail },
      message: `Confirmation email re-sent to ${cleanEmail}. Check your inbox and spam folder.`,
    };
  }

  async requestMagicLink(
    payload: ResetPasswordPayload
  ): Promise<AuthActionResult<{ email: string }>> {
    if (!supabase) return { ok: false, error: 'Supabase client is not configured.' };

    const email = payload.email.trim();
    const fieldErrors: Record<string, string> = {};

    if (!email) {
      fieldErrors.email = 'Enter an email address to receive a magic link.';
    } else if (!isValidEmail(email)) {
      fieldErrors.email = 'Enter a valid email format (e.g. name@domain.com).';
    }

    if (Object.keys(fieldErrors).length > 0) {
      return {
        ok: false,
        fieldErrors,
        error: 'Provide a valid email address for Magic Link access.',
      };
    }

    const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: redirectTo,
        shouldCreateUser: true,
      },
    });

    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error.message) };
    }

    return {
      ok: true,
      data: { email },
      message: `Encrypted sign-in link sent to ${email}. Open the link in your email to authenticate.`,
    };
  }

  async requestPasswordReset(
    payload: ResetPasswordPayload
  ): Promise<AuthActionResult<{ email: string }>> {
    if (!supabase) return { ok: false, error: 'Supabase client is not configured.' };

    const email = payload.email.trim();
    const fieldErrors: Record<string, string> = {};

    if (!email) {
      fieldErrors.email = 'Enter the account email to send a recovery link.';
    } else if (!isValidEmail(email)) {
      fieldErrors.email = 'Enter a valid email format (e.g. name@domain.com).';
    }

    if (Object.keys(fieldErrors).length > 0) {
      return {
        ok: false,
        fieldErrors,
        error: 'Provide a valid email address for password recovery.',
      };
    }

    const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error.message) };
    }

    return {
      ok: true,
      data: { email },
      message: `If an account exists for ${email}, a password recovery link has been dispatched.`,
    };
  }

  async updatePassword(
    newPassword: string,
    confirmPassword: string
  ): Promise<AuthActionResult<UserProfile>> {
    if (!supabase) return { ok: false, error: 'Supabase client is not configured.' };

    const fieldErrors: Record<string, string> = {};
    if (!newPassword || newPassword.length < 6) {
      fieldErrors.password = 'New password must be at least 6 characters.';
    }
    if (newPassword !== confirmPassword) {
      fieldErrors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(fieldErrors).length > 0) {
      return {
        ok: false,
        fieldErrors,
        error: 'Resolve the highlighted password fields before saving.',
      };
    }

    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      return { ok: false, error: mapSupabaseAuthError(error.message) };
    }

    if (!data.user) {
      return { ok: false, error: 'Password updated, please sign in again.' };
    }

    if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    const profile = await resolveProfileFromSupabase(data.user);
    return {
      ok: true,
      data: profile,
      message: 'Access password updated and session secured.',
    };
  }

  async updateProfile(
    userId: string,
    username: string
  ): Promise<AuthActionResult<UserProfile>> {
    if (!supabase) return { ok: false, error: 'Supabase client is not configured.' };
    const clean = username.trim();
    if (!clean) {
      return {
        ok: false,
        fieldErrors: { username: 'Callsign is required.' },
        error: 'Enter a callsign before saving.',
      };
    }
    if (!USERNAME_PATTERN.test(clean)) {
      return {
        ok: false,
        fieldErrors: { username: 'Use 3–20 characters: letters, numbers, _ or -.' },
        error: 'Callsign must be 3–20 alphanumeric, underscore, or hyphen characters.',
      };
    }

    const cleanUpper = clean.toUpperCase();
    const { error: dbErr } = await supabase
      .from('profiles')
      .update({ username: cleanUpper, display_name: clean })
      .eq('id', userId);

    if (dbErr) {
      return {
        ok: false,
        error:
          dbErr.code === '23505'
            ? 'That callsign is already claimed by another operative.'
            : dbErr.message,
      };
    }

    const { data: userData } = await supabase.auth.updateUser({
      data: { username: cleanUpper, display_name: clean },
    });

    if (userData.user) {
      const profile = await resolveProfileFromSupabase(userData.user);
      return {
        ok: true,
        data: profile,
        message: `Operative callsign updated to ${profile.username}.`,
      };
    }

    return { ok: false, error: 'Profile updated, but active session could not be refreshed.' };
  }

  async signInWithPasskey(): Promise<AuthActionResult<{ method: string }>> {
    return {
      ok: false,
      error:
        'Passkeys require WebAuthn enrollment on your account. Use Email + Password or Magic Link to sign in.',
    };
  }

  async signInWithOAuth(
    provider: OAuthProviderId
  ): Promise<AuthActionResult<{ provider: OAuthProviderId }>> {
    if (!supabase) return { ok: false, error: 'Supabase client is not configured.' };

    const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
      },
    });

    if (error) {
      return {
        ok: false,
        error: mapSupabaseAuthError(error.message),
      };
    }

    const label = provider.charAt(0).toUpperCase() + provider.slice(1);
    return {
      ok: true,
      data: { provider },
      message: `Redirecting to ${label} authentication...`,
    };
  }

  async signOut(): Promise<UserProfile> {
    if (supabase) {
      await supabase.auth.signOut();
    }
    return buildGuestProfile();
  }

  continueAsGuest(): UserProfile {
    return buildGuestProfile();
  }
}

/**
 * Fallback Preview Adapter used ONLY when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are unset.
 */
class UnconfiguredFallbackAuthAdapter implements AuthAdapter {
  readonly isBackendConnected = false;

  async restoreSession() {
    return { profile: null, isRecovery: false };
  }

  subscribeAuthState() {
    return () => {};
  }

  async signIn(): Promise<AuthActionResult<UserProfile>> {
    return {
      ok: false,
      error:
        'Supabase environment variables (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) are not configured in .env.local.',
    };
  }

  async signUp(): Promise<AuthActionResult<UserProfile>> {
    return this.signIn();
  }

  async resendConfirmation(): Promise<AuthActionResult<{ email: string }>> {
    return {
      ok: false,
      error: 'Supabase is not configured in .env.local.',
    };
  }

  async requestMagicLink(): Promise<AuthActionResult<{ email: string }>> {
    return {
      ok: false,
      error: 'Supabase is not configured in .env.local.',
    };
  }

  async requestPasswordReset(): Promise<AuthActionResult<{ email: string }>> {
    return {
      ok: false,
      error: 'Supabase is not configured in .env.local.',
    };
  }

  async updatePassword(): Promise<AuthActionResult<UserProfile>> {
    return {
      ok: false,
      error: 'Supabase is not configured in .env.local.',
    };
  }

  async updateProfile(): Promise<AuthActionResult<UserProfile>> {
    return {
      ok: false,
      error: 'Supabase is not configured in .env.local.',
    };
  }

  async signInWithPasskey(): Promise<AuthActionResult<{ method: string }>> {
    return {
      ok: false,
      error: 'Supabase is not configured in .env.local.',
    };
  }

  async signInWithOAuth(): Promise<AuthActionResult<{ provider: OAuthProviderId }>> {
    return {
      ok: false,
      error: 'Supabase is not configured in .env.local.',
    };
  }

  async signOut(): Promise<UserProfile> {
    return buildGuestProfile();
  }

  continueAsGuest(): UserProfile {
    return buildGuestProfile();
  }
}

export const authService: AuthAdapter = isSupabaseConfigured
  ? new SupabaseAuthAdapter()
  : new UnconfiguredFallbackAuthAdapter();
