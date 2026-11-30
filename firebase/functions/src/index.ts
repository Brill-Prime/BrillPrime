import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { onUserCreated } from 'firebase-functions/v2/identity';

initializeApp();

/**
 * Firebase is the identity provider for BrillPrime.
 * Supabase expects every Firebase ID token to carry role=authenticated.
 * This is a platform access claim, not a BrillPrime business role.
 */
export const assignSupabaseAuthenticatedClaim = onUserCreated(async (event) => {
  const user = event.data;
  if (!user) return;

  await getAuth().setCustomUserClaims(user.uid, {
    ...(user.customClaims ?? {}),
    role: 'authenticated',
  });
});
