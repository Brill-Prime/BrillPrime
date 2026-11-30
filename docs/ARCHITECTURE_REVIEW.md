# Touchline Trolls — Foundation Audit and Technical Blueprint

## Status
This document defines the planned architecture and sequence. It is a blueprint, not a claim that these features are implemented.

## Architecture decisions (provisional, to validate)
- **Client:** Expo, React Native, Expo Router, strict TypeScript. Support Android, iOS and web where practical.
- **Identity:** Firebase Authentication. Firebase UID is canonical.
- **Database:** Supabase PostgreSQL. Firebase-issued JWTs are validated by Supabase; RLS uses `auth.jwt()->>'sub'`.
- **Media:** Supabase Storage with reviewed bucket policies.
- **Trusted operations:** Supabase Edge Functions or bounded trusted services. Never trust client point-awards or privileged actions.
- **Realtime:** selectively use Supabase Realtime, not as a substitute for transactional persistence.
- **Firebase Functions:** retained and evaluated per use case; avoid duplicated business logic across backend providers.
- **State:** local UI state first; add shared state tooling only when complexity justifies it.
- **Validation:** schemas at client and trusted server boundaries.
- **Testing:** unit tests, integration tests for backend policies, end-to-end tests for critical flows.

## Module boundaries
- `app/`: route declarations/layouts; thin route components.
- `src/features/`: feature modules (profile, feed, posts, reactions, competitions, clubs, matchday, notifications, moderation).
- `src/components/`: reusable UI primitives.
- `src/services/`: orchestration and provider adapters.
- `src/lib/`: Firebase, Supabase, environment and platform setup.
- `src/store/`: shared client state only where necessary.
- `src/hooks/`: cross-feature hooks.
- `src/types/`, `src/constants/`, `src/utils/`: shared contracts.
- `supabase/migrations/`: reviewed, ordered schema changes; generated types committed.

## Data domains
Profiles, club affiliations, clubs, posts, media metadata, comments, reactions, reports, blocks, moderation actions, appeals, competition periods, point ledger, standings, fixtures/provider mapping, notifications, administrative permissions and audit records.

## Security requirements
- Enable and test RLS on client-accessible tables and Storage.
- Least privilege; review grants, policies, views, triggers and RPCs.
- Point changes must be trusted, idempotent and auditable.
- Defend against duplicate awards, spam, brigading and manipulation.
- Moderation, reporting, blocking, appeals and score revocation are core requirements.
- Never expose service-role keys or Firebase Admin credentials to client or repository.
- Minimize personal data and document retention/deletion.
- Treat external data and user-generated content as untrusted.

## CI and release gates
- Maintain dependency lockfiles and use reproducible installs once lockfiles are synchronized.
- Build Firebase Functions, run TypeScript, ESLint and Expo Doctor.
- Add tests, migration/RLS validation and export/build checks as features are introduced.
- PR review and CI should gate integration; validated integration changes are promoted to main.
- Configure required branch protection checks where repository settings allow.

## Environment strategy
Separate development, preview and production credentials/configuration. Never use production data for development. Document public variables separately from server secrets. Explicitly select environment-specific Firebase/Supabase projects.

## Roadmap
1. Foundation: identity consistency, CI, environments, architecture, dependency and migration audit.
2. Product/UX planning: requirements, screen inventory, navigation, wireframes, design system, accessibility and acceptance criteria.
3. Identity/profile: auth, profile, club selection, settings and account lifecycle.
4. Community: feed, posts, media, comments, reactions, pagination and abuse controls.
5. Club hubs: affiliation, club content and club feed.
6. Competition: versioned scoring, ledger, idempotent awards, caps, rankings and abuse controls.
7. Matchday: provider/terms evaluation, fixtures, match state, competition windows and stale-data handling.
8. Safety: reports, blocking, review queues, appeals, point revocation and operator workflows.
9. Notifications: preferences, delivery, deep links and opt-out.
10. Beta/release: testing, security, accessibility, performance, privacy, platform builds and support process.

## Scope boundaries
No feature implementation, schema deployment, provider purchase, destructive migration or irreversible identifier change is authorized by this blueprint.
