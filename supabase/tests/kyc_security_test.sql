-- Manual or pgTAP-style security cases for the KYC migration.
-- Run in a dedicated Supabase test project with two authenticated users
-- and a consumer user. Replace the UUID literals before use.

begin;

-- 1. Verify consumer cannot insert a submission.
-- set local role authenticated;
-- select set_config('request.jwt.claim.sub', '<consumer-user-id>', true);
-- insert into public.kyc_submissions (user_id, role, status)
-- values ('<consumer-user-id>', 'merchant', 'draft');
-- Expected: policy violation or check violation.

-- 2. Verify user A cannot read user B's submission.
-- set local role authenticated;
-- select set_config('request.jwt.claim.sub', '<user-a-id>', true);
-- select * from public.kyc_submissions where user_id = '<user-b-id>';
-- Expected: zero rows.

-- 3. Verify user A cannot update submission status.
-- set local role authenticated;
-- select set_config('request.jwt.claim.sub', '<user-a-id>', true);
-- update public.kyc_submissions
-- set status = 'approved'
-- where user_id = '<user-a-id>';
-- Expected: zero rows updated or a column permission violation.

-- 4. Verify anon/authenticated cannot execute the review function.
-- set local role anon;
-- select public.review_kyc_submission('<submission-id>', 'approved');
-- Expected: permission denied.

-- set local role authenticated;
-- select public.review_kyc_submission('<submission-id>', 'approved');
-- Expected: permission denied.

-- 5. Service-role approval must update both tables atomically.
-- set local role postgres;
-- select public.review_kyc_submission('<submitted-submission-id>', 'approved');
-- select status, reviewed_at from public.kyc_submissions
-- where id = '<submitted-submission-id>';
-- select verification_status from public.profiles
-- where id = '<merchant-or-driver-id>';
-- Expected: submission status approved and profile verification_status approved.

-- 6. Private storage:
-- - bucket kyc-documents.public must be false
-- - disallowed MIME types and files over 5 MB must fail upload
-- - user A must not receive signed/public access to user B's object

rollback;
