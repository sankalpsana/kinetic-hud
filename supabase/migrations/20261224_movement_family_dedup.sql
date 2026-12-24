-- LyftAI: Canonical movement_family column + backfill + check constraint for deduplication & slot blueprints

ALTER TABLE public.exercises
  ADD COLUMN IF NOT EXISTS movement_family VARCHAR(40);

UPDATE public.exercises
SET movement_family = CASE
  -- LEGS
  WHEN primary_split = 'LEGS' AND (
    canonical_name ILIKE '%leg curl%'
    OR canonical_name ILIKE '%nordic%'
    OR movement_pattern ILIKE '%knee flexion%'
    OR (primary_muscle ILIKE '%hamstring%' AND canonical_name ILIKE '%curl%')
  ) THEN 'knee_flexion'
  WHEN primary_split = 'LEGS' AND (
    canonical_name ILIKE '%leg extension%'
    OR movement_pattern ILIKE '%knee extension%'
  ) THEN 'knee_extension'
  WHEN primary_split = 'LEGS' AND (
    canonical_name ILIKE '%hip thrust%'
    OR canonical_name ILIKE '%glute bridge%'
    OR movement_pattern ILIKE '%hip thrust%'
  ) THEN 'hip_thrust'
  WHEN primary_split = 'LEGS' AND (
    canonical_name ILIKE '%rdl%'
    OR canonical_name ILIKE '%romanian%'
    OR canonical_name ILIKE '%good morning%'
    OR canonical_name ILIKE '%stiff%'
    OR (movement_pattern ILIKE '%hinge%' AND canonical_name NOT ILIKE '%thrust%' AND canonical_name NOT ILIKE '%bridge%')
  ) THEN 'hip_hinge'
  WHEN primary_split = 'LEGS' AND (
    canonical_name ILIKE '%bulgarian%'
    OR canonical_name ILIKE '%split squat%'
    OR canonical_name ILIKE '%lunge%'
    OR canonical_name ILIKE '%step%'
    OR movement_pattern ILIKE '%lunge%'
  ) THEN 'unilateral_leg'
  WHEN primary_split = 'LEGS' AND (
    canonical_name ILIKE '%adductor%'
    OR primary_muscle ILIKE '%adductor%'
    OR movement_pattern ILIKE '%adduction%'
  ) THEN 'hip_adduction'
  WHEN primary_split = 'LEGS' AND (
    canonical_name ILIKE '%calf%'
    OR primary_muscle ILIKE '%calves%'
    OR movement_pattern ILIKE '%calf%'
    OR movement_pattern ILIKE '%plantar%'
  ) THEN 'calf_raise'
  WHEN primary_split = 'LEGS' AND (
    canonical_name ILIKE '%crunch%'
    OR canonical_name ILIKE '%leg raise%'
    OR canonical_name ILIKE '%ab %'
    OR canonical_name ILIKE '%plank%'
    OR primary_muscle ILIKE '%abs%'
    OR movement_pattern ILIKE '%core%'
  ) THEN 'core'
  WHEN primary_split = 'LEGS' AND (
    canonical_name ILIKE '%squat%'
    OR canonical_name ILIKE '%leg press%'
    OR canonical_name ILIKE '%pendulum%'
    OR movement_pattern ILIKE '%squat%'
  ) THEN 'quad_compound'
  WHEN primary_split = 'LEGS' THEN 'quad_compound'

  -- PUSH
  WHEN primary_split = 'PUSH' AND (
    canonical_name ILIKE '%fly%'
    OR canonical_name ILIKE '%pec deck%'
    OR movement_pattern ILIKE '%fly%'
  ) THEN 'chest_fly'
  WHEN primary_split = 'PUSH' AND (
    canonical_name ILIKE '%lateral raise%'
    OR movement_pattern ILIKE '%lateral raise%'
  ) THEN 'lateral_raise'
  WHEN primary_split = 'PUSH' AND (
    canonical_name ILIKE '%overhead%'
    AND (canonical_name ILIKE '%tricep%' OR canonical_name ILIKE '%extension%' OR primary_muscle ILIKE '%tricep%')
  ) THEN 'triceps_overhead'
  WHEN primary_split = 'PUSH' AND (
    canonical_name ILIKE '%pushdown%'
    OR canonical_name ILIKE '%pressdown%'
    OR movement_pattern ILIKE '%pushdown%'
  ) THEN 'triceps_pushdown'
  WHEN primary_split = 'PUSH' AND (
    primary_muscle ILIKE '%tricep%'
    OR canonical_name ILIKE '%tricep%'
    OR canonical_name ILIKE '%skull%'
  ) THEN 'triceps_overhead'
  WHEN primary_split = 'PUSH' AND (
    (canonical_name ILIKE '%shoulder press%' OR canonical_name ILIKE '%overhead press%' OR canonical_name ILIKE '%military press%' OR movement_pattern ILIKE '%vertical press%')
    AND primary_muscle NOT ILIKE '%chest%'
  ) THEN 'vertical_press'
  WHEN primary_split = 'PUSH' AND (
    canonical_name ILIKE '%incline%'
    OR movement_pattern ILIKE '%incline press%'
  ) THEN 'incline_press'
  WHEN primary_split = 'PUSH' THEN 'flat_press'

  -- PULL
  WHEN primary_split = 'PULL' AND (
    canonical_name ILIKE '%face pull%'
    OR canonical_name ILIKE '%reverse pec%'
    OR canonical_name ILIKE '%rear delt%'
    OR primary_muscle ILIKE '%rear delt%'
    OR movement_pattern ILIKE '%face pull%'
  ) THEN 'rear_delt'
  WHEN primary_split = 'PULL' AND (
    canonical_name ILIKE '%shrug%'
    OR movement_pattern ILIKE '%shrug%'
    OR primary_muscle ILIKE '%trap%'
  ) THEN 'trap_shrug'
  WHEN primary_split = 'PULL' AND canonical_name ILIKE '%hammer%' THEN 'biceps_neutral'
  WHEN primary_split = 'PULL' AND (
    canonical_name ILIKE '%curl%'
    OR primary_muscle ILIKE '%bicep%'
    OR movement_pattern ILIKE '%curl%'
  ) THEN 'biceps_lengthened'
  WHEN primary_split = 'PULL' AND (
    canonical_name ILIKE '%pulldown%'
    OR canonical_name ILIKE '%pull-down%'
    OR canonical_name ILIKE '%pull down%'
    OR canonical_name ILIKE '%pull-up%'
    OR canonical_name ILIKE '%pull up%'
    OR canonical_name ILIKE '%chin%'
    OR movement_pattern ILIKE '%vertical pull%'
  ) THEN 'vertical_pull'
  WHEN primary_split = 'PULL' THEN 'horizontal_row'

  -- Safe fallback
  WHEN canonical_name ILIKE '%crunch%' OR primary_muscle ILIKE '%abs%' THEN 'core'
  ELSE 'horizontal_row'
END
WHERE movement_family IS NULL OR movement_family = '';

ALTER TABLE public.exercises
  ALTER COLUMN movement_family SET DEFAULT 'horizontal_row',
  ALTER COLUMN movement_family SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'exercises_movement_family_check'
  ) THEN
    ALTER TABLE public.exercises
      ADD CONSTRAINT exercises_movement_family_check CHECK (
        movement_family IN (
          'knee_flexion',
          'quad_compound',
          'hip_hinge',
          'hip_thrust',
          'knee_extension',
          'unilateral_leg',
          'calf_raise',
          'hip_adduction',
          'core',
          'incline_press',
          'flat_press',
          'chest_fly',
          'vertical_press',
          'lateral_raise',
          'triceps_overhead',
          'triceps_pushdown',
          'vertical_pull',
          'horizontal_row',
          'biceps_lengthened',
          'biceps_neutral',
          'rear_delt',
          'trap_shrug'
        )
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_exercises_split_family
  ON public.exercises (primary_split, movement_family);
