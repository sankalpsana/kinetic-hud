-- ============================================================================
-- Kinetic HUD: Per-User Encrypted Gemini API Key Vault & Body Composition Scans
-- ============================================================================

-- 1. Service-role-only vault for per-user encrypted Gemini API keys (Hybrid BYOK)
CREATE TABLE IF NOT EXISTS public.user_api_keys (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    gemini_api_key_encrypted TEXT NOT NULL,
    key_last4 VARCHAR(4) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_api_keys ENABLE ROW LEVEL SECURITY;
-- Intentionally NO anon/authenticated RLS policies: only backend service_role reads/writes keys.

-- 2. Expand user_profiles with latest synced BIA / DEXA body-composition snapshot
ALTER TABLE public.user_profiles
    ADD COLUMN IF NOT EXISTS smm_kg NUMERIC(5,1),
    ADD COLUMN IF NOT EXISTS fat_mass_kg NUMERIC(5,1),
    ADD COLUMN IF NOT EXISTS bmi NUMERIC(4,1),
    ADD COLUMN IF NOT EXISTS bmr_kcal INT,
    ADD COLUMN IF NOT EXISTS waist_hip_ratio NUMERIC(4,2),
    ADD COLUMN IF NOT EXISTS tbw_liters NUMERIC(5,1),
    ADD COLUMN IF NOT EXISTS ecw_liters NUMERIC(5,1),
    ADD COLUMN IF NOT EXISTS icw_liters NUMERIC(5,1),
    ADD COLUMN IF NOT EXISTS ecw_ratio NUMERIC(4,3),
    ADD COLUMN IF NOT EXISTS target_weight_kg NUMERIC(5,1),
    ADD COLUMN IF NOT EXISTS fat_control_kg NUMERIC(5,1),
    ADD COLUMN IF NOT EXISTS muscle_control_kg NUMERIC(5,1),
    ADD COLUMN IF NOT EXISTS segmental_muscle_kg JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS body_type VARCHAR(50),
    ADD COLUMN IF NOT EXISTS impedance_ohm INT,
    ADD COLUMN IF NOT EXISTS scan_provider VARCHAR(50),
    ADD COLUMN IF NOT EXISTS latest_scan_at TIMESTAMPTZ;

-- 3. Historical body composition check-ins & BIA/DEXA scans
CREATE TABLE IF NOT EXISTS public.body_scans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    measured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    source VARCHAR(40) NOT NULL DEFAULT 'Manual',
    weight_kg NUMERIC(5,1),
    smm_kg NUMERIC(5,1),
    fat_mass_kg NUMERIC(5,1),
    body_fat_pct NUMERIC(4,1),
    bmi NUMERIC(4,1),
    bmr_kcal INT,
    waist_hip_ratio NUMERIC(4,2),
    tbw_liters NUMERIC(5,1),
    ecw_liters NUMERIC(5,1),
    icw_liters NUMERIC(5,1),
    ecw_ratio NUMERIC(4,3),
    target_weight_kg NUMERIC(5,1),
    fat_control_kg NUMERIC(5,1),
    muscle_control_kg NUMERIC(5,1),
    segmental_muscle_kg JSONB NOT NULL DEFAULT '{}'::jsonb,
    body_type VARCHAR(50),
    impedance_ohm INT,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_body_scans_user_measured
    ON public.body_scans (user_id, measured_at DESC);

ALTER TABLE public.body_scans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own body_scans" ON public.body_scans;
CREATE POLICY "Users manage own body_scans"
    ON public.body_scans
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
