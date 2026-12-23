export const SPLIT_OPTIONS = ['PUSH', 'PULL', 'LEGS'] as const;

export const MUSCLE_OPTIONS = [
  'Chest',
  'Upper Chest',
  'Lats',
  'Upper Back',
  'Traps',
  'Shoulders',
  'Rear Delts',
  'Biceps',
  'Triceps',
  'Quadriceps',
  'Hamstrings',
  'Glutes',
  'Adductors',
  'Calves',
  'Abs',
] as const;

export const EQUIPMENT_OPTIONS = [
  { value: 'machine', label: 'Machine' },
  { value: 'cable', label: 'Cable' },
  { value: 'dumbbell', label: 'Dumbbell' },
  { value: 'barbell', label: 'Barbell' },
  { value: 'hack_squat', label: 'Hack Squat / Pendulum' },
  { value: 'leg_press', label: 'Leg Press' },
  { value: 'leg_extension_curl', label: 'Leg Extension / Curl' },
  { value: 'smith_machine', label: 'Smith Machine' },
  { value: 'bench', label: 'Bench' },
  { value: 'bodyweight', label: 'Bodyweight' },
] as const;

export const PATTERN_OPTIONS = [
  'Squat',
  'Hinge',
  'Horizontal Press',
  'Incline Press',
  'Vertical Press',
  'Vertical Pull',
  'Horizontal Row',
  'Knee Flexion',
  'Knee Extension',
  'Hip Adduction',
  'Isolation Curl',
  'Elbow Extension',
  'Lateral Raise',
  'Rear Delt Fly',
  'Calf Raise',
  'Core Flexion',
] as const;

export const RESISTANCE_PROFILES = ['lengthened', 'even', 'shortened'] as const;
export const STABILITY_TIERS = ['S', 'A', 'B', 'C'] as const;

export function formatEquipmentLabel(tag?: string): string {
  if (!tag) return 'Machine';
  return tag.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getPlainStatusLabel(status: string, flagCount = 0): string {
  if (status === 'flagged' || flagCount > 0) return 'Flagged';
  if (status === 'verified') return 'Verified';
  return 'Needs Review';
}
