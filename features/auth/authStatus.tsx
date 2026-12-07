import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { AppState } from 'react-native';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';

import { isUserRole, type UserRole } from './routeGuard';
import { logAuthError, mapAuthError } from './authErrors';
import { isPasswordRecoveryRedirect } from './authRecovery';
import { authService, isAuthConfigured } from './authService';

export type VerificationStatus = 'not_required' | 'pending' | 'approved';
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

  const syncSession = useCallback(
    async (currentSession: Session | null, propagateProfileError = false) => {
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
    [loadProfile],
  );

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

  const signOut = useCallback(async () => {
    if (!isAuthConfigured()) {
      throw new Error('Supabase is not configured.');
    }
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
    setSession(null);
    setRole(null);
    setVerificationStatus(null);
    setError(null);
    setProfileReady(true);
    await AsyncStorage.multiRemove([
      PENDING_AUTH_ROLE_KEY,
      'pendingUserData',
      'tempUserEmail',
      'tempUserRole',
      'selectedRole',
      'pendingRoleSwitch',
    ]);
  }, []);

  useEffect(() => {
    if (!isAuthConfigured()) {
      return;
    }

    let active = true;
    const { data: authListener } = authService.onAuthStateChange(
      (_event, currentSession) => {
        setTimeout(() => {
          if (active) {
            void syncSession(currentSession);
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
      void authService.stopAutoRefresh().catch((refreshError: unknown) => {
        logAuthError('Unable to stop auth token refresh', refreshError);
      });
    };
  }, [syncSession]);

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

  return <AuthStatusContext.Provider value={value}>{children}</AuthStatusContext.Provider>;
}

export function useAuthStatus(): AuthStatus {
  const context = useContext(AuthStatusContext);
  if (!context) {
    throw new Error('useAuthStatus must be used within AuthStatusProvider.');
  }
  return context;
}
