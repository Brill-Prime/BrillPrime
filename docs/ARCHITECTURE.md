# BrillPrime Architecture

## Foundation
BrillPrime is a cross-platform application built with Expo, React Native and TypeScript. Supabase is the backend platform. The repository is the source of truth for application code and database migrations.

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

## Feature organization
As features grow, organize them by domain inside `src/features/<domain>/`. A feature may contain its own components, hooks, services, types and validation. Promote code to shared folders only when genuinely reusable.

## Routing
Expo Router owns navigation and route discovery. Route files should delegate business logic to feature modules. Use route groups and layouts as the navigation structure grows.

## Backend boundary
The app may use the Supabase client for safe client-side operations protected by authentication and Row Level Security. Privileged operations, secrets and sensitive business rules must not live in the client.

## Quality expectations
- Strict TypeScript.
- Small, focused modules.
- Keep UI and business rules separated.
- Every exposed database table must have RLS and reviewed policies.
- Use migrations as the source of schema change history.
- Do not commit secrets or local environment files.
