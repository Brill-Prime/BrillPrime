# Authentication feature

## Boundaries

The Expo Router screens remain at their existing paths and retain their current UI and flow. Authentication policy, session state, and Supabase operations live in `features/auth`; screens use `authService` for network operations and keep presentation, local form state, alerts, and navigation.

| Responsibility | Location |
| --- | --- |
| Role selection, sign-in, signup, email verification, password reset | `app/(auth)/auth/` |
| Supabase Auth, profile reads, and `complete-signup` invocation | `features/auth/authService.ts` |
| Session persistence, auth deep links, profile/role state, sign-out | `features/auth/authStatus.tsx` |
| Role definitions and startup route guard | `features/auth/routeGuard.ts` |
| Form validation, safe error mapping, role recovery | `features/auth/authValidation.ts`, `authErrors.ts`, `authRole.ts` |
| App startup/provider integration | `app/_layout.tsx`, `app/index.tsx` |

## Dependencies and flow

- `lib/supabase.ts` creates the Supabase client from `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`, normalized by `lib/supabaseConfig.ts`. It configures AsyncStorage-backed session persistence and token refresh.
- The client uses Supabase Auth password signup/sign-in, OAuth for Google/Apple/Facebook, password reset, verification resend, session restoration, and deep-link code/OTP exchange. `expo-linking` handles inbound links; `expo-web-browser` runs OAuth in an auth session and returns to the same callback URI.
- Auth profile operations read `public.profiles` (`id`, `role`, `verification_status`). The schema, trigger, RLS, and role/status constraints are defined in `supabase/migrations/20261207000000_auth_profiles.sql`.
- Role assignment for `consumer`, `merchant`, and `driver` invokes the `complete-signup` Edge Function at `supabase/functions/complete-signup/index.ts`. The function validates the signed-in user and sets an initial role; it does not approve merchant or driver verification.
- `AuthStatusProvider` is mounted by the root layout. The root layout and `app/index.tsx` consume auth state and the role guard. `lib/launchStatus.ts` and `lib/onboardingStorage.ts` remain the onboarding dependencies used for initial navigation.
- Screens continue to depend on shared presentation components: `AlertProvider`/`AlertModal`, `EmailIcon`, `LockIcon`, `BackArrowIcon`, `SafeIonicons`, and the bundled social provider images. Global theme/font availability is provided by the app root; the auth screens retain their existing styles.
- OAuth callbacks use the app scheme declared in `app.json` (`brillprime`). The matching redirect pattern must be allow-listed in Supabase Auth URL Configuration, and each provider must be enabled with valid provider credentials and the Supabase callback URL configured at that provider. These dashboard settings are not stored in this repository.

## Separation changes

- Moved the auth-specific role guard, validation, error mapping, role resolver, and session provider from `lib/` into this feature folder.
- Added `authService.ts` as the single boundary between route screens/session state and Supabase Auth, profile queries, and the `complete-signup` function. Added `socialAuth.ts` to run provider sign-in in Expo's redirect-aware browser session for both signup and sign-in.
- Updated only auth route imports/call sites, root auth provider/guard imports, and auth tests. No migration, Edge Function, UI design, onboarding implementation, or other feature was changed.
- Added `__tests__/authService.test.ts` and `__tests__/socialAuth.test.ts` to verify service delegation and the provider/callback URL handoff.

### Files affected

- Added: `features/auth/authService.ts`, `features/auth/socialAuth.ts`, `features/auth/README.md`, `__tests__/authService.test.ts`, and `__tests__/socialAuth.test.ts`.
- Moved from `lib/`: `authErrors.ts`, `authRole.ts`, `authStatus.tsx`, `authValidation.ts`, and `routeGuard.ts`.
- Updated auth routes: `app/(auth)/auth/forgot-password.tsx`, `role-selection.tsx`, `signin.tsx`, `signup.tsx`, and `verify-email.tsx`.
- Updated app integration: `app/_layout.tsx` and `app/index.tsx`.
- Updated existing auth tests: `__tests__/authFlow.test.ts`.
