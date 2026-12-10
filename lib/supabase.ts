import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { normalizeSupabaseAnonKey, normalizeSupabaseUrl } from './supabaseConfig';
import { createSecureAuthStorage } from './secureAuthStorage';

const supabaseUrl = normalizeSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL);
const supabaseAnonKey = normalizeSupabaseAnonKey(
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
);

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          storage: createSecureAuthStorage(),
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;
