-- ============================================================================
-- Kinetic HUD: Track First-Time Starter Equipment Seeding on user_profiles
-- Prevents deleted starter gear from automatically re-seeding on page reload.
-- ============================================================================

ALTER TABLE public.user_profiles
    ADD COLUMN IF NOT EXISTS equipment_initialized BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE public.user_profiles up
SET equipment_initialized = TRUE
WHERE EXISTS (
    SELECT 1
    FROM public.user_equipment ue
    WHERE ue.user_id = up.user_id
);

NOTIFY pgrst, 'reload schema';
