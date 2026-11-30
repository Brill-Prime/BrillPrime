import 'dotenv/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!serviceAccountJson) {
  throw new Error('FIREBASE_SERVICE_ACCOUNT is required');
}

const parsedServiceAccount: unknown = JSON.parse(serviceAccountJson);
if (
  typeof parsedServiceAccount !== 'object' ||
  parsedServiceAccount === null
) {
  throw new Error('FIREBASE_SERVICE_ACCOUNT must contain a JSON object.');
}

const serviceAccount = parsedServiceAccount as Record<string, unknown>;
const projectId = serviceAccount.project_id;
const clientEmail = serviceAccount.client_email;
const privateKey = serviceAccount.private_key;

if (projectId !== 'brillprimefirebase') {
  throw new Error('The service account must belong to Firebase project brillprimefirebase.');
}

if (
  typeof clientEmail !== 'string' ||
  typeof privateKey !== 'string' ||
  !clientEmail ||
  !privateKey
) {
  throw new Error(
    'FIREBASE_SERVICE_ACCOUNT must include valid client_email and private_key fields.',
  );
}

if (!getApps().length) {
  initializeApp({
    credential: cert({
      projectId: 'brillprimefirebase',
      clientEmail,
      privateKey: privateKey.replace(/\\n/g, '\n'),
    }),
  });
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
