import { createClient } from '@supabase/supabase-js';
import { auth } from '../firebase/client';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/**
 * Firebase is the only application identity provider.
 * Supabase receives the Firebase ID token for Postgres, Storage, Realtime and Functions.
 * Do not use supabase.auth.signIn*, signUp*, or signOut* in app features.
 */
export const supabase =
  supabaseUrl && supabasePublishableKey
    ? createClient(supabaseUrl, supabasePublishableKey, {
        accessToken: async () => {
          const currentUser = auth?.currentUser;
          return currentUser ? currentUser.getIdToken() : null;
        },
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      })
    : null;
