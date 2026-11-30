# Touchline Trolls Agent Instructions

## Mission
Build Touchline Trolls: a football-focused social platform for playful club banter, memes, reactions and gamified supporter competitions.

## Before making changes
- Read this file and relevant docs under docs/.
- Inspect existing code, configuration, tests and migrations before proposing edits.
- Report plan, affected files, dependencies, risks and verification approach for substantial tasks.
- Stay within approved scope. Stop and ask if architecture, scope or security assumptions must change.
- Do not delete, overwrite or perform destructive Git, database, account or infrastructure operations without explicit approval.

## Product rules
- Banter may target clubs, football performances, tactics and football topics.
- Do not enable targeted harassment, threats, discrimination, tragedy exploitation or personal attacks.
- Moderation, reports, blocking, appeals and point revocation must be considered when implementing community features.
- Avoid engagement mechanics that reward spam, brigading or abuse.

## Engineering standards
- TypeScript; Expo and React Native; Expo Router.
- Separate presentation, application/business logic, data access and shared utilities.
- Prefer small, maintainable changes and documented decisions.
- Preserve established user experience and flows unless explicitly asked to change them.
- Never put credentials, secrets or service-role keys in source code or client bundles.

## Database and security
- Database changes must use reviewed, versioned migrations.
- RLS and authorization must be explicitly designed and tested.
- Review grants, policies, functions, triggers, views and storage access when relevant.
- No untracked direct changes to shared database environments.

## Git workflow
- main is stable and release-ready.
- preview is the integration/QA branch.
- Use scoped feature/*, fix/* or chore/* branches and pull requests into preview.
- Release through a reviewed preview-to-main pull request.
- Do not force-push shared branches.

## Verification and reporting
- Run relevant lint, type checks, tests, build/export and database checks as applicable.
- Clearly distinguish executed checks from suggested or unavailable checks.
- Definition of done includes scope, tests, security review where relevant, docs and reviewable commits.
