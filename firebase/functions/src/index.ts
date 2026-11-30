import * as functions from 'firebase-functions/v1';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

initializeApp();

/** Assign the platform access claim required by Supabase's Firebase integration. */
export const assignSupabaseAuthenticatedClaim = functions.auth.user().onCreate(async (user) => {
  await getAuth().setCustomUserClaims(user.uid, {
    ...(user.customClaims ?? {}),
    role: 'authenticated',
  });
});