# Database Practices

- Introduce schema incrementally using versioned migrations in Git.
- Review migrations before applying them to shared environments.
- Enable and configure Row Level Security for user-accessible tables.
- Test both allowed and denied access paths.
- Never expose Supabase service-role keys or privileged credentials in client code.
- Keep development, preview/staging and production environments separate where practical.
- Do not make untracked shared-schema changes.
- Review indexes, constraints, grants, policies, functions, triggers, views and storage rules as relevant.