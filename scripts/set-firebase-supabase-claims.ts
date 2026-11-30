import 'dotenv/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!serviceAccountJson) {
  throw new Error('FIREBASE_SERVICE_ACCOUNT is required');
}

const serviceAccount = JSON.parse(serviceAccountJson) as {
  project_id?: string;
  client_email?: string;
  private_key?: string;
};

if (serviceAccount.project_id !== 'brillprimefirebase') {
  throw new Error('The service account must belong to Firebase project brillprimefirebase.');
}

if (!getApps().length) {
  initializeApp({ credential: cert(serviceAccount) });
}

async function main() {
  const auth = getAuth();
  let pageToken: string | undefined;
  let updated = 0;

  do {
    const result = await auth.listUsers(1000, pageToken);
    for (const user of result.users) {
      const claims = user.customClaims ?? {};
      if (claims.role !== 'authenticated') {
        await auth.setCustomUserClaims(user.uid, {
          ...claims,
          role: 'authenticated',
        });
        updated += 1;
      }
    }
    pageToken = result.pageToken;
  } while (pageToken);

  console.log(`Supabase authenticated claim applied to ${updated} existing Firebase users.`);
}

void main().catch((error: unknown) => {
  console.error('Failed to update Firebase claims:', error);
  process.exitCode = 1;
});
