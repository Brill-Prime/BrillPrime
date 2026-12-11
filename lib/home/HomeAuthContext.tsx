import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import type { Session } from '@supabase/supabase-js';

import { useAuthStatus } from '../../features/auth/authStatus';
import type { UserRole, VerificationStatus } from '../../features/auth/routeGuard';
import { supabase } from '../supabase';
import { getAvatarUrl } from '../profileData';
import { subscribeToOwnProfile } from '../profileRealtime';

export type HomeRole = 'consumer' | 'merchant' | 'driver';

export interface HomeProfile {
  id: string;
  role: HomeRole;
  full_name: string | null;
  phone: string | null;
  verification_status: VerificationStatus | null;
  email: string;
  date_of_birth: string | null;
  gender: string | null;
  avatar_path: string | null;
  avatar_url: string | null;
  social_links: Record<string, { username: string; url: string; connectedAt: string }>;
  created_at: string;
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
    const onLoadError = () => {
      if (!active) return;
      setProfileError({
        userId,
        message: 'Your profile could not be loaded. Please try again.',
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
          .select('id, full_name, phone, date_of_birth, gender, avatar_path, social_links, created_at')
          .eq('id', userId)
          .maybeSingle(),
      )
        .then(async ({ data, error: queryError }) => {
          if (queryError) throw new Error(queryError.message);
          if (!data) throw new Error('Your Home profile could not be loaded.');
          if (!active) return;

          let avatarUrl: string | null = null;
          if (data.avatar_path) {
            try {
              avatarUrl = await getAvatarUrl(data.avatar_path);
            } catch (avatarError) {
              console.error('Unable to load the profile image:', avatarError);
            }
          }
          if (!active) return;

          setProfile({
            id: data.id,
            role,
            full_name: data.full_name,
            phone: data.phone,
            verification_status: verificationStatus,
            email: session.user.email ?? '',
            date_of_birth: data.date_of_birth,
            gender: data.gender,
            avatar_path: data.avatar_path,
            avatar_url: avatarUrl,
            social_links: data.social_links ?? {},
            created_at: data.created_at,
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

  const activeUserId = session?.user.id;
  useEffect(() => {
    if (!initialized || !activeUserId || !isHomeRole(role) || !supabase) {
      return;
    }

    const unsubscribe = subscribeToOwnProfile(supabase, activeUserId, refreshProfile);
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshProfile();
    });

    return () => {
      unsubscribe();
      appStateSubscription.remove();
    };
  }, [activeUserId, initialized, refreshProfile, role]);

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
