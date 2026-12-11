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

import { useAuthStatus } from '../../features/auth/authStatus';
import type { UserRole, VerificationStatus } from '../../features/auth/routeGuard';
import { supabase } from '../supabase';

export type HomeRole = 'consumer' | 'merchant' | 'driver';

export interface HomeProfile {
  id: string;
  role: HomeRole;
  full_name: string | null;
  phone: string | null;
  verification_status: VerificationStatus | null;
}

interface HomeAuthContextValue {
  session: Session | null;
  profile: HomeProfile | null;
  isLoading: boolean;
  error: string | null;
  refreshProfile: () => void;
  signOut: () => Promise<void>;
}

const HomeAuthContext = createContext<HomeAuthContextValue | null>(null);

function isHomeRole(role: UserRole | null): role is HomeRole {
  return role === 'consumer' || role === 'merchant' || role === 'driver';
}

export function HomeAuthProvider({ children }: { children: ReactNode }) {
  const {
    initialized,
    profileReady,
    session,
    role,
    verificationStatus,
    error: authError,
    signOut,
  } = useAuthStatus();
  const [profile, setProfile] = useState<HomeProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<{
    userId: string;
    message: string;
  } | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const refreshProfile = useCallback(() => {
    setProfileLoading(true);
    setRetryCount((count) => count + 1);
  }, []);

  useEffect(() => {
    if (!initialized || !profileReady || !session || !isHomeRole(role)) {
      return;
    }

    let active = true;
    const userId = session.user.id;
    const onLoadError = (loadError: unknown) => {
      if (!active) return;
      setProfileError({
        userId,
        message:
          loadError instanceof Error
            ? loadError.message
            : 'Your Home profile could not be loaded.',
      });
    };
    const finishLoading = () => {
      if (active) setProfileLoading(false);
    };

    if (!supabase) {
      void Promise.reject(
        new Error(
          'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.',
        ),
      )
        .catch(onLoadError)
        .finally(finishLoading);
    } else {
      void Promise.resolve(
        supabase
          .from('profiles')
          .select('id, full_name, phone')
          .eq('id', userId)
          .maybeSingle(),
      )
        .then(({ data, error: queryError }) => {
          if (queryError) throw new Error(queryError.message);
          if (!data) throw new Error('Your Home profile could not be loaded.');
          if (!active) return;

          setProfile({
            id: data.id,
            role,
            full_name: data.full_name,
            phone: data.phone,
            verification_status: verificationStatus,
          });
          setProfileError(null);
        })
        .catch(onLoadError)
        .finally(finishLoading);
    }

    return () => {
      active = false;
    };
  }, [
    initialized,
    profileReady,
    retryCount,
    role,
    session,
    verificationStatus,
  ]);

  const value = useMemo(() => {
    const currentProfile =
      session &&
      profile?.id === session.user.id &&
      profile.role === role
        ? profile
        : null;
    const currentProfileError =
      session && profileError?.userId === session.user.id
        ? profileError.message
        : null;

    return {
      session,
      profile: currentProfile,
      isLoading:
        !initialized ||
        !profileReady ||
        profileLoading ||
        Boolean(
          session &&
            isHomeRole(role) &&
            !currentProfile &&
            !currentProfileError,
        ),
      error: currentProfileError ?? authError,
      refreshProfile,
      signOut,
    };
  }, [
    authError,
    initialized,
    profile,
    profileError,
    profileLoading,
    profileReady,
    refreshProfile,
    role,
    session,
    signOut,
  ]);

  return (
    <HomeAuthContext.Provider value={value}>
      {children}
    </HomeAuthContext.Provider>
  );
}

export function useHomeAuth(): HomeAuthContextValue {
  const context = useContext(HomeAuthContext);
  if (!context) {
    throw new Error('useHomeAuth must be used within a HomeAuthProvider.');
  }
  return context;
}
