import * as functions from 'firebase-functions/v1';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

initializeApp();

/**
 * Firebase is the identity provider for BrillPrime.
 * Supabase expects every Firebase ID token to carry role=authenticated.
 * This is a platform access claim, not a BrillPrime business role.
 */
export const assignSupabaseAuthenticatedClaim = functions.auth.user().onCreate(async (user) => {
  await getAuth().setCustomUserClaims(user.uid, {
    ...(user.customClaims ?? {}),
    role: 'authenticated',
  });
});
