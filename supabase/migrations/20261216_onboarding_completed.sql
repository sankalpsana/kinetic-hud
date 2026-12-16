-- Add onboarding_completed flag for new-signup onboarding flow
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE;

-- Mark existing athlete profiles as already onboarded so only new signups trigger onboarding
UPDATE public.user_profiles
SET onboarding_completed = TRUE
WHERE onboarding_completed = FALSE;
