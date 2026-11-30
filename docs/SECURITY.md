# Security Standards

- Secrets belong in approved secret stores or protected environment configuration, never source control.
- Authorization must be enforced by trusted backend/database logic, not merely UI controls.
- Apply least privilege and verify RLS policies.
- Review dependencies and permissions before adoption.
- Treat identity, payment, delivery, location and role-related data as sensitive.
- Avoid logging credentials, tokens or unnecessary personal data.
- Security-impacting changes require explicit review and appropriate tests.