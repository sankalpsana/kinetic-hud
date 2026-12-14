-- ============================================================================
-- Kinetic HUD: Per-User Exercise Weight Tracker & Hybrid Coach Memory
-- ============================================================================

-- 1. Dedicated per-user exercise weight, PR, and target weight tracker
CREATE TABLE IF NOT EXISTS public.user_exercise_weights (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    exercise_id UUID NOT NULL REFERENCES public.exercises(id) ON DELETE CASCADE,
    last_weight_kg NUMERIC(6,2) NOT NULL DEFAULT 0,
    last_reps INT NOT NULL DEFAULT 0,
    last_rpe NUMERIC(3,1) NOT NULL DEFAULT 8.5,
    best_weight_kg NUMERIC(6,2) NOT NULL DEFAULT 0,
    recommended_weight_kg NUMERIC(6,2),
    last_session_id UUID REFERENCES public.workout_sessions(id) ON DELETE SET NULL,
    last_performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, exercise_id)
);

CREATE INDEX IF NOT EXISTS idx_user_exercise_weights_user_updated
    ON public.user_exercise_weights (user_id, updated_at DESC);

ALTER TABLE public.user_exercise_weights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own exercise weights" ON public.user_exercise_weights;
CREATE POLICY "Users manage own exercise weights"
    ON public.user_exercise_weights
    FOR ALL
    TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

-- Backfill user_exercise_weights from existing set_logs + workout_sessions
INSERT INTO public.user_exercise_weights (
    user_id,
    exercise_id,
    last_weight_kg,
    last_reps,
    last_rpe,
    best_weight_kg,
    recommended_weight_kg,
    last_session_id,
    last_performed_at,
    updated_at
)
WITH agg AS (
    SELECT
        ws.user_id,
        sl.exercise_id,
        MAX(sl.weight_kg) AS best_weight_kg
    FROM public.set_logs sl
    JOIN public.workout_sessions ws ON ws.id = sl.session_id
    WHERE sl.exercise_id IS NOT NULL
      AND sl.weight_kg > 0
      AND EXISTS (SELECT 1 FROM auth.users au WHERE au.id = ws.user_id)
    GROUP BY ws.user_id, sl.exercise_id
),
latest AS (
    SELECT DISTINCT ON (ws.user_id, sl.exercise_id)
        ws.user_id,
        sl.exercise_id,
        sl.weight_kg AS last_weight_kg,
        sl.reps AS last_reps,
        COALESCE(sl.rpe, 8.5) AS last_rpe,
        ws.id AS last_session_id,
        COALESCE(sl.created_at, ws.created_at, NOW()) AS last_performed_at
    FROM public.set_logs sl
    JOIN public.workout_sessions ws ON ws.id = sl.session_id
    WHERE sl.exercise_id IS NOT NULL
      AND sl.weight_kg > 0
      AND EXISTS (SELECT 1 FROM auth.users au WHERE au.id = ws.user_id)
    ORDER BY
        ws.user_id,
        sl.exercise_id,
        COALESCE(sl.created_at, ws.created_at) DESC,
        sl.set_number DESC
)
SELECT
    l.user_id,
    l.exercise_id,
    l.last_weight_kg,
    l.last_reps,
    l.last_rpe,
    a.best_weight_kg,
    l.last_weight_kg,
    l.last_session_id,
    l.last_performed_at,
    NOW()
FROM latest l
JOIN agg a ON a.user_id = l.user_id AND a.exercise_id = l.exercise_id
ON CONFLICT (user_id, exercise_id) DO NOTHING;

-- 2. Extend workout_sessions and user_profiles for qualitative session context & hybrid coach memory
ALTER TABLE public.workout_sessions
    ADD COLUMN IF NOT EXISTS session_notes TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS swaps JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.user_profiles
    ADD COLUMN IF NOT EXISTS coach_memory JSONB NOT NULL DEFAULT '{}'::jsonb;

NOTIFY pgrst, 'reload schema';
