ALTER POLICY media_read ON storage.objects
  TO authenticated
  USING (
    bucket_id = 'media'
    AND (
      owner_id = (SELECT auth.uid()::text)
      OR (SELECT public.is_admin())
    )
  );

-- Regression checks execute against the actual installed read policy.
-- Run through the migration tool after installing the policy.
DO $$
DECLARE
  predicate text;
  policy_roles name[];
  result boolean;
  previous_claims text := current_setting('request.jwt.claims', true);
  previous_sub text := current_setting('request.jwt.claim.sub', true);
  caller_id text := '00000000-0000-4000-8000-000000000001';
BEGIN
  SELECT qual, roles INTO predicate, policy_roles
  FROM pg_policies
  WHERE schemaname = 'storage' AND tablename = 'objects'
    AND policyname = 'media_read' AND cmd = 'SELECT';
  IF predicate IS NULL OR policy_roles <> ARRAY['authenticated']::name[] THEN
    RAISE EXCEPTION 'Private media reads must only apply to authenticated callers';
  END IF;

  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', caller_id, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', caller_id, true);
  EXECUTE format('SELECT %s FROM (SELECT $1::text AS bucket_id, $2::text AS owner_id) AS object', predicate)
    INTO result USING 'media', caller_id;
  IF result IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Owners must be able to read their own private media';
  END IF;
  EXECUTE format('SELECT %s FROM (SELECT $1::text AS bucket_id, $2::text AS owner_id) AS object', predicate)
    INTO result USING 'media', '00000000-0000-4000-8000-000000000002';
  IF result IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Unrelated callers must not read private media';
  END IF;
  EXECUTE format('SELECT %s FROM (SELECT $1::text AS bucket_id, $2::text AS owner_id) AS object', predicate)
    INTO result USING 'other-bucket', caller_id;
  IF result IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'The media rule must not grant access to other buckets';
  END IF;

  PERFORM set_config('request.jwt.claims', '{}', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  EXECUTE format('SELECT %s FROM (SELECT $1::text AS bucket_id, $2::text AS owner_id) AS object', predicate)
    INTO result USING 'media', caller_id;
  IF coalesce(result, false) THEN
    RAISE EXCEPTION 'Signed-out callers must not read private media';
  END IF;
  PERFORM set_config('request.jwt.claims', coalesce(previous_claims, ''), true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(previous_sub, ''), true);
END $$;