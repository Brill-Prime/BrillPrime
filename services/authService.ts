import { supabase } from '../lib/supabase';

function getClient() {
  if (!supabase) {
    throw new Error('Supabase authentication is not configured.');
  }
  return supabase;
}

export const authService = {
  async getToken(): Promise<string | null> {
    const { data, error } = await getClient().auth.getSession();
    if (error) throw error;
    return data.session?.access_token ?? null;
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const client = getClient();
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    const email = data.user?.email;
    if (!email) throw new Error('An email address is required to verify your password.');

    const { error: signInError } = await client.auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    if (signInError) throw signInError;

    const { error: updateError } = await client.auth.updateUser({ password: newPassword });
    if (updateError) throw updateError;
  },
};
