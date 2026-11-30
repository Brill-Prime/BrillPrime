# Android and iOS Build Setup

Touchline Trolls uses Expo prebuild and EAS Build. Native project folders are generated as needed; avoid committing generated folders unless reviewed native customization requires them.

## App identifiers
- Android application ID: `com.touchlinetrolls.app`
- iOS bundle identifier: `com.touchlinetrolls.app`
- Expo URL scheme: `touchlinetrolls://`

These are the new identifiers; confirm store-registration implications before publishing.

## Build profiles
- development: internal development build.
- preview: QA device build.
- production: store-ready build.

## EAS
Existing EAS linkage is preserved pending a separate verification of project ownership and migration implications.

## Firebase native configuration
Firebase JS SDK auth does not require native configuration files solely for email/password auth. Native services may require platform registration later. Never commit service-account credentials.

## Environment variables
Inject public client configuration per EAS environment. Public variables are not secrets. Server credentials must be held in secure secret storage.
