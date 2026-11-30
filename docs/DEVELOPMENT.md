# BrillPrime Development Guide

## Requirements
- Node.js 22.13 or newer (Node 22 LTS recommended)
- npm
- Git
- Expo Go for quick prototyping; development builds are recommended as native features are introduced

## Setup
1. Clone the repository.
2. Install dependencies: `npm install`.
3. Copy `.env.example` to `.env` and populate the Supabase URL, publishable key and Firebase Web App configuration.
4. Start Expo: `npm run start`.

## Commands
- `npm run start`: start Expo.
- `npm run android`: start for Android.
- `npm run ios`: start for iOS.
- `npm run web`: start for web.
- `npm run lint`: run ESLint.
- `npm run typecheck`: run TypeScript.
- `npm run expo:doctor`: check Expo project health.
- `npm run check`: run lint, typecheck, and Expo Doctor.

## Authentication integration
Firebase Authentication is the sole sign-in/session provider. The Supabase client reads the current Firebase ID token for each request. Do not call Supabase Auth sign-in/sign-up/sign-out methods.

In Supabase Dashboard, add the Firebase project under **Authentication → Third-Party Auth → Add provider → Firebase**. Use the exact Firebase Project ID configured in `.env`. Every Firebase user must have the trusted custom claim `role: "authenticated"`; provision it using Firebase Admin SDK in a trusted environment, never in the app. After adding a claim, refresh the ID token before making Supabase requests.

The Firebase Project ID still needs to be confirmed and registered in the new Supabase project before authenticated API requests can succeed. Keep service-account JSON and private keys out of this repository and all Expo environment variables.

## Database
- Apply committed migrations in order.
- Firebase UIDs are text identifiers; RLS uses `auth.jwt()->>'sub'`.
- User-selected roles are requests only. Trusted backend code approves roles and writes `user_roles`.
- Do not expose privileged operations or service-role keys to the client.

## Dependency management
- Use `npx expo install` for Expo and React Native native packages.
- Run `npx expo install --fix` after SDK changes to align compatible versions.
- Run `npx expo-doctor` (via `npm run expo:doctor`) before feature work and before submitting changes.
- Commit `package-lock.json` to keep installs reproducible.
- Do not independently upgrade React Native or Expo SDK packages without checking SDK compatibility.

## Environment and security
- Public client configuration uses `EXPO_PUBLIC_*` variables.
- Only a Supabase publishable key may be included in the mobile/web client.
- Never include Supabase service-role keys, Firebase Admin service-account JSON, private secrets, or credentials in client code or version control.
- Use separate environment configurations for development, preview, and production as these are established.

## CI
GitHub Actions runs TypeScript, ESLint, and Expo Doctor on pushes and pull requests to `main` and `preview`.


## Android and iOS
See [MOBILE_BUILDS.md](./MOBILE_BUILDS.md) for application identifiers, EAS build profiles, native Firebase requirements and first-time build commands.
