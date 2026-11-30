# BrillPrime Development Guide

## Requirements

- Node.js 22.13 or newer (Node 22 LTS recommended)
- npm
- Git
- Expo Go for quick prototyping; development builds are recommended as native features are introduced

## Setup

1. Clone the repository.
2. Install dependencies: `npm install`.
3. Copy `.env.example` to `.env` and populate the public Supabase URL and publishable key when integration is ready.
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

## Dependency management

- Use `npx expo install` for Expo and React Native native packages.
- Run `npx expo install --fix` after SDK changes to align compatible versions.
- Run `npx expo-doctor` (via `npm run expo:doctor`) before feature work and before submitting changes.
- Commit `package-lock.json` to keep installs reproducible.
- Do not independently upgrade React Native or Expo SDK packages without checking SDK compatibility.

## Environment and security

- Public client configuration uses `EXPO_PUBLIC_*` variables.
- Only a Supabase publishable/anon key may be included in the mobile/web client.
- Never include Supabase service-role keys, private secrets, or credentials in client code or version control.
- Use separate environment configurations for development, preview, and production as these are established.

## CI

GitHub Actions runs TypeScript, ESLint, and Expo Doctor on pushes and pull requests to `main` and `preview`.
