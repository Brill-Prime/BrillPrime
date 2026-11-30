import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth } from '../../../lib/firebase/client';
import { supabase } from '../../../lib/supabase/client';

export type BrillPrimeRole = 'consumer' | 'merchant' | 'driver';

function requireAuth() {
  if (!auth) {
    throw new Error('Firebase is not configured. Add the Firebase EXPO_PUBLIC_* values to your environment.');
  }
  return auth;
}

function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Add the Supabase URL and publishable key to your environment.');
  }
  return supabase;
}

/**
 * Supabase's Firebase third-party integration requires role=authenticated
 * in the Firebase ID token. This check gives a clear error until trusted
 * Firebase Admin provisioning has added the claim to the account.
 */
async function assertSupabaseClaim(user: User) {
  // Refresh so newly assigned custom claims are reflected in the JWT.
  const tokenResult = await user.getIdTokenResult(true);
  if (tokenResult.claims.role !== 'authenticated') {
    throw new Error(
      'Your account has been created, but secure data access is not enabled yet. Please try again after account provisioning.',
    );
  }
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string,
) {
  const credential = await createUserWithEmailAndPassword(requireAuth(), email.trim(), password);
  await updateProfile(credential.user, { displayName: displayName.trim() });
  return credential.user;
}

export async function signInWithEmail(email: string, password: string) {
  const credential = await signInWithEmailAndPassword(requireAuth(), email.trim(), password);
  return credential.user;
}

export async function sendPasswordReset(email: string) {
  await sendPasswordResetEmail(requireAuth(), email.trim());
}

export async function signOutUser() {
  await signOut(requireAuth());
}

export async function syncOwnProfile(user: User) {
  await assertSupabaseClaim(user);
  const client = requireSupabase();
  const { error } = await client.from('profiles').upsert(
    {
      firebase_uid: user.uid,
      display_name: user.displayName,
      phone_e164: user.phoneNumber,
      avatar_url: user.photoURL,
    },
    { onConflict: 'firebase_uid' },
  );

  if (error) throw error;
}

export async function requestRole(role: BrillPrimeRole) {
  const user = requireAuth().currentUser;
  if (!user) throw new Error('You must be signed in to request an app role.');

  await syncOwnProfile(user);
  const client = requireSupabase();
  const { error } = await client.from('role_requests').insert({
    firebase_uid: user.uid,
    requested_role: role,
  });

  if (error) throw error;
}
