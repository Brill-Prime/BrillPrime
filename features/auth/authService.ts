import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

import { supabase } from '../../lib/supabase';
import type { UserRole } from './routeGuard';

export type SocialProvider = 'google' | 'apple' | 'facebook';

export function isAuthConfigured(): boolean {
  return supabase !== null;
}

function getClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Please try again later.');
  }
  return supabase;
}

export const authService = {
  signInWithPassword(email: string, password: string) {
    return getClient().auth.signInWithPassword({ email, password });
  },

  signUpWithEmail(
    email: string,
    password: string,
    options: {
      emailRedirectTo: string;
      data: { full_name: string; phone: string };
    },
  ) {
    return getClient().auth.signUp({ email, password, options });
  },

  signInWithOAuth(provider: SocialProvider, redirectTo: string) {
    return getClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo, skipBrowserRedirect: true },
    });
  },

  completeSignup(role: UserRole) {
    return getClient().functions.invoke('complete-signup', { body: { role } });
  },

  getProfileRole(userId: string) {
    return getClient()
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single();
  },

  getProfile(userId: string) {
    return getClient()
      .from('profiles')
      .select('role, verification_status')
      .eq('id', userId)
      .maybeSingle();
  },

  getSession() {
    return getClient().auth.getSession();
  },

  startAutoRefresh() {
    return getClient().auth.startAutoRefresh();
  },

  stopAutoRefresh() {
    return getClient().auth.stopAutoRefresh();
  },

  signOut(scope: 'global' | 'local' = 'global') {
    return getClient().auth.signOut({ scope });
  },

  onAuthStateChange(
    callback: (event: AuthChangeEvent, session: Session | null) => void,
  ) {
    return getClient().auth.onAuthStateChange(callback);
  },

  exchangeCodeForSession(code: string) {
    return getClient().auth.exchangeCodeForSession(code);
  },

  verifyOtp(input: {
    token_hash: string;
    type:
      | 'signup'
      | 'invite'
      | 'magiclink'
      | 'recovery'
      | 'email_change'
      | 'email'
      | 'phone_change';
  }) {
    return getClient().auth.verifyOtp(input);
  },

  verifySignupOtp(email: string, token: string) {
    return getClient().auth.verifyOtp({
      email,
      token,
      type: 'signup',
    });
  },

  setSession(input: { access_token: string; refresh_token: string }) {
    return getClient().auth.setSession(input);
  },

  resetPasswordForEmail(email: string, redirectTo: string) {
    return getClient().auth.resetPasswordForEmail(email, { redirectTo });
  },

  updatePassword(password: string) {
    return getClient().auth.updateUser({ password });
  },

  resendSignupVerification(email: string) {
    return getClient().auth.resend({ type: 'signup', email });
  },
};
