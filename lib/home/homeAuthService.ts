import { supabase } from '../supabase';
import type { HomeRole } from '../homeNavigation';

function getClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

function isHomeRole(role: unknown): role is HomeRole {
  return role === 'consumer' || role === 'merchant' || role === 'driver';
}

export async function signInForHomeRole(role: HomeRole, email: string, password: string): Promise<void> {
  const client = getClient();
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(error.message);

  const { data: profile, error: profileError } = await client
    .from('profiles')
    .select('role')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileError || !profile || !isHomeRole(profile.role) || profile.role !== role) {
    const { error: signOutError } = await client.auth.signOut();
    if (signOutError) {
      throw new Error(`The selected role could not be verified and sign-out failed: ${signOutError.message}`);
    }
    if (profileError) throw new Error(profileError.message);
    if (!profile || !isHomeRole(profile.role)) {
      throw new Error('This account does not have a valid Consumer, Merchant, or Driver profile.');
    }
    throw new Error(`This account is registered as ${profile.role}. Select that role and try again.`);
  }
}

export async function signUpForHomeRole(
  role: HomeRole,
  email: string,
  password: string,
  fullName: string,
  phone: string,
): Promise<{ confirmationRequired: boolean }> {
  const { data, error } = await getClient().auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        role,
        full_name: fullName.trim(),
        phone: phone.trim() || null,
      },
    },
  });

  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('Supabase did not return a user after registration.');

  return { confirmationRequired: !data.session };
}
