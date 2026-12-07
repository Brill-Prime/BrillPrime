# Supabase auth setup

The app uses only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
Never put a service-role key in the app or a committed file.
After changing either public variable in `.env`, restart the Expo development
server so the new values are included in the JavaScript bundle.

The `complete-signup` Edge Function reads `SUPABASE_URL`,
`SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` from its server environment.
Supabase provides these project values to deployed Edge Functions by default,
so no `supabase secrets set` command is required for this function. Never add
the service-role key to the app or a committed file.

After setting local public app variables in `.env`, link and deploy manually:

```powershell
supabase link --project-ref <project-ref>
supabase db push
supabase functions deploy complete-signup
```

Enable the Google, Apple, and Facebook providers in the Supabase Auth dashboard
before using their existing buttons. Add the app's `brillprime://auth/verify-email`
redirect URL (and the provider callback URLs shown by Supabase) to the Auth URL
configuration and each provider console. The app does not deploy or configure
these resources automatically.
