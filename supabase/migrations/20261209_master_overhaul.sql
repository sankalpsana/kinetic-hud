-- ============================================================================
-- Kinetic HUD Overhaul: Phase 2.1 Schema Migration & Row-Level Security (RLS)
-- Run in Supabase SQL Editor or via Supabase CLI / MCP
-- ============================================================================

-- 1. Athlete Profiles Table
CREATE TABLE IF NOT EXISTS user_profiles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL DEFAULT 'athlete' CHECK (role IN ('athlete', 'reviewer')),
    display_name VARCHAR(100),
    height_cm NUMERIC(5,1),
    weight_kg NUMERIC(5,1),
    body_fat_pct NUMERIC(4,1),
    age INT,
    sex VARCHAR(20),
    training_goal VARCHAR(50) DEFAULT 'hypertrophy',
    experience_level VARCHAR(30) DEFAULT 'intermediate',
    weekly_days INT DEFAULT 4,
    extra_notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent non-service-role clients from escalating their own role via PostgREST
CREATE OR REPLACE FUNCTION prevent_role_self_escalation()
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

REVOKE ALL ON FUNCTION public.prevent_role_self_escalation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prevent_role_self_escalation ON user_profiles;
CREATE TRIGGER trg_prevent_role_self_escalation
    BEFORE UPDATE ON user_profiles
    FOR EACH ROW
    EXECUTE FUNCTION prevent_role_self_escalation();

-- Auto-create athlete profile row whenever a new auth.users account signs up
CREATE OR REPLACE FUNCTION handle_new_auth_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.user_profiles (user_id, role, display_name)
    VALUES (
        NEW.id,
        'athlete',
        COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1))
    )
    ON CONFLICT (user_id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION handle_new_auth_user();

-- 2. Extend exercises table for AI Synthesis & Visual Verification Pipeline
ALTER TABLE exercises
    ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) NOT NULL DEFAULT 'verified',
    ADD COLUMN IF NOT EXISTS candidate_gifs JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS created_by_ai BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'exercises_verification_status_check'
    ) THEN
        ALTER TABLE exercises
            ADD CONSTRAINT exercises_verification_status_check
            CHECK (verification_status IN ('auto_unverified', 'verified', 'flagged'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_exercises_verification_status
    ON exercises (verification_status);

-- 3. Extend workout_sessions table for Coach Rationale & Raw Plan Storage
ALTER TABLE workout_sessions
    ADD COLUMN IF NOT EXISTS coach_rationale TEXT,
    ADD COLUMN IF NOT EXISTS raw_plan_text TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE set_logs
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_workout_sessions_user_created
    ON workout_sessions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_equipment_user_available
    ON user_equipment (user_id, is_available);

-- 4. Enable Row-Level Security (RLS) Across All User-Scoped Tables
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE workout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE set_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE exercise_aliases ENABLE ROW LEVEL SECURITY;

-- Drop legacy permissive public read-write policies so strict RLS applies
DROP POLICY IF EXISTS "Allow public read-write user_profiles" ON user_profiles;
DROP POLICY IF EXISTS "Allow public read-write user_equipment" ON user_equipment;
DROP POLICY IF EXISTS "Allow public read-write workout_sessions" ON workout_sessions;
DROP POLICY IF EXISTS "Allow public read-write set_logs" ON set_logs;
DROP POLICY IF EXISTS "Allow public read-write exercises" ON exercises;
DROP POLICY IF EXISTS "Allow public read-write exercise_aliases" ON exercise_aliases;

-- user_profiles policies
DROP POLICY IF EXISTS "Users can view own profile" ON user_profiles;
CREATE POLICY "Users can view own profile"
    ON user_profiles FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own profile" ON user_profiles;
CREATE POLICY "Users can insert own profile"
    ON user_profiles FOR INSERT
    WITH CHECK (auth.uid() = user_id AND role = 'athlete');

DROP POLICY IF EXISTS "Users can update own profile" ON user_profiles;
CREATE POLICY "Users can update own profile"
    ON user_profiles FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- user_equipment policies
DROP POLICY IF EXISTS "Users manage own equipment" ON user_equipment;
CREATE POLICY "Users manage own equipment"
    ON user_equipment FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- workout_sessions policies
DROP POLICY IF EXISTS "Users manage own sessions" ON workout_sessions;
CREATE POLICY "Users manage own sessions"
    ON workout_sessions FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- set_logs policies (scoped via parent workout_sessions.user_id)
DROP POLICY IF EXISTS "Users manage own set logs" ON set_logs;
CREATE POLICY "Users manage own set logs"
    ON set_logs FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM workout_sessions ws
            WHERE ws.id = set_logs.session_id
              AND ws.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM workout_sessions ws
            WHERE ws.id = set_logs.session_id
              AND ws.user_id = auth.uid()
        )
    );

-- exercises & exercise_aliases read policies (mutations performed via Modal backend service role)
DROP POLICY IF EXISTS "Authenticated users read exercises" ON exercises;
CREATE POLICY "Authenticated users read exercises"
    ON exercises FOR SELECT
    TO authenticated, anon
    USING (true);

DROP POLICY IF EXISTS "Authenticated users read aliases" ON exercise_aliases;
CREATE POLICY "Authenticated users read aliases"
    ON exercise_aliases FOR SELECT
    TO authenticated, anon
    USING (true);
