# Development Setup

## Requirements
- Node.js 20.19.4 or newer for the initial Expo SDK 54 scaffold.
- npm, Git and Expo Go or a compatible development build.

> Dependency alignment and installation must be verified locally before the scaffold is treated as build-ready.

## Setup
1. Clone the repository.
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env` and populate Supabase URL and publishable key only when backend integration is being tested.
4. Start the app using `npm run start`.
5. Use `npm run android`, `npm run ios`, or `npm run web` as appropriate.

## Checks
- `npm run lint`
- `npm run typecheck`
- `npm run check`

## Environment variables
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Only publishable/client keys belong in the client app. Never place Supabase secret or service-role keys in Expo public environment variables.

## Troubleshooting
If dependency compatibility errors appear, run Expo dependency validation and use Expo's install tooling to align packages with the selected SDK. Do not independently upgrade React Native or Expo SDK packages without checking the compatibility matrix.
