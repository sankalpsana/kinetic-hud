-- Security Hardening Migration (2026-12-21)
-- Covers VULNERABILITIES.md items:
--   1. Per-user GIF flag isolation (public.exercise_flags)
--   2. Optional distributed AI rate limiting across Modal replicas (public.ai_rate_limits + RPC)
--   3. RLS tightening on exercises / exercise_aliases and protecting server-managed user_profiles columns

-- ---------------------------------------------------------------------------
-- 1. Per-User Exercise Flag Reports (prevents single athlete from un-verifying global rows)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exercise_flags (
  exercise_id UUID NOT NULL REFERENCES public.exercises(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL DEFAULT 'Visual GIF does not match exercise movement',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (exercise_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_exercise_flags_exercise_id
  ON public.exercise_flags (exercise_id);

ALTER TABLE public.exercise_flags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own exercise flags" ON public.exercise_flags;
CREATE POLICY "Users can view own exercise flags"
  ON public.exercise_flags
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can upsert own exercise flags" ON public.exercise_flags;
CREATE POLICY "Users can upsert own exercise flags"
  ON public.exercise_flags
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own exercise flags" ON public.exercise_flags;
CREATE POLICY "Users can update own exercise flags"
  ON public.exercise_flags
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 2. Distributed AI Rate-Limit Counters (service_role only)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_rate_limits (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL,
  window_type TEXT NOT NULL CHECK (window_type IN ('minute', 'day')),
  window_start TIMESTAMPTZ NOT NULL,
  request_count INT NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, scope, window_type, window_start)
);

ALTER TABLE public.ai_rate_limits ENABLE ROW LEVEL SECURITY;
-- Intentionally NO client policies: accessible only via service_role / SECURITY DEFINER RPC.

CREATE OR REPLACE FUNCTION public.check_ai_rate_limit(
  p_user_id UUID,
  p_scope TEXT,
  p_max_per_minute INT,
  p_max_per_day INT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_min_window TIMESTAMPTZ := date_trunc('minute', now());
  v_day_window TIMESTAMPTZ := date_trunc('day', now());
  v_min_count INT;
  v_day_count INT;
BEGIN
  INSERT INTO public.ai_rate_limits (user_id, scope, window_type, window_start, request_count)
  VALUES (p_user_id, p_scope, 'minute', v_min_window, 1)
  ON CONFLICT (user_id, scope, window_type, window_start)
  DO UPDATE SET request_count = public.ai_rate_limits.request_count + 1
  RETURNING request_count INTO v_min_count;

  INSERT INTO public.ai_rate_limits (user_id, scope, window_type, window_start, request_count)
  VALUES (p_user_id, p_scope, 'day', v_day_window, 1)
  ON CONFLICT (user_id, scope, window_type, window_start)
  DO UPDATE SET request_count = public.ai_rate_limits.request_count + 1
  RETURNING request_count INTO v_day_count;

  -- Prune expired minute buckets lazily
  DELETE FROM public.ai_rate_limits
  WHERE window_type = 'minute' AND window_start < now() - interval '10 minutes';

  IF v_min_count > p_max_per_minute OR v_day_count > p_max_per_day THEN
    RETURN FALSE;
  END IF;
  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.check_ai_rate_limit(UUID, TEXT, INT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.check_ai_rate_limit(UUID, TEXT, INT, INT) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_ai_rate_limit(UUID, TEXT, INT, INT) TO service_role;

-- ---------------------------------------------------------------------------
-- 3. Restrict Global Catalog SELECT to Authenticated Users (drop anon read)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'exercises') THEN
    REVOKE SELECT ON public.exercises FROM anon;
    GRANT SELECT ON public.exercises TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'exercise_aliases') THEN
    REVOKE SELECT ON public.exercise_aliases FROM anon;
    GRANT SELECT ON public.exercise_aliases TO authenticated;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Protect Server-Managed Columns on public.user_profiles Against Direct Client Tampering
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_server_managed_profile_edits()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('role', true) = 'authenticated' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Only administrators may change user roles';
    END IF;
    IF NEW.coach_memory IS DISTINCT FROM OLD.coach_memory THEN
      RAISE EXCEPTION 'coach_memory is managed by the server';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_profiles' AND column_name = 'coach_memory'
  ) THEN
    DROP TRIGGER IF EXISTS trg_prevent_server_managed_profile_edits ON public.user_profiles;
    CREATE TRIGGER trg_prevent_server_managed_profile_edits
      BEFORE UPDATE ON public.user_profiles
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_server_managed_profile_edits();
  END IF;
END $$;
