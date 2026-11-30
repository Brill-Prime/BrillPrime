# Touchline Trolls Architecture

## Product
Touchline Trolls is a cross-platform football banter community. Supporters choose a club, publish football memes, react and participate in competitions. Competition mechanics must not incentivize harassment, spam or coordinated abuse.

## Foundation
Expo, React Native, Expo Router and TypeScript are the mobile-first foundation. Firebase Authentication remains the identity provider. Supabase provides PostgreSQL, Storage, Realtime and trusted backend operations as configured and reviewed.

## Identity and backend responsibilities
- Firebase Authentication: registration, sign-in, password reset and sessions.
- Supabase PostgreSQL: application data, relationships, authorization and transactional records.
- Supabase Storage: user avatars and post media under reviewed storage policies.
- Supabase Realtime: authorized live feed/competition updates where appropriate.
- Supabase Edge Functions or trusted services: privileged operations, moderation/point rules and external integrations.
- Firebase UID is the canonical user identifier and is stored as text in application tables.
- Firebase ID tokens are supplied to the Supabase client through its access-token integration.
- RLS uses `auth.jwt()->>'sub'` for Firebase subjects; do not assume `auth.uid()` is the Firebase UID.
- Custom JWT claims and privileges must be assigned only by trusted server-side code.

## Application boundaries
- Routes (`app/`): Expo Router files and layouts only; screens remain thin.
- Components (`src/components/`): reusable presentation.
- Features (`src/features/`): feature-owned UI, hooks, types and logic.
- Services (`src/services/`): orchestration and external integrations.
- Data clients (`src/lib/`): infrastructure clients and configuration.
- Store (`src/store/`): shared client state only as needed.
- Hooks (`src/hooks/`): reusable cross-feature hooks.
- Types/constants/utils: shared contracts, stable values and pure utilities.
- Database (`supabase/`): config, migrations and generated types.

## Proposed domains
Profiles and club affiliations; posts and media; reactions and comments; competition periods; auditable points ledger; club score aggregates; match fixtures/events; notifications; reports and moderation actions.

## Backend boundary
Use client operations only where protected by authentication and RLS. Point awards, anti-abuse enforcement, moderation actions and other privileged operations must be server-side. The client must not be trusted to calculate or grant competition scores.

## Quality expectations
Strict TypeScript, focused modules, versioned migrations, reviewed RLS policies, tested authorization, documented decisions, no secrets in source control.
