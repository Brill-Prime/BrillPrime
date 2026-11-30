# Touchline Trolls Security Standards

- Secrets belong in approved secret stores or protected environment configuration, never source control.
- Authorization must be enforced by trusted backend/database logic, not merely UI controls.
- Apply least privilege and verify RLS.
- Review dependencies and permissions before adoption.
- Protect account, user-generated content and moderation records.
- Avoid logging credentials, tokens or unnecessary personal data.
- Treat external media, user captions and links as untrusted content.
- Report, block, moderation, appeals and anti-abuse controls are part of product safety.
- Do not award points based solely on client-supplied values or untrusted reaction counts.
- Security-impacting changes require explicit review and tests.
