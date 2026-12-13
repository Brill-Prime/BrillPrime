import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization,x-client-info,apikey,content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > maxLength) return null;
  return cleaned;
}

function validDate(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

Deno.serve(async (request) => {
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

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('KYC submit environment is not configured.');
    return jsonResponse({ error: 'Verification service is unavailable.' }, 500);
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
  const userId = userData.user.id;

  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('role, verification_status')
    .eq('id', userId)
    .maybeSingle();
  if (profileError) {
    console.error('Unable to load KYC profile');
    return jsonResponse({ error: 'Unable to load verification data.' }, 500);
  }
  if (!profile || !['merchant', 'driver'].includes(profile.role)) {
    return jsonResponse({ error: 'Only merchant and driver accounts can submit KYC.' }, 403);
  }
  if (profile.verification_status === 'approved') {
    return jsonResponse({ error: 'Your account is already approved.' }, 409);
  }

  const { data: existing, error: existingError } = await adminClient
    .from('kyc_submissions')
    .select('*')
    .eq('user_id', userId)
    .in('status', ['draft', 'rejected', 'submitted', 'under_review'])
    .maybeSingle();
  if (existingError) {
    console.error('Unable to load KYC submission');
    return jsonResponse({ error: 'Unable to load verification data.' }, 500);
  }

  if (existing && ['submitted', 'under_review'].includes(existing.status)) {
    return jsonResponse({ status: existing.status, submissionId: existing.id }, 200);
  }
  if (!existing) {
    return jsonResponse({ error: 'No verification submission exists.' }, 404);
  }
  if (existing.role !== profile.role) {
    return jsonResponse({ error: 'Your account role does not match this submission.' }, 409);
  }
  const requiredText = (value: unknown, maxLength: number) => {
    const cleaned = cleanText(value, maxLength);
    if (!cleaned) throw new Error('A required field is missing or invalid.');
  };

  try {
    requiredText(existing.first_name, 80);
    requiredText(existing.last_name, 80);
    requiredText(existing.address_street, 300);
    requiredText(existing.address_city, 100);
    requiredText(existing.address_state, 100);
    if (!existing.date_of_birth || !validDate(existing.date_of_birth)) {
      throw new Error('Date of birth is missing or invalid.');
    }
    const birth = new Date(`${existing.date_of_birth}T00:00:00Z`);
    const now = new Date();
    let age = now.getUTCFullYear() - birth.getUTCFullYear();
    if (
      now.getUTCMonth() < birth.getUTCMonth()
      || (now.getUTCMonth() === birth.getUTCMonth() && now.getUTCDate() < birth.getUTCDate())
    ) age -= 1;
    if (age < 18) throw new Error('The applicant must be at least 18.');

    if (profile.role === 'merchant') {
      requiredText(existing.business_name, 150);
      requiredText(existing.business_type, 100);
      requiredText(existing.registration_number, 100);
      requiredText(existing.tax_id, 100);
      requiredText(existing.business_address_street, 300);
      requiredText(existing.business_address_city, 100);
      requiredText(existing.business_address_state, 100);
    } else {
      requiredText(existing.license_number, 100);
      requiredText(existing.vehicle_make, 100);
      requiredText(existing.vehicle_model, 100);
      requiredText(existing.vehicle_plate_number, 100);
      requiredText(existing.vehicle_registration_number, 100);
      if (!existing.license_expiry || !validDate(existing.license_expiry)) {
        throw new Error('Licence expiry is missing or invalid.');
      }
      if (new Date(`${existing.license_expiry}T00:00:00Z`) <= now) {
        throw new Error('Licence expiry must be in the future.');
      }
      if (!Number.isInteger(existing.vehicle_year) || existing.vehicle_year < 1900 || existing.vehicle_year > now.getUTCFullYear() + 1) {
        throw new Error('Vehicle year is invalid.');
      }
    }
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : 'Incomplete verification details.' }, 400);
  }

  const requiredTypes = profile.role === 'merchant'
    ? ['identity', 'address', 'business']
    : ['identity', 'address', 'driver_license', 'vehicle_registration'];

  const { data: documents, error: documentsError } = await adminClient
    .from('kyc_documents')
    .select('document_type, front_storage_path, back_storage_path, front_mime_type, back_mime_type, front_file_size, back_file_size')
    .eq('submission_id', existing.id)
    .eq('user_id', userId);
  if (documentsError) {
    console.error('Unable to load KYC documents');
    return jsonResponse({ error: 'Unable to verify submitted documents.' }, 500);
  }

  const allowedMimes = new Set(['image/jpeg', 'image/png', 'application/pdf']);
  for (const type of requiredTypes) {
    const document = documents?.find((item) => item.document_type === type);
    if (!document) {
      return jsonResponse({ error: 'A required document is missing.' }, 400);
    }
    const paths = [document.front_storage_path, document.back_storage_path].filter(Boolean);
    if (!paths.length) {
      return jsonResponse({ error: 'A required document is missing.' }, 400);
    }
    if (document.front_file_size > 5 * 1024 * 1024 || (document.back_file_size ?? 0) > 5 * 1024 * 1024) {
      return jsonResponse({ error: 'A document exceeds the size limit.' }, 400);
    }
    if (!allowedMimes.has(document.front_mime_type) || (document.back_mime_type && !allowedMimes.has(document.back_mime_type))) {
      return jsonResponse({ error: 'A document type is not supported.' }, 400);
    }

    for (const path of paths) {
      if (!path.startsWith(`${userId}/${existing.id}/`) ) {
        return jsonResponse({ error: 'A document storage path is invalid.' }, 400);
      }
      const separator = path.lastIndexOf('/');
      const folder = path.slice(0, separator);
      const filename = path.slice(separator + 1);
      const { data: objects, error: objectError } = await adminClient.storage
        .from('kyc-documents')
        .list(folder, { search: filename });
      const object = objects?.find((item) => item.name === filename);
      if (objectError || !object) {
        return jsonResponse({ error: 'A required document was not found.' }, 400);
      }
    }
  }

  const { data: updated, error: updateError } = await adminClient
    .from('kyc_submissions')
    .update({
      status: 'submitted',
      submitted_at: new Date().toISOString(),
      rejection_reason: null,
      reviewed_at: null,
      reviewed_by: null,
    })
    .eq('id', existing.id)
    .eq('user_id', userId)
    .in('status', ['draft', 'rejected'])
    .select('id, status, submitted_at')
    .maybeSingle();
  if (updateError) {
    console.error('Unable to submit KYC');
    return jsonResponse({ error: 'Unable to submit verification.' }, 500);
  }
  if (!updated) {
    const { data: submitted } = await adminClient
      .from('kyc_submissions')
      .select('id, status, submitted_at')
      .eq('id', existing.id)
      .maybeSingle();
    return jsonResponse(
      submitted ? { status: submitted.status, submissionId: submitted.id } : { error: 'Submission is already in progress.' },
      submitted ? 200 : 409,
    );
  }

  return jsonResponse({ status: updated.status, submissionId: updated.id }, 200);
});
