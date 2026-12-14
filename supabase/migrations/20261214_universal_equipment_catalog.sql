-- ============================================================================
-- Kinetic HUD: Universal Shared Equipment Catalog + Per-User Gym Selection
-- ============================================================================

-- 1. Shared equipment catalog discoverable by all authenticated athletes
CREATE TABLE IF NOT EXISTS public.equipment_catalog (
    equipment_tag VARCHAR(50) PRIMARY KEY,
    category VARCHAR(30) NOT NULL DEFAULT 'machines'
        CHECK (category IN ('free_weights', 'cables', 'machines', 'accessories')),
    display_name VARCHAR(100) NOT NULL,
    image_url TEXT,
    resistance_curve VARCHAR(100),
    common_gym_brands VARCHAR(100),
    fallback_recommendation VARCHAR(100),
    created_by_ai BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    verification_status VARCHAR(20) NOT NULL DEFAULT 'verified'
        CHECK (verification_status IN ('auto_unverified', 'verified', 'flagged')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_equipment_catalog_category
    ON public.equipment_catalog (category, display_name);

ALTER TABLE public.equipment_catalog ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read equipment_catalog" ON public.equipment_catalog;
CREATE POLICY "Authenticated users read equipment_catalog"
    ON public.equipment_catalog
    FOR SELECT
    TO authenticated
    USING (true);

-- 2. Seed canonical starter equipment items
INSERT INTO public.equipment_catalog (
    equipment_tag, category, display_name, image_url,
    resistance_curve, common_gym_brands, fallback_recommendation,
    created_by_ai, verification_status
) VALUES
    ('barbell', 'free_weights', 'Barbell & Plates', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0085.gif', 'Gravity-loaded constant external resistance', 'Rogue / Eleiko / Ivanko', 'Dumbbells / Smith Machine', FALSE, 'verified'),
    ('dumbbells', 'free_weights', 'Dumbbells', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0313.gif', 'Unrestricted multi-planar hypertrophy loading', 'Rogue / Ironmaster / Commercial Dumbbell Rack', 'Cable Machine / Kettlebells', FALSE, 'verified'),
    ('squat_rack', 'free_weights', 'Squat Rack', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0085.gif', 'Peak bottom tension with barbell free-weight bracing', 'Rogue / Sorinex / Matrix Power Rack', 'Hack Squat / Leg Press', FALSE, 'verified'),
    ('adjustable_bench', 'free_weights', 'Bench (Flat / Incline)', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0314.gif', 'Adjustable incline angles for clavicular/sternal bias', 'REP Fitness / Rogue / Life Fitness', 'Floor Press / Stability Ball', FALSE, 'verified'),
    ('preacher_bench', 'free_weights', 'Preacher Curl Bench', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0195.gif', 'Peak tension in lengthened bottom bicep range', 'Cybex / Life Fitness / Hammer Strength', 'Incline DB Curl / Cable Spider Curl', FALSE, 'verified'),
    ('cable_crossover', 'cables', 'Cable Crossover Station', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0178.gif', 'Constant cable tension through full shortened-to-lengthened arc', 'Life Fitness / Prime / Matrix Dual Pulley', 'Resistance Bands / Dumbbell Flyes', FALSE, 'verified'),
    ('lat_pulldown', 'machines', 'Lat Pulldown Station', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/2330.gif', 'Constant vertical pulley tension with thigh stabilization', 'Hammer Strength / Cybex / Life Fitness', 'Pull-Up Bar / Inverted Row', FALSE, 'verified'),
    ('cable_row', 'machines', 'Seated Cable Row', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0214.gif', 'Uniform horizontal cable resistance across scapular protraction/retraction', 'Life Fitness / Matrix / Arsenal', 'Dumbbell Row / Chest-Supported T-Bar', FALSE, 'verified'),
    ('hack_squat', 'machines', 'Hack Squat Machine', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0743.gif', 'Peak knee-flexion quad overload with lumbar support', 'Cybex / Arsenal / Panatta', '45° Leg Press / Belt Squat', FALSE, 'verified'),
    ('leg_press', 'machines', '45° Leg Press', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0739.gif', 'High-stability sled compression sparing spinal axial load', 'Hammer Strength / Cybex / Rogers', 'Bulgarian Split Squat / Goblet Squat', FALSE, 'verified'),
    ('leg_extension_curl', 'machines', 'Leg Curl & Extension', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0585.gif', 'Cam-profiled lengthened-to-shortened quad and hamstring isolation', 'Prime / Atlantis / Life Fitness', 'DB Romanian Deadlift / Nordic Curl', FALSE, 'verified'),
    ('machine', 'machines', 'Selectorized / Pin-Loaded Machines', 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0577.gif', 'Guided fixed-path resistance with pin-loaded progression', 'Matrix / Life Fitness / Technogym', 'Dumbbells / Cable Machine', FALSE, 'verified')
ON CONFLICT (equipment_tag) DO NOTHING;

-- 3. Backfill any existing custom equipment rows from user_equipment without data loss
INSERT INTO public.equipment_catalog (
    equipment_tag, category, display_name, image_url,
    resistance_curve, common_gym_brands, fallback_recommendation,
    created_by_ai, created_by, verification_status
)
SELECT DISTINCT ON (ue.equipment_tag)
    ue.equipment_tag,
    COALESCE(
        NULLIF(ue.category, ''),
        'machines'
    ),
    COALESCE(NULLIF(ue.display_name, ''), initcap(replace(ue.equipment_tag, '_', ' '))),
    ue.image_url,
    ue.resistance_curve,
    ue.common_gym_brands,
    ue.fallback_recommendation,
    FALSE,
    CASE
        WHEN EXISTS (SELECT 1 FROM auth.users au WHERE au.id = ue.user_id) THEN ue.user_id
        ELSE NULL
    END,
    'verified'
FROM public.user_equipment ue
WHERE ue.equipment_tag IS NOT NULL
  AND trim(ue.equipment_tag) <> ''
ORDER BY
    ue.equipment_tag,
    EXISTS (SELECT 1 FROM auth.users au WHERE au.id = ue.user_id) DESC,
    (ue.image_url IS NOT NULL) DESC,
    length(COALESCE(ue.display_name, '')) DESC
ON CONFLICT (equipment_tag) DO NOTHING;

-- 4. Backfill any equipment_tag referenced by canonical exercises
INSERT INTO public.equipment_catalog (
    equipment_tag, category, display_name, fallback_recommendation, created_by_ai, verification_status
)
SELECT DISTINCT
    lower(trim(e.equipment_tag)),
    CASE
        WHEN lower(trim(e.equipment_tag)) IN ('barbell', 'dumbbells', 'squat_rack', 'adjustable_bench', 'preacher_bench') THEN 'free_weights'
        WHEN lower(trim(e.equipment_tag)) LIKE 'cable%' THEN 'cables'
        WHEN lower(trim(e.equipment_tag)) IN ('bodyweight', 'band', 'bands') THEN 'accessories'
        ELSE 'machines'
    END,
    initcap(replace(lower(trim(e.equipment_tag)), '_', ' ')),
    'Dumbbells / Cable Machine Equivalent',
    FALSE,
    'verified'
FROM public.exercises e
WHERE e.equipment_tag IS NOT NULL
  AND trim(e.equipment_tag) <> ''
ON CONFLICT (equipment_tag) DO NOTHING;

-- 5. Migrate user_equipment to slim per-user selection table referencing equipment_catalog
ALTER TABLE public.user_equipment
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE public.user_equipment
SET is_available = TRUE
WHERE is_available IS NULL;

ALTER TABLE public.user_equipment
    ALTER COLUMN is_available SET DEFAULT TRUE,
    ALTER COLUMN is_available SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'user_equipment_equipment_tag_fkey'
          AND conrelid = 'public.user_equipment'::regclass
    ) THEN
        ALTER TABLE public.user_equipment
            ADD CONSTRAINT user_equipment_equipment_tag_fkey
            FOREIGN KEY (equipment_tag)
            REFERENCES public.equipment_catalog(equipment_tag)
            ON UPDATE CASCADE
            ON DELETE CASCADE;
    END IF;
END $$;

ALTER TABLE public.user_equipment
    DROP COLUMN IF EXISTS fallback_recommendation,
    DROP COLUMN IF EXISTS category,
    DROP COLUMN IF EXISTS display_name,
    DROP COLUMN IF EXISTS image_url,
    DROP COLUMN IF EXISTS resistance_curve,
    DROP COLUMN IF EXISTS common_gym_brands;

DROP POLICY IF EXISTS "Users manage own equipment" ON public.user_equipment;
CREATE POLICY "Users manage own equipment"
    ON public.user_equipment
    FOR ALL
    TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

NOTIFY pgrst, 'reload schema';
