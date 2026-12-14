import { UserProfile } from '../types';

export type AuthViewMode = 'login' | 'signup' | 'magic_link' | 'forgot_password';

export type OAuthProviderId = 'google' | 'discord' | 'github';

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
  signIn(payload: SignInPayload): Promise<AuthActionResult<UserProfile>>;
  signUp(payload: SignUpPayload): Promise<AuthActionResult<UserProfile>>;
  requestMagicLink(
    payload: ResetPasswordPayload
  ): Promise<AuthActionResult<{ email: string }>>;
  requestPasswordReset(
    payload: ResetPasswordPayload
  ): Promise<AuthActionResult<{ email: string }>>;
  signInWithPasskey(): Promise<AuthActionResult<{ method: string }>>;
  signInWithOAuth(
    provider: OAuthProviderId
  ): Promise<AuthActionResult<{ provider: OAuthProviderId }>>;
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

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Frontend Preview Auth Adapter (Stage 1).
 * Validates inputs strictly on the client and creates clearly labeled local preview sessions
 * without hardcoded credentials or fake backend claims. Swap with SupabaseAuthAdapter in Stage 2.
 */
class FrontendPreviewAuthAdapter implements AuthAdapter {
  readonly isBackendConnected = false;

  async signIn(payload: SignInPayload): Promise<AuthActionResult<UserProfile>> {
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

    await wait(650);

    // Optional explicit preview error check: allow testing rejected auth cleanly via "+error" tag
    if (email.toLowerCase().includes('+error@')) {
      return {
        ok: false,
        error: 'Authentication rejected in preview test (+error@ address). Verify credentials and retry.',
      };
    }

    const derivedCallsign = email
      .split('@')[0]
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 18)
      .toUpperCase() || 'OPERATIVE';

    return {
      ok: true,
      isDemoSession: true,
      message: 'Frontend preview terminal unlocked. Connect Supabase Auth in Stage 2 for cloud sync.',
      data: {
        id: 'demo_' + Math.random().toString(36).slice(2, 8),
        email,
        username: derivedCallsign,
        isLoggedIn: true,
        authMode: 'demo',
      },
    };
  }

  async signUp(payload: SignUpPayload): Promise<AuthActionResult<UserProfile>> {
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

    await wait(750);

    return {
      ok: true,
      isDemoSession: true,
      message: 'Local preview operative profile created. Cloud persistence activates when Supabase connects.',
      data: {
        id: 'demo_' + Math.random().toString(36).slice(2, 8),
        email,
        username: username.toUpperCase(),
        isLoggedIn: true,
        authMode: 'demo',
      },
    };
  }

  async requestMagicLink(
    payload: ResetPasswordPayload
  ): Promise<AuthActionResult<{ email: string }>> {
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

    await wait(600);

    return {
      ok: true,
      isDemoSession: true,
      data: { email },
      message: `Frontend preview: encrypted magic link prepared for ${email}. Live email dispatch activates with Supabase Auth in Stage 2.`,
    };
  }

  async requestPasswordReset(
    payload: ResetPasswordPayload
  ): Promise<AuthActionResult<{ email: string }>> {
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

    await wait(600);

    return {
      ok: true,
      isDemoSession: true,
      data: { email },
      message:
        'Frontend preview confirmation: once Supabase Auth is connected, a password recovery link will be dispatched to this inbox.',
    };
  }

  async signInWithPasskey(): Promise<AuthActionResult<{ method: string }>> {
    await wait(450);
    return {
      ok: true,
      isDemoSession: true,
      data: { method: 'WebAuthn FIDO2' },
      message:
        'Passkey prompt staged (Frontend Preview). WebAuthn biometric verification connects when Supabase Auth is enabled in Stage 2.',
    };
  }

  async signInWithOAuth(
    provider: OAuthProviderId
  ): Promise<AuthActionResult<{ provider: OAuthProviderId }>> {
    await wait(450);
    const label = provider.charAt(0).toUpperCase() + provider.slice(1);
    return {
      ok: true,
      isDemoSession: true,
      data: { provider },
      message: `${label} OAuth 2.0 handshake staged (Frontend Preview). Provider redirect activates when Supabase Auth connects.`,
    };
  }

  continueAsGuest(): UserProfile {
    return {
      id: 'guest_local',
      email: '',
      username: 'GUEST_OPERATIVE',
      isLoggedIn: false,
      authMode: 'guest',
    };
  }
}

export const authService: AuthAdapter = new FrontendPreviewAuthAdapter();
