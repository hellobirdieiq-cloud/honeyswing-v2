-- Align the repo definition of public.merge_swing_debug with production.
-- Prod (pg_proc, operator-verified 2026-10-14) qualifies the target table as
-- public.swings; the 20260417055038 baseline dump still has it unqualified,
-- which cannot resolve once T3-25 (20260708160117) pins search_path = ''.
-- On prod this CREATE OR REPLACE is a no-op in effect: same body, same
-- proconfig (search_path=""), not SECURITY DEFINER, grants/owner preserved
-- because CREATE OR REPLACE keeps the existing function OID.
-- Rollback: none needed (restores nothing older; prod already has this body).
CREATE OR REPLACE FUNCTION public.merge_swing_debug(swing_id uuid, patch jsonb)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  update public.swings
     set swing_debug = coalesce(swing_debug, '{}'::jsonb) || patch
   where id = swing_id;
$function$;
