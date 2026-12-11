import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { AppState, View } from 'react-native';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';

import { isUserRole, type UserRole, type VerificationStatus } from './routeGuard';
import { logAuthError, mapAuthError } from './authErrors';
import { isPasswordRecoveryRedirect } from './authRecovery';
import { authService, isAuthConfigured } from './authService';
import {
  getSessionActivityStorageKey,
  isSessionIdleExpired,
  parseSessionActivityTimestamp,
  SESSION_IDLE_TIMEOUT_MS,
} from './sessionTimeout';

const SESSION_ACTIVITY_PERSIST_INTERVAL_MS = 60 * 1000;
const SESSION_TIMEOUT_RETRY_MS = 60 * 1000;

export type PasswordRecoveryStatus =
  | 'checking'
  | 'idle'
  | 'processing'
  | 'ready'
  | 'failed'
  | 'completed';

interface AuthStatus {
  initialized: boolean;
  profileReady: boolean;
  session: Session | null;
  role: UserRole | null;
  verificationStatus: VerificationStatus | null;
  passwordRecoveryStatus: PasswordRecoveryStatus;
  error: string | null;
  refreshAuthState: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  completePasswordRecovery: () => void;
  signOut: () => Promise<void>;
}

export const PENDING_AUTH_ROLE_KEY = 'pendingAuthRole';

const AuthStatusContext = createContext<AuthStatus | null>(null);

function getQueryValue(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

async function consumeAuthRedirect(url: string): Promise<boolean> {
  if (!isAuthConfigured()) {
    return false;
  }

  const parsed = Linking.parse(url);
  const query = parsed.queryParams ?? {};
  const code = getQueryValue(query.code);

  if (code) {
    const { error } = await authService.exchangeCodeForSession(code);
    if (error) {
      throw error;
    }
    return isPasswordRecoveryRedirect(url);
  }

  const tokenHash = getQueryValue(query.token_hash);
  const otpType = getQueryValue(query.type);
  if (
    tokenHash &&
    (otpType === 'signup' ||
      otpType === 'invite' ||
      otpType === 'magiclink' ||
      otpType === 'recovery' ||
      otpType === 'email_change' ||
      otpType === 'email' ||
      otpType === 'phone_change')
  ) {
    const { error } = await authService.verifyOtp({
      token_hash: tokenHash,
      type: otpType,
    });
    if (error) {
      throw error;
    }
    return otpType === 'recovery';
  }

  const fragment = url.split('#')[1];
  if (fragment) {
    const params = new URLSearchParams(fragment);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    if (accessToken && refreshToken) {
      const { error } = await authService.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) {
        throw error;
      }
      return params.get('type') === 'recovery';
    }
  }

  return false;
}

export function AuthStatusProvider({ children }: { children: ReactNode }) {
  const [initialized, setInitialized] = useState(!isAuthConfigured());
  const [profileReady, setProfileReady] = useState(!isAuthConfigured());
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus | null>(null);
  const [passwordRecoveryStatus, setPasswordRecoveryStatus] =
    useState<PasswordRecoveryStatus>(
      isAuthConfigured() ? 'checking' : 'idle',
    );
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const activityUserIdRef = useRef<string | null>(null);
  const lastActivityAtRef = useRef<number | null>(null);
  const lastActivityPersistedAtRef = useRef<number | null>(null);
  const inactivityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionGenerationRef = useRef(0);
  const activityInitializationRef = useRef<{
    userId: string;
    promise: Promise<boolean>;
  } | null>(null);

  const loadProfile = useCallback(async (currentSession: Session) => {
    if (!isAuthConfigured()) {
      setRole(null);
      setVerificationStatus(null);
      return;
    }

    const load = async () => {
      const { data, error: profileError } = await authService.getProfile(
        currentSession.user.id,
      );

      if (profileError) {
        throw profileError;
      }

      if (!data) {
        throw new Error('Your profile could not be found. Please contact support.');
      }

      return data;
    };

    let profile = await load();
    if (!isUserRole(profile.role)) {
      const requestedRole = await AsyncStorage.getItem(PENDING_AUTH_ROLE_KEY);
      if (requestedRole && isUserRole(requestedRole)) {
        const { error: completionError } =
          await authService.completeSignup(requestedRole);
        if (completionError) {
          throw completionError;
        }

        await AsyncStorage.removeItem(PENDING_AUTH_ROLE_KEY);
        profile = await load();
      }
    } else {
      try {
        await AsyncStorage.removeItem(PENDING_AUTH_ROLE_KEY);
      } catch (storageError) {
        logAuthError('Unable to clear the pending signup role', storageError);
      }
    }

    setRole(isUserRole(profile.role) ? profile.role : null);
    setVerificationStatus(
      profile.verification_status === 'not_required' ||
        profile.verification_status === 'pending' ||
        profile.verification_status === 'approved'
        ? profile.verification_status
        : null,
    );
    setError(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session) {
      return;
    }
    setProfileReady(false);
    try {
      await loadProfile(session);
    } finally {
      setProfileReady(true);
    }
  }, [loadProfile, session]);

  const clearInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current) {
      clearTimeout(inactivityTimerRef.current);
      inactivityTimerRef.current = null;
    }
  }, []);

  const persistSessionActivity = useCallback(
    (userId: string, timestamp: number, force = false) => {
      const lastPersistedAt = lastActivityPersistedAtRef.current;
      if (
        !force &&
        lastPersistedAt !== null &&
        timestamp - lastPersistedAt < SESSION_ACTIVITY_PERSIST_INTERVAL_MS
      ) {
        return;
      }

      lastActivityPersistedAtRef.current = timestamp;
      void AsyncStorage.setItem(
        getSessionActivityStorageKey(userId),
        String(timestamp),
      ).catch((storageError: unknown) => {
        logAuthError('Unable to persist session activity', storageError);
      });
    },
    [],
  );

  const clearLocalSessionState = useCallback(
    async (userId: string | null) => {
      sessionGenerationRef.current += 1;
      activityInitializationRef.current = null;
      clearInactivityTimer();
      sessionRef.current = null;
      activityUserIdRef.current = null;
      lastActivityAtRef.current = null;
      lastActivityPersistedAtRef.current = null;
      setSession(null);
      setRole(null);
      setVerificationStatus(null);
      setError(null);
      setProfileReady(true);

      const keys = [
        PENDING_AUTH_ROLE_KEY,
        'pendingUserData',
        'tempUserEmail',
        'tempUserRole',
        'selectedRole',
        'pendingRoleSwitch',
      ];
      if (userId) {
        keys.push(getSessionActivityStorageKey(userId));
      }
      await AsyncStorage.multiRemove(keys);
    },
    [clearInactivityTimer],
  );

  const signOut = useCallback(async () => {
    if (!isAuthConfigured()) {
      throw new Error('Supabase is not configured.');
    }
    const userId =
      sessionRef.current?.user.id ?? activityUserIdRef.current;
    const { error: signOutError } = await authService.signOut();
    if (signOutError) {
      const { data, error: sessionError } = await authService.getSession();
      if (sessionError) {
        throw sessionError;
      }
      if (data.session) {
        throw signOutError;
      }
      logAuthError('Server sign-out failed after the local session was cleared', signOutError);
    }
    await clearLocalSessionState(userId);
  }, [clearLocalSessionState]);

  const expireInactiveSession = useCallback(
    async (userId: string) => {
      if (activityUserIdRef.current !== userId) {
        return;
      }

      try {
        await signOut();
      } catch (globalSignOutError) {
        logAuthError(
          'Global sign-out failed for an inactive session; clearing this device session',
          globalSignOutError,
        );
        const { error: localSignOutError } = await authService.signOut('local');
        if (localSignOutError) {
          const { data, error: sessionError } = await authService.getSession();
          if (sessionError) {
            throw sessionError;
          }
          if (data.session?.user.id === userId) {
            throw localSignOutError;
          }
        }
        await clearLocalSessionState(userId);
      }
    },
    [clearLocalSessionState, signOut],
  );

  const scheduleInactivityTimeout = useCallback(
    (userId: string) => {
      clearInactivityTimer();
      const lastActivityAt = lastActivityAtRef.current;
      if (lastActivityAt === null) {
        return;
      }

      const expireOrRetry = () => {
        if (activityUserIdRef.current !== userId) {
          return;
        }
        const latestActivityAt = lastActivityAtRef.current ?? Date.now();
        const remainingMs =
          SESSION_IDLE_TIMEOUT_MS - (Date.now() - latestActivityAt);
        if (remainingMs > 0) {
          inactivityTimerRef.current = setTimeout(
            expireOrRetry,
            remainingMs,
          );
          return;
        }

        void expireInactiveSession(userId).catch((timeoutError: unknown) => {
          logAuthError('Unable to end an inactive session', timeoutError);
          if (activityUserIdRef.current === userId) {
            inactivityTimerRef.current = setTimeout(
              expireOrRetry,
              SESSION_TIMEOUT_RETRY_MS,
            );
          }
        });
      };

      const remainingMs =
        SESSION_IDLE_TIMEOUT_MS - (Date.now() - lastActivityAt);
      inactivityTimerRef.current = setTimeout(
        expireOrRetry,
        Math.max(remainingMs, 0),
      );
    },
    [clearInactivityTimer, expireInactiveSession],
  );

  const prepareSessionActivity = useCallback(
    async (currentSession: Session | null, freshSignIn = false) => {
      const userId = currentSession?.user.id ?? null;
      if (!userId) {
        sessionGenerationRef.current += 1;
        activityInitializationRef.current = null;
        const previousUserId = activityUserIdRef.current;
        clearInactivityTimer();
        sessionRef.current = null;
        activityUserIdRef.current = null;
        lastActivityAtRef.current = null;
        lastActivityPersistedAtRef.current = null;
        if (previousUserId) {
          void AsyncStorage.removeItem(
            getSessionActivityStorageKey(previousUserId),
          ).catch((storageError: unknown) => {
            logAuthError('Unable to clear signed-out session activity', storageError);
          });
        }
        return true;
      }

      sessionRef.current = currentSession;
      const isNewSession = activityUserIdRef.current !== userId;
      if (isNewSession) {
        const generation = ++sessionGenerationRef.current;
        clearInactivityTimer();
        activityUserIdRef.current = userId;
        lastActivityPersistedAtRef.current = null;

        const initialization = (async () => {
          let lastActivityAt = Date.now();
          if (!freshSignIn) {
            try {
              const savedActivity = await AsyncStorage.getItem(
                getSessionActivityStorageKey(userId),
              );
              lastActivityAt =
                parseSessionActivityTimestamp(savedActivity) ?? Date.now();
            } catch (storageError: unknown) {
              logAuthError('Unable to read saved session activity', storageError);
            }
          }

          if (
            sessionGenerationRef.current !== generation ||
            activityUserIdRef.current !== userId
          ) {
            return false;
          }
          lastActivityAt = Math.min(lastActivityAt, Date.now());
          lastActivityAtRef.current = lastActivityAt;
          if (
            isSessionIdleExpired(
              lastActivityAt,
              Date.now(),
              SESSION_IDLE_TIMEOUT_MS,
            )
          ) {
            try {
              await expireInactiveSession(userId);
            } catch (timeoutError: unknown) {
              logAuthError('Unable to end an inactive session', timeoutError);
              scheduleInactivityTimeout(userId);
            }
            return false;
          }
          persistSessionActivity(userId, lastActivityAt, true);
          return true;
        })();
        activityInitializationRef.current = {
          userId,
          promise: initialization,
        };
        const initialized = await initialization;
        if (activityInitializationRef.current?.promise === initialization) {
          activityInitializationRef.current = null;
        }
        if (!initialized) {
          return false;
        }
      } else {
        const initialization = activityInitializationRef.current;
        if (initialization?.userId === userId && !(await initialization.promise)) {
          return false;
        }
        if (freshSignIn) {
          const now = Date.now();
          lastActivityAtRef.current = now;
          persistSessionActivity(userId, now, true);
        }

        const lastActivityAt = lastActivityAtRef.current ?? Date.now();
        if (
          isSessionIdleExpired(lastActivityAt, Date.now(), SESSION_IDLE_TIMEOUT_MS)
        ) {
          try {
            await expireInactiveSession(userId);
          } catch (timeoutError: unknown) {
            logAuthError('Unable to end an inactive session', timeoutError);
            scheduleInactivityTimeout(userId);
          }
          return false;
        }
      }

      if (activityUserIdRef.current !== userId) {
        return false;
      }
      scheduleInactivityTimeout(userId);
      return true;
    },
    [
      clearInactivityTimer,
      expireInactiveSession,
      persistSessionActivity,
      scheduleInactivityTimeout,
    ],
  );

  const recordSessionActivity = useCallback(() => {
    const userId = activityUserIdRef.current;
    if (!userId || AppState.currentState !== 'active') {
      return;
    }

    const now = Date.now();
    lastActivityAtRef.current = now;
    persistSessionActivity(userId, now);
    scheduleInactivityTimeout(userId);
  }, [persistSessionActivity, scheduleInactivityTimeout]);

  const syncSession = useCallback(
    async (
      currentSession: Session | null,
      propagateProfileError = false,
      freshSignIn = false,
    ) => {
      const sessionIsActive = await prepareSessionActivity(
        currentSession,
        freshSignIn,
      );
      if (!sessionIsActive) {
        if (
          !currentSession ||
          !activityUserIdRef.current ||
          activityUserIdRef.current === currentSession.user.id
        ) {
          setSession(null);
          setRole(null);
          setVerificationStatus(null);
          setError(null);
        }
        setProfileReady(true);
        setInitialized(true);
        return;
      }

      setSession(currentSession);
      if (!currentSession) {
        setRole(null);
        setVerificationStatus(null);
        setError(null);
        setProfileReady(true);
        setInitialized(true);
        return;
      }

      setProfileReady(false);
      try {
        await loadProfile(currentSession);
      } catch (profileError) {
        setRole(null);
        setVerificationStatus(null);
        logAuthError('Unable to load auth profile', profileError);
        setError(mapAuthError(profileError).message);
        if (propagateProfileError) {
          throw profileError;
        }
      } finally {
        setProfileReady(true);
        setInitialized(true);
      }
    },
    [loadProfile, prepareSessionActivity],
  );

  const refreshAuthState = useCallback(async () => {
    if (!isAuthConfigured()) {
      throw new Error('Supabase is not configured.');
    }

    const { data, error: sessionError } = await authService.getSession();
    if (sessionError) {
      throw sessionError;
    }
    await syncSession(data.session, true);
  }, [syncSession]);

  const completePasswordRecovery = useCallback(() => {
    setPasswordRecoveryStatus('completed');
  }, []);

  useEffect(() => {
    if (!isAuthConfigured()) {
      return;
    }

    let active = true;
    const { data: authListener } = authService.onAuthStateChange(
      (event, currentSession) => {
        setTimeout(() => {
          if (active) {
            void syncSession(currentSession, false, event === 'SIGNED_IN');
          }
        }, 0);
      },
    );

    const handleAppStateChange = (nextAppState: string) => {
      const refreshTask =
        nextAppState === 'active'
          ? authService.startAutoRefresh()
          : authService.stopAutoRefresh();
      void refreshTask.catch((refreshError: unknown) => {
        logAuthError('Unable to update auth token refresh state', refreshError);
      });
      const userId = activityUserIdRef.current;
      const lastActivityAt = lastActivityAtRef.current;
      if (nextAppState === 'active' && userId && lastActivityAt !== null) {
        if (
          isSessionIdleExpired(
            lastActivityAt,
            Date.now(),
            SESSION_IDLE_TIMEOUT_MS,
          )
        ) {
          void expireInactiveSession(userId).catch((timeoutError: unknown) => {
            logAuthError('Unable to end an inactive session', timeoutError);
          });
        } else {
          scheduleInactivityTimeout(userId);
        }
      } else if (userId && lastActivityAt !== null) {
        persistSessionActivity(userId, lastActivityAt, true);
      }
    };
    const appStateSubscription = AppState.addEventListener(
      'change',
      handleAppStateChange,
    );
    handleAppStateChange(AppState.currentState ?? 'background');

    void authService
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) {
          return;
        }
        if (sessionError) {
          logAuthError('Unable to restore session', sessionError);
          setError(mapAuthError(sessionError).message);
          setProfileReady(true);
          setInitialized(true);
          return;
        }
        void syncSession(data.session);
      })
      .catch((sessionError: unknown) => {
        if (active) {
          logAuthError('Unable to restore session', sessionError);
          setError(mapAuthError(sessionError).message);
          setProfileReady(true);
          setInitialized(true);
        }
      });

    const processedRecoveryUrls = new Set<string>();
    const handleUrl = async (url: string) => {
      const recoveryRedirect = isPasswordRecoveryRedirect(url);
      if (recoveryRedirect) {
        if (processedRecoveryUrls.has(url)) {
          return;
        }
        processedRecoveryUrls.add(url);
        setPasswordRecoveryStatus('processing');
      }

      try {
        const isRecoverySession = await consumeAuthRedirect(url);
        if (recoveryRedirect) {
          if (!isRecoverySession) {
            throw new Error('The password reset link is invalid or expired.');
          }
          const { data, error: sessionError } = await authService.getSession();
          if (sessionError) {
            throw sessionError;
          }
          if (!data.session) {
            throw new Error('The password reset session could not be established.');
          }
          setPasswordRecoveryStatus('ready');
        } else {
          setPasswordRecoveryStatus((status) =>
            status === 'checking' ? 'idle' : status,
          );
        }
      } catch (redirectError: unknown) {
        if (recoveryRedirect) {
          setPasswordRecoveryStatus('failed');
        } else {
          setPasswordRecoveryStatus((status) =>
            status === 'checking' ? 'idle' : status,
          );
        }
        logAuthError('Unable to complete authentication redirect', redirectError);
        setError(mapAuthError(redirectError).message);
      }
    };
    const linkingSubscription = Linking.addEventListener('url', ({ url }) => {
      void handleUrl(url);
    });
    void Linking.getInitialURL()
      .then((url) => {
        if (url) {
          void handleUrl(url);
        } else {
          setPasswordRecoveryStatus((status) =>
            status === 'checking' ? 'idle' : status,
          );
        }
      })
      .catch((linkError: unknown) => {
        setPasswordRecoveryStatus((status) =>
          status === 'checking' ? 'idle' : status,
        );
        logAuthError('Unable to open authentication link', linkError);
        setError(mapAuthError(linkError).message);
      });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
      linkingSubscription.remove();
      appStateSubscription.remove();
      clearInactivityTimer();
      void authService.stopAutoRefresh().catch((refreshError: unknown) => {
        logAuthError('Unable to stop auth token refresh', refreshError);
      });
    };
  }, [
    clearInactivityTimer,
    expireInactiveSession,
    persistSessionActivity,
    scheduleInactivityTimeout,
    syncSession,
  ]);

  const value = useMemo<AuthStatus>(
    () => ({
      initialized,
      profileReady,
      session,
      role,
      verificationStatus,
      passwordRecoveryStatus,
      error,
      refreshAuthState,
      refreshProfile,
      completePasswordRecovery,
      signOut,
    }),
    [
      error,
      initialized,
      profileReady,
      passwordRecoveryStatus,
      refreshAuthState,
      refreshProfile,
      completePasswordRecovery,
      role,
      session,
      signOut,
      verificationStatus,
    ],
  );

  return (
    <AuthStatusContext.Provider value={value}>
      <View
        style={{ flex: 1 }}
        onTouchStart={recordSessionActivity}
        onTouchMove={recordSessionActivity}
      >
        {children}
      </View>
    </AuthStatusContext.Provider>
  );
}

export function useAuthStatus(): AuthStatus {
  const context = useContext(AuthStatusContext);
  if (!context) {
    throw new Error('useAuthStatus must be used within AuthStatusProvider.');
  }
  return context;
}
