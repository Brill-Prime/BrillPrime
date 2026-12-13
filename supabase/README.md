# Supabase setup and deployment

The app uses only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
Never put a service-role key in the app or a committed file.
After changing either public variable in `.env`, restart the Expo development
server so the new values are included in the JavaScript bundle.

The tracked Edge Functions are `complete-signup`, `create-order`, and
`order-command`. They use server-side Supabase credentials; keep any service-role
key out of the app bundle and source control. The `SUPABASE_*` values must be
available to the deployed functions through the Supabase project environment.

After setting local public app variables in `.env`, link the intended project,
apply the tracked database migrations, and deploy each tracked function:

```powershell
supabase link --project-ref <project-ref>
supabase db push
supabase functions deploy complete-signup
supabase functions deploy create-order
supabase functions deploy order-command
```

Enable the Google, Apple, and Facebook providers in the Supabase Auth dashboard
before using their existing buttons. Add the app's `brillprime://auth/verify-email`
redirect URL (and the provider callback URLs shown by Supabase) to the Auth URL
configuration and each provider console. The app does not deploy or configure
these resources automatically.

The app also depends on the password-recovery redirect configured by the auth
flow (`brillprime://auth/reset-password`). Configure and verify email delivery,
OAuth credentials, redirect allowlists, Realtime publication, and any required
storage bucket policies in the target project. Successful local tests do not
prove that a remote migration or function has been deployed.

See the [feature status inventory](../docs/feature-status.md) for repository
features whose payment, push/email/SMS, KYC/admin, or other service integrations
need additional implementation or external verification.
