import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import {
  Screen,
  SessionConfig,
  SessionResult,
  ShootingMode,
  TrainingCategory,
  ArenaTheme,
  UserProfile,
  TrainingSummary,
  CUSTOM_SIZE_DEFAULT_MM,
  DEFAULT_ARENA_THEME,
  DEFAULT_AUDIO_THEME_ID,
  DEFAULT_CROSSHAIR,
  DEFAULT_CROSSHAIR_COLOR,
  DEFAULT_CROSSHAIR_SIZE,
  DEFAULT_CROSSHAIR_SIZE_PX,
  DEFAULT_FPS_SENSITIVITY,
  DEFAULT_TARGET_COLOR,
  clampFpsSensitivity,
  RANKED_STANDARD_DURATION,
  CrosshairSize,
} from './types';
import {
  audioEngine,
  loadSavedAudioTheme,
  loadSavedAudioVolumeSettings,
  saveAudioTheme,
} from './audio/audioEngine';
import type { AudioVolumeSettings } from './audio/types';
import { Navbar, NavbarPlayerSummary } from './components/layout/Navbar';
import { Shell } from './components/layout/Shell';
import { IntroOverlay } from './components/intro/IntroOverlay';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { DashboardScreen } from './features/dashboard/DashboardScreen';
import { ArenaReadyScreen } from './features/arena/ArenaReadyScreen';
import { ArenaScreen } from './features/arena/ArenaScreen';
import { ResultsScreen } from './features/results/ResultsScreen';
import { HistoryScreen } from './features/history/HistoryScreen';
import { LeaderboardScreen } from './features/leaderboard/LeaderboardScreen';
import { AuthPlaceholderScreen } from './features/auth/AuthPlaceholderScreen';
import { DEFAULT_WEAPON_ID } from './engine/weapons';
import { getModeDefinition } from './engine/modes';
import { clampCrosshairSizePx } from './utils/crosshair';
import type { PlaylistStep, TrainingPlaylist } from './engine/playlists';
import { authService, AuthViewMode, hasAuthCallbackInUrl } from './services/authService';
import {
  createSubmissionUuid,
  deleteTrainingSession,
  fetchTrainingHistoryPage,
  fetchTrainingSummary,
  fetchUserSettings,
  saveUserSettings,
  submitTrainingSession,
} from './services/trainingRepository';

const ArenaPreviewStage = lazy(() => import('./features/arena/ArenaPreviewStage'));

const GUEST_STORAGE_KEY = 'aimgod_trainer_guest_sessions_v2';
const INTRO_SEEN_SESSION_KEY = 'aimgod_intro_seen_v1';
const GUEST_ENTERED_SESSION_KEY = 'aimgod_guest_entered_v1';
const CROSSHAIR_SIZE_STORAGE_KEY = 'aimgod_crosshair_size_v1';
const VISUAL_COLORS_STORAGE_KEY = 'aimgod_visual_colors_v1';
const ARENA_THEME_STORAGE_KEY = 'aimgod_arena_theme_v1';
const FPS_SENS_STORAGE_KEY = 'aimgod_fps_sens_v1';
const HISTORY_PAGE_SIZE = 15;

function loadSavedArenaTheme(): ArenaTheme {
  try {
    const raw = localStorage.getItem(ARENA_THEME_STORAGE_KEY);
    if (raw && raw.trim().length > 0) {
      return raw.trim() as ArenaTheme;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_ARENA_THEME;
}

function loadSavedFpsSensitivity(userId?: string): number {
  try {
    const perUserRaw = userId
      ? localStorage.getItem(`${FPS_SENS_STORAGE_KEY}_${userId}`)
      : null;
    const raw = perUserRaw ?? localStorage.getItem(FPS_SENS_STORAGE_KEY);
    if (raw !== null) {
      const val = Number(raw);
      if (Number.isFinite(val)) {
        return clampFpsSensitivity(val);
      }
    }
  } catch {
    // ignore parse errors
  }
  return DEFAULT_FPS_SENSITIVITY;
}

function saveLocalFpsSensitivity(value: number, userId?: string): void {
  const clamped = clampFpsSensitivity(value);
  try {
    localStorage.setItem(FPS_SENS_STORAGE_KEY, String(clamped));
    if (userId) {
      localStorage.setItem(`${FPS_SENS_STORAGE_KEY}_${userId}`, String(clamped));
    }
  } catch {
    // ignore storage errors
  }
}

function loadSavedVisualColors(): { targetColor: string; crosshairColor: string } {
  try {
    const raw = localStorage.getItem(VISUAL_COLORS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { targetColor?: string; crosshairColor?: string };
      return {
        targetColor: parsed.targetColor || DEFAULT_TARGET_COLOR,
        crosshairColor: parsed.crosshairColor || DEFAULT_CROSSHAIR_COLOR,
      };
    }
  } catch {
    // ignore parse errors
  }
  return {
    targetColor: DEFAULT_TARGET_COLOR,
    crosshairColor: DEFAULT_CROSSHAIR_COLOR,
  };
}

function loadSavedCrosshairSize(): { crosshairSize: CrosshairSize; crosshairSizePx: number } {
  try {
    const raw = localStorage.getItem(CROSSHAIR_SIZE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { crosshairSize?: CrosshairSize; crosshairSizePx?: number };
      return {
        crosshairSize: parsed.crosshairSize ?? DEFAULT_CROSSHAIR_SIZE,
        crosshairSizePx: clampCrosshairSizePx(parsed.crosshairSizePx ?? DEFAULT_CROSSHAIR_SIZE_PX),
      };
    }
  } catch {
    // ignore parse errors
  }
  return { crosshairSize: DEFAULT_CROSSHAIR_SIZE, crosshairSizePx: DEFAULT_CROSSHAIR_SIZE_PX };
}

function loadGuestHistory(): SessionResult[] {
  try {
    const saved = localStorage.getItem(GUEST_STORAGE_KEY);
    if (saved) return JSON.parse(saved) as SessionResult[];
  } catch {
    // ignore parse errors
  }
  return [];
}

function saveGuestHistory(items: SessionResult[]): void {
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore write errors
  }
}

export const App: React.FC = () => {
  const envPreviewParam = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('envPreview');
    return (raw as ArenaTheme | null) || null;
  }, []);

  if (envPreviewParam) {
    return (
      <Suspense fallback={<div className="w-screen h-screen bg-[#030406]" />}>
        <ArenaPreviewStage theme={envPreviewParam} />
      </Suspense>
    );
  }

  const [introActive, setIntroActive] = useState<boolean>(() => {
    try {
      if (hasAuthCallbackInUrl()) return false;
      return sessionStorage.getItem(INTRO_SEEN_SESSION_KEY) !== 'true';
    } catch {
      return true;
    }
  });
  const [dashboardRevealed, setDashboardRevealed] = useState<boolean>(() => {
    try {
      if (hasAuthCallbackInUrl()) return true;
      return sessionStorage.getItem(INTRO_SEEN_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const handleRevealDashboard = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SEEN_SESSION_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    setDashboardRevealed(true);
  }, []);

  const handleIntroComplete = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SEEN_SESSION_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    setDashboardRevealed(true);
    setIntroActive(false);
  }, []);

  const [guestEntered, setGuestEntered] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(GUEST_ENTERED_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [currentScreen, setCurrentScreen] = useState<Screen>(() => {
    try {
      return sessionStorage.getItem(GUEST_ENTERED_SESSION_KEY) === 'true'
        ? 'dashboard'
        : 'auth';
    } catch {
      return 'auth';
    }
  });
  // Increment key to fully remount ArenaScreen (reset all state) on each new session
  const [arenaSessionKey, setArenaSessionKey] = useState<number>(1);

  // Default Session Configuration — 60s Ranked Standard duration + visual color customization
  const [sessionConfig, setSessionConfig] = useState<SessionConfig>(() => {
    const savedCrosshairSize = loadSavedCrosshairSize();
    const savedColors = loadSavedVisualColors();
    return {
      mode: 'gridshot',
      duration: RANKED_STANDARD_DURATION,
      targetShape: 'sphere',
      targetColor: savedColors.targetColor,
      targetSize: 'medium',
      customSizeMm: CUSTOM_SIZE_DEFAULT_MM,
      arenaTheme: loadSavedArenaTheme(),
      crosshair: DEFAULT_CROSSHAIR,
      crosshairSize: savedCrosshairSize.crosshairSize,
      crosshairSizePx: savedCrosshairSize.crosshairSizePx,
      crosshairColor: savedColors.crosshairColor,
      fpsSensitivity: loadSavedFpsSensitivity(),
      audioTheme: loadSavedAudioTheme(),
      weapon: DEFAULT_WEAPON_ID,
      difficulty: 'standard',
    };
  });

  const [audioVolumeSettings, setAudioVolumeSettings] = useState<AudioVolumeSettings>(() =>
    loadSavedAudioVolumeSettings()
  );

  const handleUpdateAudioVolume = useCallback((partial: Partial<AudioVolumeSettings>) => {
    setAudioVolumeSettings(audioEngine.updateVolumeSettings(partial));
  }, []);

  const [activePlaylist, setActivePlaylist] = useState<{
    playlist: TrainingPlaylist;
    queue: PlaylistStep[];
    stepIndex: number;
  } | null>(null);

  const [lastResult, setLastResult] = useState<SessionResult | null>(null);
  const [authInitialView, setAuthInitialView] = useState<AuthViewMode>('login');
  const [authOAuthError, setAuthOAuthError] = useState<string | null>(null);
  const [isAuthInitializing, setIsAuthInitializing] = useState<boolean>(true);

  // Separate Guest local history from authenticated Supabase cloud history
  const [guestHistory, setGuestHistory] = useState<SessionResult[]>(() => loadGuestHistory());
  const [cloudHistory, setCloudHistory] = useState<SessionResult[]>([]);
  const [cloudTotalCount, setCloudTotalCount] = useState<number>(0);
  const [cloudHasMore, setCloudHasMore] = useState<boolean>(false);
  const [cloudPage, setCloudPage] = useState<number>(0);
  const [isLoadingCloudHistory, setIsLoadingCloudHistory] = useState<boolean>(false);
  const [isLoadingMoreHistory, setIsLoadingMoreHistory] = useState<boolean>(false);
  const [trainingSummary, setTrainingSummary] = useState<TrainingSummary | null>(null);
  const [historyCategoryFilter, setHistoryCategoryFilter] = useState<TrainingCategory | 'all'>('all');
  const [historyModeFilter, setHistoryModeFilter] = useState<ShootingMode | 'all'>('all');

  const [isSyncingResult, setIsSyncingResult] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // User Profile — restored from Supabase session if active, otherwise Guest Operative
  const [user, setUser] = useState<UserProfile>(() => authService.continueAsGuest());
  const isCloudAuthenticated = user.isLoggedIn && user.authMode === 'supabase';
  const activeHistory = isCloudAuthenticated ? cloudHistory : guestHistory;

  const settingsSaveTimerRef = useRef<number | null>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const wasCloudLoggedInRef = useRef<boolean>(false);

  useEffect(() => {
    saveGuestHistory(guestHistory);
  }, [guestHistory]);

  const loadAuthenticatedAccountData = useCallback(async (profile: UserProfile) => {
    activeUserIdRef.current = profile.id;
    setIsLoadingCloudHistory(true);
    try {
      const [settingsRes, historyRes, summaryRes] = await Promise.all([
        fetchUserSettings(profile.id),
        fetchTrainingHistoryPage({ page: 0, pageSize: HISTORY_PAGE_SIZE }),
        fetchTrainingSummary(365),
      ]);

      // Abort state update if user signed out/switched while request was in flight
      if (activeUserIdRef.current !== profile.id) return;

      if (settingsRes.ok && settingsRes.data) {
        const mergedSettings = { ...settingsRes.data };
        if (mergedSettings.fpsSensitivity !== undefined) {
          saveLocalFpsSensitivity(mergedSettings.fpsSensitivity, profile.id);
        } else {
          mergedSettings.fpsSensitivity = loadSavedFpsSensitivity(profile.id);
        }
        setSessionConfig((prev) => ({ ...prev, ...mergedSettings }));
      } else {
        setSessionConfig((prev) => ({
          ...prev,
          fpsSensitivity: loadSavedFpsSensitivity(profile.id),
        }));
      }
      if (historyRes.ok && historyRes.data) {
        setCloudHistory(historyRes.data.items);
        setCloudTotalCount(historyRes.data.totalCount);
        setCloudHasMore(historyRes.data.hasMore);
        setCloudPage(0);
      }
      if (summaryRes.ok && summaryRes.data) {
        setTrainingSummary(summaryRes.data);
      }
    } finally {
      if (activeUserIdRef.current === profile.id) {
        setIsLoadingCloudHistory(false);
      }
    }
  }, []);

  const loadHistoryWithFilters = useCallback(
    async (
      catFilter: TrainingCategory | 'all',
      mFilter: ShootingMode | 'all',
      targetUserId: string
    ) => {
      setIsLoadingCloudHistory(true);
      const historyRes = await fetchTrainingHistoryPage({
        page: 0,
        pageSize: HISTORY_PAGE_SIZE,
        categoryFilter: catFilter,
        modeFilter: mFilter,
      });
      if (activeUserIdRef.current !== targetUserId) return;
      setIsLoadingCloudHistory(false);
      if (historyRes.ok && historyRes.data) {
        setCloudHistory(historyRes.data.items);
        setCloudTotalCount(historyRes.data.totalCount);
        setCloudHasMore(historyRes.data.hasMore);
        setCloudPage(0);
      }
    },
    []
  );

  const clearAuthenticatedAccountData = useCallback(() => {
    activeUserIdRef.current = null;
    setCloudHistory([]);
    setCloudTotalCount(0);
    setCloudHasMore(false);
    setCloudPage(0);
    setTrainingSummary(null);
    setHistoryCategoryFilter('all');
    setHistoryModeFilter('all');
    setSyncError(null);
    setIsSyncingResult(false);
  }, []);

  // Restore Supabase session on initial mount & subscribe to auth state events
  useEffect(() => {
    let mounted = true;

    void authService.restoreSession().then(({ profile, isRecovery, oauthError }) => {
      if (!mounted) return;
      if (oauthError) {
        wasCloudLoggedInRef.current = false;
        handleIntroComplete();
        setAuthOAuthError(oauthError);
        setAuthInitialView('login');
        setCurrentScreen('auth');
      } else if (isRecovery) {
        handleIntroComplete();
        setAuthInitialView('update_password');
        setCurrentScreen('auth');
      } else if (profile) {
        wasCloudLoggedInRef.current = true;
        handleIntroComplete();
        setAuthOAuthError(null);
        setUser(profile);
        setCurrentScreen('dashboard');
        void loadAuthenticatedAccountData(profile);
      } else {
        setCurrentScreen((prev) => {
          try {
            return sessionStorage.getItem(GUEST_ENTERED_SESSION_KEY) === 'true'
              ? prev === 'auth'
                ? 'dashboard'
                : prev
              : 'auth';
          } catch {
            return 'auth';
          }
        });
      }
      setIsAuthInitializing(false);
    });

    const unsubscribe = authService.subscribeAuthState((event, profile) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        handleIntroComplete();
        if (profile) {
          wasCloudLoggedInRef.current = true;
          setUser(profile);
        }
        setAuthInitialView('update_password');
        setCurrentScreen('auth');
        return;
      }
      if (event === 'SIGNED_OUT') {
        wasCloudLoggedInRef.current = false;
        setUser(authService.continueAsGuest());
        clearAuthenticatedAccountData();
        setSessionConfig((prev) => ({
          ...prev,
          fpsSensitivity: loadSavedFpsSensitivity(),
        }));
        return;
      }
      if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && profile) {
        const wasAlreadyLoggedIn = wasCloudLoggedInRef.current;
        wasCloudLoggedInRef.current = true;
        setAuthOAuthError(null);
        handleIntroComplete();
        setUser(profile);
        void loadAuthenticatedAccountData(profile);
        if (!wasAlreadyLoggedIn) {
          setCurrentScreen('dashboard');
        }
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [loadAuthenticatedAccountData, clearAuthenticatedAccountData, handleIntroComplete]);

  const handleUpdateConfig = (partial: Partial<SessionConfig>) => {
    setSessionConfig((prev) => {
      const next = { ...prev, ...partial };
      const shouldPlaySelectionSound =
        (partial.mode !== undefined && partial.mode !== prev.mode) ||
        (partial.weapon !== undefined && partial.weapon !== prev.weapon) ||
        (partial.targetColor !== undefined && partial.targetColor !== prev.targetColor) ||
        (partial.crosshairColor !== undefined && partial.crosshairColor !== prev.crosshairColor) ||
        (partial.arenaTheme !== undefined && partial.arenaTheme !== prev.arenaTheme);
      if (shouldPlaySelectionSound) {
        audioEngine.playUiSelect();
      }
      if (partial.audioTheme !== undefined) {
        saveAudioTheme(partial.audioTheme ?? DEFAULT_AUDIO_THEME_ID);
      }
      if (partial.arenaTheme !== undefined) {
        try {
          localStorage.setItem(ARENA_THEME_STORAGE_KEY, next.arenaTheme);
        } catch {
          // ignore storage errors
        }
      }
      if (partial.crosshairSize !== undefined || partial.crosshairSizePx !== undefined) {
        try {
          localStorage.setItem(
            CROSSHAIR_SIZE_STORAGE_KEY,
            JSON.stringify({
              crosshairSize: next.crosshairSize ?? DEFAULT_CROSSHAIR_SIZE,
              crosshairSizePx: next.crosshairSizePx ?? DEFAULT_CROSSHAIR_SIZE_PX,
            })
          );
        } catch {
          // ignore storage errors
        }
      }
      if (partial.targetColor !== undefined || partial.crosshairColor !== undefined) {
        try {
          localStorage.setItem(
            VISUAL_COLORS_STORAGE_KEY,
            JSON.stringify({
              targetColor: next.targetColor ?? DEFAULT_TARGET_COLOR,
              crosshairColor: next.crosshairColor ?? DEFAULT_CROSSHAIR_COLOR,
            })
          );
        } catch {
          // ignore storage errors
        }
      }
      if (partial.fpsSensitivity !== undefined) {
        const normalizedSens = clampFpsSensitivity(partial.fpsSensitivity);
        next.fpsSensitivity = normalizedSens;
        saveLocalFpsSensitivity(
          normalizedSens,
          user.isLoggedIn && user.authMode === 'supabase' ? user.id : undefined
        );
      }
      if (user.isLoggedIn && user.authMode === 'supabase') {
        if (settingsSaveTimerRef.current !== null) {
          window.clearTimeout(settingsSaveTimerRef.current);
        }
        const targetUserId = user.id;
        settingsSaveTimerRef.current = window.setTimeout(() => {
          void saveUserSettings(targetUserId, next);
        }, 600);
      }
      return next;
    });
  };

  /** Dashboard "Enter Arena" → go to the ready screen */
  const handleEnterArena = () => {
    setActivePlaylist(null);
    setCurrentScreen('arena_ready');
  };

  const handleStartBenchmark = (mode: ShootingMode) => {
    setActivePlaylist(null);
    handleUpdateConfig({
      mode,
      duration: 60,
      difficulty: 'standard',
      isBenchmark: true,
      playlistId: undefined,
      seed: undefined,
    });
    setCurrentScreen('arena_ready');
  };

  const handleStartPlaylist = (playlist: TrainingPlaylist, queue: PlaylistStep[]) => {
    if (queue.length === 0) return;
    const first = queue[0];
    setActivePlaylist({ playlist, queue, stepIndex: 0 });
    handleUpdateConfig({
      mode: first.mode,
      duration: first.duration,
      difficulty: first.difficulty,
      isBenchmark: false,
      playlistId: playlist.id,
      seed: undefined,
    });
    setCurrentScreen('arena_ready');
  };

  const handleNextPlaylistStep = () => {
    if (!activePlaylist) return;
    const nextIdx = activePlaylist.stepIndex + 1;
    if (nextIdx >= activePlaylist.queue.length) {
      setActivePlaylist(null);
      setCurrentScreen('dashboard');
      return;
    }
    const nextStep = activePlaylist.queue[nextIdx];
    setActivePlaylist({ ...activePlaylist, stepIndex: nextIdx });
    handleUpdateConfig({
      mode: nextStep.mode,
      duration: nextStep.duration,
      difficulty: nextStep.difficulty,
      isBenchmark: false,
      playlistId: activePlaylist.playlist.id,
    });
    setArenaSessionKey((k) => k + 1);
    setCurrentScreen('arena_ready');
  };

  /** Ready screen "Start Session" → remount arena with countdown */
  const handleStartSession = () => {
    setArenaSessionKey((k) => k + 1);
    setCurrentScreen('arena');
  };

  const syncSessionToCloud = useCallback(
    async (targetUser: UserProfile, sessionRecord: SessionResult) => {
      setIsSyncingResult(true);
      setSyncError(null);
      const res = await submitTrainingSession(targetUser, sessionRecord);
      setIsSyncingResult(false);

      if (res.ok && res.data) {
        const syncedRecord: SessionResult = {
          ...sessionRecord,
          id: res.data.sessionId,
          syncStatus: 'synced',
        };
        setLastResult((curr) =>
          curr && curr.clientSubmissionId === sessionRecord.clientSubmissionId ? syncedRecord : curr
        );
        setCloudHistory((prev) => {
          const exists = prev.some(
            (r) =>
              r.id === syncedRecord.id ||
              (syncedRecord.clientSubmissionId &&
                r.clientSubmissionId === syncedRecord.clientSubmissionId)
          );
          if (exists) {
            return prev.map((r) =>
              r.clientSubmissionId === syncedRecord.clientSubmissionId ? syncedRecord : r
            );
          }
          setCloudTotalCount((c) => c + 1);
          return [syncedRecord, ...prev];
        });
        void fetchTrainingSummary(365).then((summaryRes) => {
          if (summaryRes.ok && summaryRes.data) {
            setTrainingSummary(summaryRes.data);
          }
        });
      } else {
        setSyncError(res.error ?? 'Failed to save session to cloud.');
        setLastResult((curr) =>
          curr && curr.clientSubmissionId === sessionRecord.clientSubmissionId
            ? { ...curr, syncStatus: 'pending_retry' }
            : curr
        );
      }
    },
    []
  );

  const handleFinishSession = (result: SessionResult) => {
    const clientSubmissionId = result.clientSubmissionId ?? createSubmissionUuid();
    if (user.isLoggedIn && user.authMode === 'supabase') {
      const pendingRecord: SessionResult = {
        ...result,
        clientSubmissionId,
        syncStatus: 'synced',
      };
      setLastResult(pendingRecord);
      setCurrentScreen('results');
      void syncSessionToCloud(user, pendingRecord);
    } else {
      const guestRecord: SessionResult = {
        ...result,
        clientSubmissionId,
        syncStatus: 'guest_local',
      };
      setLastResult(guestRecord);
      setGuestHistory((prev) => [guestRecord, ...prev]);
      setCurrentScreen('results');
    }
  };

  /** Results "Retry" → remount arena fresh */
  const handleRetrySession = () => {
    setArenaSessionKey((k) => k + 1);
    setCurrentScreen('arena');
  };

  const handleReturnDashboard = () => {
    setActivePlaylist(null);
    setCurrentScreen('dashboard');
  };

  const handleToggleAuth = async () => {
    if (user.isLoggedIn) {
      const guest = await authService.signOut();
      try {
        sessionStorage.removeItem(GUEST_ENTERED_SESSION_KEY);
      } catch {
        // ignore storage errors
      }
      setGuestEntered(false);
      setUser(guest);
      clearAuthenticatedAccountData();
      setLastResult(null);
      setAuthInitialView('login');
      setCurrentScreen('auth');
    } else {
      setAuthInitialView('login');
      setCurrentScreen('auth');
    }
  };

  const handleLoginSuccess = (u: UserProfile) => {
    setUser(u);
    setAuthInitialView('login');
    setCurrentScreen('dashboard');
    if (u.authMode === 'supabase') {
      void loadAuthenticatedAccountData(u);
    } else {
      try {
        sessionStorage.setItem(GUEST_ENTERED_SESSION_KEY, 'true');
      } catch {
        // ignore storage errors
      }
      setGuestEntered(true);
    }
  };

  const handleContinueAsGuest = () => {
    try {
      sessionStorage.setItem(GUEST_ENTERED_SESSION_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    setGuestEntered(true);
    setActivePlaylist(null);
    setCurrentScreen('dashboard');
  };

  const handleChangeHistoryCategoryFilter = (nextCat: TrainingCategory | 'all') => {
    setHistoryCategoryFilter(nextCat);
    setHistoryModeFilter('all');
    if (isCloudAuthenticated) {
      void loadHistoryWithFilters(nextCat, 'all', user.id);
    }
  };

  const handleChangeHistoryModeFilter = (nextMode: ShootingMode | 'all') => {
    setHistoryModeFilter(nextMode);
    if (isCloudAuthenticated) {
      void loadHistoryWithFilters(historyCategoryFilter, nextMode, user.id);
    }
  };

  const handleLoadMoreHistory = async () => {
    if (!isCloudAuthenticated || isLoadingMoreHistory || !cloudHasMore) return;
    setIsLoadingMoreHistory(true);
    const nextPage = cloudPage + 1;
    const res = await fetchTrainingHistoryPage({
      page: nextPage,
      pageSize: HISTORY_PAGE_SIZE,
      categoryFilter: historyCategoryFilter,
      modeFilter: historyModeFilter,
    });
    setIsLoadingMoreHistory(false);
    if (res.ok && res.data) {
      setCloudHistory((prev) => [...prev, ...res.data!.items]);
      setCloudTotalCount(res.data.totalCount);
      setCloudHasMore(res.data.hasMore);
      setCloudPage(nextPage);
    }
  };

  const handleDeleteCloudSession = async (sessionId: string) => {
    if (!isCloudAuthenticated) return;
    const res = await deleteTrainingSession(sessionId);
    if (res.ok) {
      setCloudHistory((prev) => prev.filter((item) => item.id !== sessionId));
      setCloudTotalCount((c) => Math.max(0, c - 1));
      void fetchTrainingSummary(365).then((summaryRes) => {
        if (summaryRes.ok && summaryRes.data) {
          setTrainingSummary(summaryRes.data);
        }
      });
    }
  };

  /**
   * Nav-bar "Arena" click:
   * - If currently playing → go to ready screen (don't reset the arena key)
   * - Otherwise → go to ready screen
   * In either case, gameplay only begins when "Start Session" is pressed.
   */
  const handleNavigate = (screen: Screen) => {
    if (!isCloudAuthenticated && !guestEntered && screen !== 'auth') {
      setAuthInitialView('login');
      setCurrentScreen('auth');
      return;
    }
    if (screen === 'arena') {
      setCurrentScreen('arena_ready');
    } else {
      setCurrentScreen(screen);
    }
  };

  const navbarPlayerSummary = useMemo<NavbarPlayerSummary>(() => {
    const validRuns = activeHistory.filter((s) => !s.interrupted);
    const totalCount = isCloudAuthenticated
      ? Math.max(cloudTotalCount, validRuns.length)
      : validRuns.length;

    return {
      sessionCount: totalCount,
    };
  }, [activeHistory, cloudTotalCount, isCloudAuthenticated]);

  const bestScoresByMode = useMemo(() => {
    const map: Partial<Record<ShootingMode, number>> = {};
    if (isCloudAuthenticated && trainingSummary?.modes) {
      for (const m of trainingSummary.modes) {
        map[m.training_mode] = m.personal_best;
      }
    }
    for (const r of activeHistory) {
      const m = r.config?.mode;
      if (!m) continue;
      const prev = map[m] ?? -1;
      if (r.score > prev) map[m] = r.score;
    }
    return map;
  }, [isCloudAuthenticated, trainingSummary, activeHistory]);

  return (
    <>
      {introActive && (
        <IntroOverlay
          onRevealDashboard={handleRevealDashboard}
          onComplete={handleIntroComplete}
        />
      )}

      <div
        aria-hidden={!dashboardRevealed}
        className={`min-h-screen bg-[#030406] text-slate-100 flex flex-col font-sans selection:bg-brand-cyan/20 selection:text-brand-cyan ${
          !dashboardRevealed
            ? 'hidden pointer-events-none select-none'
            : introActive
            ? 'pointer-events-none select-none'
            : ''
        }`}
      >
        <Navbar
          currentScreen={currentScreen}
          onNavigate={handleNavigate}
          user={user}
          onToggleAuth={handleToggleAuth}
          playerSummary={navbarPlayerSummary}
          fpsSensitivity={sessionConfig.fpsSensitivity ?? DEFAULT_FPS_SENSITIVITY}
          onUpdateSensitivity={(val) =>
            handleUpdateConfig({ fpsSensitivity: clampFpsSensitivity(val) })
          }
          audioVolumeSettings={audioVolumeSettings}
          onUpdateAudioVolume={handleUpdateAudioVolume}
        />

        <Shell screen={currentScreen} backgroundActive={dashboardRevealed}>
          {currentScreen === 'dashboard' && (
            <DashboardScreen
              config={sessionConfig}
              bestScoresByMode={bestScoresByMode}
              onUpdateConfig={handleUpdateConfig}
              onStartTraining={handleEnterArena}
              onStartBenchmark={handleStartBenchmark}
              onStartPlaylist={handleStartPlaylist}
              onViewHistory={() => setCurrentScreen('history')}
            />
          )}

          {currentScreen === 'arena_ready' && (
            <ArenaReadyScreen
              config={sessionConfig}
              playlistStatus={
                activePlaylist
                  ? {
                      name: activePlaylist.playlist.name,
                      stepIndex: activePlaylist.stepIndex,
                      totalSteps: activePlaylist.queue.length,
                    }
                  : null
              }
              audioVolumeSettings={audioVolumeSettings}
              onSelectAudioTheme={(audioTheme) => handleUpdateConfig({ audioTheme })}
              onUpdateAudioVolume={handleUpdateAudioVolume}
              onUpdateConfig={handleUpdateConfig}
              onStartSession={handleStartSession}
              onBackToDashboard={handleReturnDashboard}
            />
          )}

          {currentScreen === 'arena' && (
            <ArenaScreen
              key={arenaSessionKey}
              config={sessionConfig}
              audioVolumeSettings={audioVolumeSettings}
              onUpdateAudioVolume={handleUpdateAudioVolume}
              onUpdateVisualConfig={handleUpdateConfig}
              onFinishSession={handleFinishSession}
              onExit={() => setCurrentScreen('arena_ready')}
            />
          )}

          {currentScreen === 'results' && (
            <ResultsScreen
              result={lastResult}
              history={activeHistory}
              bestScoreForMode={lastResult ? (bestScoresByMode[lastResult.config.mode] ?? lastResult.score) : 0}
              isSyncing={isSyncingResult}
              syncError={syncError}
              playlistProgress={
                activePlaylist
                  ? {
                      playlistName: activePlaylist.playlist.name,
                      currentStep: activePlaylist.stepIndex + 1,
                      totalSteps: activePlaylist.queue.length,
                      nextModeName:
                        activePlaylist.stepIndex + 1 < activePlaylist.queue.length
                          ? getModeDefinition(
                              activePlaylist.queue[activePlaylist.stepIndex + 1].mode
                            ).name
                          : undefined,
                    }
                  : null
              }
              onNextPlaylistStep={handleNextPlaylistStep}
              onLaunchDrill={(slot) => {
                setActivePlaylist(null);
                handleUpdateConfig({
                  mode: slot.mode,
                  duration: slot.duration,
                  difficulty: slot.difficulty,
                  targetSize: slot.targetSize,
                  isBenchmark: false,
                  playlistId: undefined,
                  seed: undefined,
                });
                setArenaSessionKey((k) => k + 1);
                setCurrentScreen('arena_ready');
              }}
              onStartPrescribedBlock={handleStartPlaylist}
              onRetrySync={
                lastResult && isCloudAuthenticated
                  ? () => void syncSessionToCloud(user, lastResult)
                  : undefined
              }
              onRetry={handleRetrySession}
              onReturnDashboard={handleReturnDashboard}
              onViewHistory={() => setCurrentScreen('history')}
            />
          )}

          {currentScreen === 'history' && (
            <ProtectedRoute
              user={user}
              isAuthInitializing={isAuthInitializing}
              hasLocalGuestSessions={guestHistory.length > 0}
              onRequestAuth={() => {
                setAuthInitialView('login');
                setCurrentScreen('auth');
              }}
              onReturnDashboard={handleReturnDashboard}
            >
              <HistoryScreen
                history={activeHistory}
                totalCount={isCloudAuthenticated ? cloudTotalCount : guestHistory.length}
                hasMore={isCloudAuthenticated ? cloudHasMore : false}
                isLoading={isCloudAuthenticated && isLoadingCloudHistory}
                isLoadingMore={isLoadingMoreHistory}
                isCloudUser={isCloudAuthenticated}
                summary={isCloudAuthenticated ? trainingSummary : null}
                categoryFilter={historyCategoryFilter}
                modeFilter={historyModeFilter}
                onChangeCategoryFilter={handleChangeHistoryCategoryFilter}
                onChangeModeFilter={handleChangeHistoryModeFilter}
                onLoadMore={handleLoadMoreHistory}
                onDeleteSession={handleDeleteCloudSession}
                onInspectSession={(session) => {
                  setLastResult(session);
                  setCurrentScreen('results');
                }}
                onStartNewSession={handleReturnDashboard}
              />
            </ProtectedRoute>
          )}

          {currentScreen === 'leaderboard' && (
            <LeaderboardScreen
              history={activeHistory}
              userName={user.isLoggedIn ? user.username : 'Guest Operative'}
              onPlayMode={(mode) => {
                setActivePlaylist(null);
                handleUpdateConfig({
                  mode,
                  duration: RANKED_STANDARD_DURATION,
                  difficulty: 'standard',
                  targetSize: 'medium',
                  customSizeMm: CUSTOM_SIZE_DEFAULT_MM,
                  customTargetCount: undefined,
                  customSpeedMult: undefined,
                  isBenchmark: false,
                  playlistId: undefined,
                  seed: undefined,
                });
                setArenaSessionKey((k) => k + 1);
                setCurrentScreen('arena_ready');
              }}
              onViewResults={(session) => {
                setLastResult(session);
                setCurrentScreen('results');
              }}
            />
          )}

          {currentScreen === 'auth' && (
            <AuthPlaceholderScreen
              initialView={authInitialView}
              initialError={authOAuthError}
              onClearInitialError={() => setAuthOAuthError(null)}
              currentUser={user}
              onLoginSuccess={handleLoginSuccess}
              onProfileUpdated={(updated) => setUser(updated)}
              onSignOut={handleToggleAuth}
              onContinueGuest={handleContinueAsGuest}
            />
          )}
        </Shell>
      </div>
    </>
  );
};

export default App;
