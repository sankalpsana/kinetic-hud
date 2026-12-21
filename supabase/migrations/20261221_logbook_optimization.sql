-- Phase 1 & 2 Logbook Latency Optimization
-- 1. Add missing foreign-key indexes on set_logs for fast timeline & progression lookups.
-- 2. Add immutable summary_snapshot JSONB on workout_sessions for zero-write Recap reads
--    (recovery_statuses remain dynamically computed from created_at at read time).

CREATE INDEX IF NOT EXISTS idx_set_logs_session_id
    ON public.set_logs (session_id);

CREATE INDEX IF NOT EXISTS idx_set_logs_exercise_id
    ON public.set_logs (exercise_id);

ALTER TABLE public.workout_sessions
    ADD COLUMN IF NOT EXISTS summary_snapshot JSONB;
