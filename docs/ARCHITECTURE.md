# BrillPrime Architecture

## Foundation
BrillPrime is a cross-platform application built with Expo, React Native and TypeScript. The repository is the source of truth for application code and database migrations.

## Identity and backend responsibilities
- **Firebase Authentication:** the single identity provider for registration, sign-in, password reset and session management.
- **Supabase PostgreSQL:** application records, relationships, permissions and transactional business data.
- **Supabase Storage:** product media and business/KYC documents, protected by Storage policies.
- **Supabase Realtime:** authorized live order and delivery updates.
- **Supabase Edge Functions:** trusted server-side operations and integrations.
- **Firebase Cloud Messaging:** push notifications (introduced in a later infrastructure stage).
- **Firebase App Check:** additional app-integrity protection (introduced after the basic auth flow is verified).

Firebase UID is the canonical user identifier in application tables and is stored as **text**. Firebase ID tokens are passed to the Supabase client through its `accessToken` callback. The application must not create a second Supabase Auth identity or use Supabase Auth sign-in methods.

Firebase users must receive the custom JWT claim `role: "authenticated"` from trusted Firebase Admin code. Never let the mobile client set this claim. Supabase RLS identifies the user with `auth.jwt()->>'sub'`; do not use `auth.uid()` for Firebase UIDs because Firebase subjects are not UUIDs.

Business roles (consumer, merchant, driver, admin) are application permissions, not Firebase Auth identities. A person may hold multiple roles. Role requests can be submitted by the signed-in user, but role grants and approvals are written only by trusted backend code. Admin must never be self-assigned.

## Application boundaries
- **Routes (app/):** Expo Router route files and layouts only. Keep screens thin.
- **Components (src/components/):** reusable UI not tied to a single feature.
- **Features (src/features/):** feature-owned UI, hooks, types and logic grouped by domain.
- **Services (src/services/):** orchestration between features and external services.
- **Data clients (src/lib/):** infrastructure clients and configuration.
- **Store (src/store/):** shared client state only when needed.
- **Hooks (src/hooks/):** reusable hooks not owned by a feature.
- **Types (src/types/):** shared TypeScript contracts.
- **Constants (src/constants/):** stable app-wide values.
- **Utilities (src/utils/):** pure helper functions.
- **Database (supabase/):** migrations, config and generated database types.

## Commerce and order model
A checkout may contain items from multiple merchants. Persist it as one checkout group with separate merchant-level orders, so each merchant can confirm and fulfil only its own order while the consumer sees one checkout experience. This model will be designed in the commerce schema stage.

## Backend boundary
The app may use the Supabase client for safe client-side operations protected by authentication and Row Level Security. Privileged operations, secrets and sensitive business rules must not live in the client.

## Quality expectations
- Strict TypeScript.
- Small, focused modules.
- Keep UI and business rules separated.
- Every exposed database table must have RLS and reviewed policies.
- Use migrations as the source of schema change history.
- Do not commit secrets or local environment files.
