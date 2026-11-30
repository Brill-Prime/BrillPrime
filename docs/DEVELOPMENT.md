# Touchline Trolls Development Guide

## Requirements
- Node.js 22.13 or newer (Node 22 LTS recommended)
- npm and Git
- Expo Go for prototyping; development builds as native requirements arise

## Setup
1. Clone the repository.
2. Install dependencies: `npm install`.
3. Copy `.env.example` to `.env` and configure public Supabase and Firebase app settings.
4. Start Expo: `npm run start`.

## Commands
- `npm run start`: start Expo.
- `npm run android`: Android.
- `npm run ios`: iOS.
- `npm run web`: web.
- `npm run lint`: ESLint.
- `npm run typecheck`: TypeScript.
- `npm run expo:doctor`: project health.
- `npm run check`: lint, typecheck and Expo Doctor.

## Identity integration
Firebase Authentication remains the identity/session provider. The Supabase client obtains the Firebase ID token for requests. Do not use Supabase Auth sign-in/sign-up methods unless the architecture is explicitly reviewed and changed.

Firebase must be configured as a third-party auth provider in Supabase using the intended Firebase project. Trusted custom claims must be assigned server-side. Refresh tokens after claim changes. Keep service-account JSON and private keys out of the app and repository.

## Database
Apply committed migrations in order. Firebase UIDs are text identifiers; RLS uses `auth.jwt()->>'sub'`. Client-side point awarding and privileged moderation must not be trusted.

## Dependencies
Use `npx expo install` for native packages. Check SDK compatibility before upgrades, commit the lockfile and run Expo Doctor.

## Environment and security
Only public client configuration may use `EXPO_PUBLIC_*`. Never include service-role keys, Firebase Admin credentials or other secrets in client code or version control. Keep environments separated as practical.

## CI
GitHub Actions checks TypeScript, ESLint and Expo Doctor on pushes and pull requests to main and preview.

See `MOBILE_BUILDS.md` for native build configuration.
