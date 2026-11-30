# BrillPrime Agent Instructions

## Mission
Build BrillPrime incrementally as a reliable mobile-first marketplace and logistics platform.

## Before making changes
- Read this file and relevant docs under docs/.
- Inspect existing code, configuration, tests and migrations before proposing edits.
- Report the plan, affected files, dependencies, risks, and verification approach.
- Stay within the approved task. Stop and ask if scope, architecture, or security assumptions must change.
- Do not delete, overwrite, or perform destructive Git, database, account, or infrastructure operations without explicit approval.

## Engineering standards
- TypeScript; Expo and React Native; Expo Router.
- Keep presentation, application/business logic, data access, and shared utilities separated.
- Prefer small, maintainable changes and documented decisions.
- Preserve existing user experience and flows unless explicitly asked to change them.
- Never put credentials, secrets, or service-role keys in source code or client bundles.

## Database and security
- Database changes must use reviewed, versioned migrations.
- RLS and authorization must be explicitly designed and tested.
- Review grants, policies, functions, triggers, views, and storage access when relevant.
- No untracked direct changes to shared database environments.

## Git workflow
- main is stable and release-ready.
- preview is the integration/QA branch.
- Use scoped feature/*, fix/*, or chore/* branches and pull requests into preview.
- Release through a reviewed preview-to-main pull request.
- Do not force-push shared branches.

## Verification and reporting
- Run relevant lint, type checks, tests, build/export, and database checks as applicable.
- Clearly distinguish executed checks from suggested or unavailable checks.
- Definition of done includes scope, tests, security review where relevant, docs, and reviewable commits.