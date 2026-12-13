# BrillPrime

BrillPrime is an Expo/React Native application backed by Supabase. See the
[feature status inventory](docs/feature-status.md) for a code-based overview of
implemented, partial, missing, and externally configured functionality. It does
not certify that remote Supabase resources or provider dashboards are deployed.

## CI and preview updates

GitHub Actions runs TypeScript, ESLint, Jest unit and component tests, Expo Doctor, iOS/Android exports, dependency auditing, and an iOS Simulator build. CodeQL and Supabase Edge Function checks run as separate workflows. Dependabot checks npm and GitHub Actions dependencies weekly.

The Android EAS preview build requires the `EXPO_TOKEN` repository secret. Expo preview updates are configured in `.eas/workflows/publish-preview-update.yml`; automatic runs require this GitHub repository to be connected to the Expo project.
