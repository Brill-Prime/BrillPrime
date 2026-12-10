import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const allowedRoles = ['consumer', 'merchant', 'driver'] as const;
type UserRole = (typeof allowedRoles)[number];

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export async function handleRequest(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Authentication is required.' }, 401);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: 'A valid JSON request body is required.' }, 400);
  }

  const requestedRole =
    typeof payload === 'object' && payload !== null && 'role' in payload
      ? payload.role
      : null;
  if (!allowedRoles.includes(requestedRole as UserRole)) {
    return jsonResponse({ error: 'The requested role is not supported.' }, 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('Required Supabase Edge Function environment is not configured.');
    return jsonResponse({ error: 'Authentication service is unavailable.' }, 500);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return jsonResponse({ error: 'The supplied session is invalid or expired.' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('role, verification_status')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (profileError) {
    console.error('Unable to read signup profile:', profileError.message);
    return jsonResponse({ error: 'Unable to load the signup profile.' }, 500);
  }
  if (!profile) {
    return jsonResponse({ error: 'The signup profile does not exist.' }, 404);
  }

  if (profile.role !== null) {
    return jsonResponse(
      { role: profile.role, verificationStatus: profile.verification_status },
      200,
    );
  }

  const role = requestedRole as UserRole;
  const verificationStatus = role === 'consumer' ? 'not_required' : 'pending';
  // Later KYC work can add a trusted approval path; this endpoint never approves an account.
  const { data: updatedProfile, error: updateError } = await adminClient
    .from('profiles')
    .update({ role, verification_status: verificationStatus })
    .eq('id', userData.user.id)
    .is('role', null)
    .select('role, verification_status')
    .maybeSingle();

  if (updateError) {
    console.error('Unable to assign initial signup role:', updateError.message);
    return jsonResponse({ error: 'Unable to complete signup.' }, 500);
  }
  if (!updatedProfile) {
    const { data: existingProfile, error: existingProfileError } = await adminClient
      .from('profiles')
      .select('role, verification_status')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (existingProfileError) {
      console.error('Unable to verify assigned signup role:', existingProfileError.message);
      return jsonResponse({ error: 'Unable to complete signup.' }, 500);
    }

    if (existingProfile && existingProfile.role !== null) {
      return jsonResponse(
        { role: existingProfile.role, verificationStatus: existingProfile.verification_status },
        200,
      );
    }

    return jsonResponse({ error: 'The signup role was already assigned.' }, 409);
  }

  return jsonResponse(
    { role: updatedProfile.role, verificationStatus: updatedProfile.verification_status },
    200,
  );
}

if (import.meta.main) {
  Deno.serve(handleRequest);
}
