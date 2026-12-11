import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';

import { isSupabaseConfigured, supabase } from '../supabase';
import type { HomeRole } from '../homeNavigation';

export type { HomeRole } from '../homeNavigation';

export interface HomeProfile {
  id: string;
  role: HomeRole;
  full_name: string | null;
  phone: string | null;
  verification_status: 'not_required' | 'pending' | 'approved' | null;
}

interface HomeAuthContextValue {
  session: Session | null;
  profile: HomeProfile | null;
  isLoading: boolean;
  error: string | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const HomeAuthContext = createContext<HomeAuthContextValue | null>(null);

function isHomeRole(role: unknown): role is HomeRole {
  return role === 'consumer' || role === 'merchant' || role === 'driver';
}

export function HomeAuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<HomeProfile | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(supabase && isSupabaseConfigured));
  const [error, setError] = useState<string | null>(
    !supabase || !isSupabaseConfigured
      ? 'Supabase is not configured. Set the public Supabase URL and anonymous key.'
      : null,
  );
  const requestId = useRef(0);

  const hydrateSession = useCallback(async (nextSession: Session | null) => {
    const currentRequest = ++requestId.current;
    setSession(nextSession);
    setProfile(null);
    setError(null);

    if (!nextSession) {
      setIsLoading(false);
      return;
    }

    if (!supabase || !isSupabaseConfigured) {
      setError('Supabase is not configured. Set the public Supabase URL and anonymous key.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('id, role, full_name, phone, verification_status')
        .eq('id', nextSession.user.id)
        .maybeSingle();

      if (currentRequest !== requestId.current) return;
      if (profileError) throw profileError;
      if (!data || !isHomeRole(data.role)) {
        throw new Error('Your account does not have a valid Home role profile.');
      }

      setProfile({
        id: data.id,
        role: data.role,
        full_name: data.full_name,
        phone: data.phone,
        verification_status: data.verification_status,
      });
    } catch (loadError) {
      if (currentRequest === requestId.current) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load your account profile.');
      }
    } finally {
      if (currentRequest === requestId.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) {
      return;
    }

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setTimeout(() => {
        if (active) void hydrateSession(nextSession);
      }, 0);
    });

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) {
        setError(sessionError.message);
        setIsLoading(false);
        return;
      }
      void hydrateSession(data.session);
    }).catch((sessionError: unknown) => {
      if (!active) return;
      setError(sessionError instanceof Error ? sessionError.message : 'Unable to restore the Supabase session.');
      setIsLoading(false);
    });

    return () => {
      active = false;
      requestId.current += 1;
      subscription.unsubscribe();
    };
  }, [hydrateSession]);

  const refreshProfile = useCallback(async () => {
    await hydrateSession(session);
  }, [hydrateSession, session]);

  const signOut = useCallback(async () => {
    if (!supabase || !isSupabaseConfigured) {
      throw new Error('Supabase is not configured.');
    }
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) throw signOutError;
  }, []);

  return (
    <HomeAuthContext.Provider value={{ session, profile, isLoading, error, refreshProfile, signOut }}>
      {children}
    </HomeAuthContext.Provider>
  );
}

export function useHomeAuth() {
  const context = useContext(HomeAuthContext);
  if (!context) throw new Error('useHomeAuth must be used within HomeAuthProvider');
  return context;
}
