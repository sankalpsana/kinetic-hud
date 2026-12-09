-- ============================================================================
-- Kinetic HUD Overhaul: RLS Policy Cleanup & Trigger Function Hardening
-- Run this in Supabase SQL Editor to drop legacy public policies & fix advisor WARNs
-- ============================================================================

DROP POLICY IF EXISTS "Allow public read-write exercise_aliases" ON public.exercise_aliases;
DROP POLICY IF EXISTS "Allow public read-write exercises" ON public.exercises;
DROP POLICY IF EXISTS "Allow public read-write set_logs" ON public.set_logs;
DROP POLICY IF EXISTS "Allow public read-write user_equipment" ON public.user_equipment;
DROP POLICY IF EXISTS "Allow public read-write workout_sessions" ON public.workout_sessions;

CREATE OR REPLACE FUNCTION public.prevent_role_self_escalation()
RETURNS TRIGGER AS $$
BEGIN
    IF current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
       AND COALESCE(current_setting('request.jwt.claim.role', true), '') IS DISTINCT FROM 'service_role' THEN
        IF NEW.role IS DISTINCT FROM OLD.role THEN
            RAISE EXCEPTION 'Only administrators may change user roles';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

ALTER FUNCTION public.handle_new_auth_user() SET search_path = public;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_role_self_escalation() FROM PUBLIC, anon, authenticated;
