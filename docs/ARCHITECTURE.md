# Architecture

## Intended stack
- Expo, React Native, TypeScript and Expo Router.
- Supabase/PostgreSQL for backend services, with migrations and Row Level Security.
- GitHub as source of truth; CI and EAS build/release tooling.

## Boundaries
- Presentation: screens, components, styles and accessibility.
- Application: use cases, orchestration and validation.
- Domain: business rules and types that should not depend on UI.
- Data: repositories, API/client integration and persistence.
- Shared: utilities and cross-cutting configuration.

The scaffold will establish the concrete folder layout. Avoid premature complexity; keep boundaries understandable and testable.