import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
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
import { supabase } from './supabase';

export type VerificationStatus = 'not_required' | 'pending' | 'approved';

interface AuthStatus {
  initialized: boolean;
  profileReady: boolean;
  session: Session | null;
  role: UserRole | null;
  verificationStatus: VerificationStatus | null;
  error: string | null;
  refreshAuthState: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const PENDING_AUTH_ROLE_KEY = 'pendingAuthRole';

const AuthStatusContext = createContext<AuthStatus | null>(null);

function getQueryValue(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

async function consumeAuthRedirect(url: string): Promise<void> {
  if (!supabase) {
    return;
  }

  const parsed = Linking.parse(url);
  const query = parsed.queryParams ?? {};
  const code = getQueryValue(query.code);

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      throw error;
    }
    return;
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
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpType,
    });
    if (error) {
      throw error;
    }
    return;
  }

  const fragment = url.split('#')[1];
  if (fragment) {
    const params = new URLSearchParams(fragment);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    if (accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) {
        throw error;
      }
    }
  }
}

export function AuthStatusProvider({ children }: { children: ReactNode }) {
  const [initialized, setInitialized] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async (currentSession: Session) => {
    const client = supabase;
    if (!client) {
      setRole(null);
      setVerificationStatus(null);
      return;
    }

    const load = async () => {
      const { data, error: profileError } = await client
        .from('profiles')
        .select('role, verification_status')
        .eq('id', currentSession.user.id)
        .maybeSingle();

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
        const { error: completionError } = await client.functions.invoke(
          'complete-signup',
          { body: { role: requestedRole } },
        );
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
        console.warn('Unable to clear the pending signup role.', storageError);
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
        setError(
          profileError instanceof Error
            ? profileError.message
            : 'Unable to load your profile. Please try again.',
        );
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
    if (!supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) {
      throw sessionError;
    }
    await syncSession(data.session, true);
  }, [syncSession]);

  const signOut = useCallback(async () => {
    if (!supabase) {
      throw new Error('Supabase is not configured.');
    }
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      throw signOutError;
    }
    setSession(null);
    setRole(null);
    setVerificationStatus(null);
    setError(null);
    setProfileReady(true);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setProfileReady(true);
      setInitialized(true);
      return;
    }

    let active = true;
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        setTimeout(() => {
          if (active) {
            void syncSession(currentSession);
          }
        }, 0);
      },
    );

    void supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) {
          return;
        }
        if (sessionError) {
          setError(sessionError.message);
          setProfileReady(true);
          setInitialized(true);
          return;
        }
        void syncSession(data.session);
      })
      .catch((sessionError: unknown) => {
        if (active) {
          setError(
            sessionError instanceof Error
              ? sessionError.message
              : 'Unable to restore your session.',
          );
          setProfileReady(true);
          setInitialized(true);
        }
      });

    const handleUrl = (url: string) => {
      void consumeAuthRedirect(url).catch((redirectError: unknown) => {
        setError(
          redirectError instanceof Error
            ? redirectError.message
            : 'Unable to complete authentication.',
        );
      });
    };
    const linkingSubscription = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    void Linking.getInitialURL()
      .then((url) => {
        if (url) {
          handleUrl(url);
        }
      })
      .catch((linkError: unknown) => {
        setError(
          linkError instanceof Error
            ? linkError.message
            : 'Unable to open the authentication link.',
        );
      });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
      linkingSubscription.remove();
    };
  }, [syncSession]);

  const value = useMemo<AuthStatus>(
    () => ({
      initialized,
      profileReady,
      session,
      role,
      verificationStatus,
      error,
      refreshAuthState,
      refreshProfile,
      signOut,
    }),
    [
      error,
      initialized,
      profileReady,
      refreshAuthState,
      refreshProfile,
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
