# Touchline Trolls Database Practices

## Design domains (planning; not yet migrations)
- Profiles: user identity and public profile fields.
- Clubs and user_clubs: club catalogue and supporter affiliation.
- Posts: captions, media metadata and ownership.
- Post reactions and comments: engagement.
- Competitions: daily and matchday competition periods.
- Point transactions: auditable point ledger.
- Club score aggregates: derived daily/competition totals.
- Matches and match events: provider-sourced fixtures/events.
- Reports and moderation actions: safety and accountability.
- Notifications: user-facing updates.

## Practices
- Introduce schemas incrementally using versioned migrations.
- Review migrations before applying them to shared environments.
- Enable and configure RLS on user-accessible tables; test both allowed and denied access paths.
- Store Firebase UIDs as text and authorize against `auth.jwt()->>'sub'`.
- Point-awarding rules must be enforced by trusted backend logic, not client writes.
- Review indexes, constraints, grants, policies, functions, triggers, views and storage rules.
- Use separate development, preview and production environments where practical.
- Never expose service-role keys or privileged credentials in client code.
- Do not treat this planning document as approval to apply schema changes.
