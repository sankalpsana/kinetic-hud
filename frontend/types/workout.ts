export type EquipmentCategory = 'free_weights' | 'cables' | 'machines' | 'accessories';

export type UserRole = 'athlete' | 'reviewer';

export type VerificationStatus = 'auto_unverified' | 'verified' | 'flagged';

export interface SegmentalMuscleMass {
  left_arm?: number | null;
  right_arm?: number | null;
  trunk?: number | null;
  left_leg?: number | null;
  right_leg?: number | null;
}

export interface UserProfile {
  user_id: string;
  role: UserRole;
  display_name?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  body_fat_pct?: number | null;
  age?: number | null;
  sex?: string | null;
  training_goal?: string | null;
  experience_level?: string | null;
  weekly_days?: number | null;
  extra_notes?: string | null;
  smm_kg?: number | null;
  fat_mass_kg?: number | null;
  bmi?: number | null;
  bmr_kcal?: number | null;
  waist_hip_ratio?: number | null;
  tbw_liters?: number | null;
  ecw_liters?: number | null;
  icw_liters?: number | null;
  ecw_ratio?: number | null;
  target_weight_kg?: number | null;
  fat_control_kg?: number | null;
  muscle_control_kg?: number | null;
  segmental_muscle_kg?: SegmentalMuscleMass | null;
  body_type?: string | null;
  impedance_ohm?: number | null;
  scan_provider?: string | null;
  latest_scan_at?: string | null;
  has_gemini_key?: boolean;
  gemini_key_last4?: string | null;
  onboarding_completed?: boolean;
  coach_memory?: CoachMemory | null;
  created_at?: string;
  updated_at?: string;
}

export interface CoachMemorySorenessTrigger {
  tag: string;
  note: string;
  reported_at: string;
  expires_at: string;
}

export interface CoachMemorySwapPref {
  avoided: string;
  preferred: string;
  count: number;
  last_swapped_at: string;
}

export interface CoachMemoryRecentNote {
  note: string;
  split_type: string;
  logged_at: string;
}

export interface CoachMemory {
  active_soreness_triggers: CoachMemorySorenessTrigger[];
  preferred_swaps: CoachMemorySwapPref[];
  recent_notes: CoachMemoryRecentNote[];
  coach_summary?: string;
}

export interface SessionSwapItem {
  from_name: string;
  to_name: string;
  swapped_at?: string;
}

export interface BodyScan {
  id: string;
  user_id?: string;
  measured_at: string;
  source: string;
  weight_kg?: number | null;
  smm_kg?: number | null;
  fat_mass_kg?: number | null;
  body_fat_pct?: number | null;
  bmi?: number | null;
  bmr_kcal?: number | null;
  waist_hip_ratio?: number | null;
  tbw_liters?: number | null;
  ecw_liters?: number | null;
  icw_liters?: number | null;
  ecw_ratio?: number | null;
  target_weight_kg?: number | null;
  fat_control_kg?: number | null;
  muscle_control_kg?: number | null;
  segmental_muscle_kg?: SegmentalMuscleMass | null;
  body_type?: string | null;
  impedance_ohm?: number | null;
  notes?: string | null;
  created_at?: string;
}

export interface BodyCompDraft {
  source?: string;
  measured_at?: string | null;
  height_cm?: number | null;
  age?: number | null;
  sex?: string | null;
  weight_kg?: number | null;
  smm_kg?: number | null;
  fat_mass_kg?: number | null;
  body_fat_pct?: number | null;
  bmi?: number | null;
  bmr_kcal?: number | null;
  waist_hip_ratio?: number | null;
  tbw_liters?: number | null;
  ecw_liters?: number | null;
  icw_liters?: number | null;
  ecw_ratio?: number | null;
  target_weight_kg?: number | null;
  fat_control_kg?: number | null;
  muscle_control_kg?: number | null;
  segmental_muscle_kg?: SegmentalMuscleMass | null;
  body_type?: string | null;
  impedance_ohm?: number | null;
  notes?: string;
}

export interface UserEquipment {
  user_id?: string;
  equipment_tag: string;
  category: EquipmentCategory;
  display_name: string;
  image_url?: string | null;
  is_available: boolean;
  in_user_gym?: boolean;
  fallback_recommendation?: string | null;
  resistance_curve?: string | null;
  common_gym_brands?: string | null;
  created_by_ai?: boolean;
  verification_status?: VerificationStatus;
}

export interface MachineCandidate {
  id: string;
  display_name: string;
  category: EquipmentCategory;
  image_url: string;
  resistance_curve: string;
  common_gym_brands: string;
  fallback_recommendation?: string;
}

export interface CandidateGifOption {
  asset_id: string;
  name: string;
  body_part?: string;
  target_muscle?: string;
  equipment?: string;
  gif_url: string;
  vision_score?: number;
  vision_reason?: string;
}

export interface ExerciseItem {
  exercise_id: string;
  name: string;
  primary_muscle: string;
  movement_pattern: string;
  movement_family?: string;
  equipment_tag: string;
  joint_stress_flags?: string[];
  gif_url?: string;
  video_url?: string;
  poster_image_url?: string;
  target_muscle_svg_tag?: string;
  tempo_recommendation?: string;
  biomechanical_cue: string;
  primary_split?: string;
  split_rotation?: string;
  target_division?: string;
  resistance_profile?: 'lengthened' | 'shortened' | 'even';
  stability_tier?: 'S' | 'A' | 'B' | 'C';
  sets: number;
  target_reps: string;
  target_weight_kg: number;
  rest_seconds: number;
  substitution_applied?: string | null;
  reasoning?: string | null;
  verification_status?: VerificationStatus;
  created_by_ai?: boolean;
  match_source?: string | null;
}

export interface RoutineGenerateResponse {
  split_type: string;
  split_name: string;
  focus_subtitle: string;
  estimated_duration_min: number;
  energy_score: number;
  energy_mode: string;
  adjustment_summary: string;
  coach_rationale?: string;
  raw_plan_text?: string | null;
  exercises: ExerciseItem[];
}

export interface CompletedSet {
  exercise_id: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  rpe: number;
}

export interface ProgressionVerdict {
  exercise_name: string;
  status: string;
  verdict_badge: string;
  recommendation: string;
}

export interface RecoveryStatus {
  muscle_group: string;
  readiness: string;
  recovery_percent: number;
}

export interface SummaryData {
  session_id?: string;
  split_name: string;
  split_type?: string;
  duration_minutes: number;
  completed_sets: number;
  total_volume_kg?: number;
  progression_verdicts: ProgressionVerdict[];
  recovery_statuses: RecoveryStatus[];
}

export interface SessionSet {
  id?: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  rpe: number;
  is_new?: boolean;
}

export interface SessionExercise {
  exercise_id: string;
  canonical_name: string;
  primary_muscle: string;
  stability_tier?: string;
  resistance_profile?: string;
  gif_url?: string;
  sets: SessionSet[];
}

export interface PastSession {
  id: string;
  user_id: string;
  split_name: string;
  split_type?: string;
  duration_minutes: number;
  energy_score: number;
  soreness_flags: string[];
  total_volume_kg: number;
  coach_rationale?: string | null;
  raw_plan_text?: string | null;
  created_at: string;
  updated_at?: string;
  exercises: SessionExercise[];
  total_sets: number;
}

export interface CanonicalExerciseOption {
  id: string;
  canonical_name: string;
  primary_muscle: string;
  movement_pattern?: string;
  equipment_tag?: string;
  verification_status?: VerificationStatus;
}

export interface AdminFlagReport {
  user_id: string;
  reason: string;
  created_at?: string;
}

export interface AdminAlias {
  id: string;
  alias_name: string;
}

export interface AdminQueueCounts {
  needs_review: number;
  flagged: number;
  needs_custom_gif: number;
  verified: number;
  with_user_flags: number;
  total: number;
}

export interface PromptPreviewResponse {
  exercise_id: string;
  split: string;
  camera_angle: string;
  frame_1_prompt: string;
  frame_2_prompt: string;
}

export interface SplitPromptRule {
  split: string;
  summary: string;
  example_name: string;
  example_muscle: string;
  camera_angle: string;
  frame_1_prompt: string;
  frame_2_prompt: string;
}

export interface AdminQueuedExercise {
  id: string;
  canonical_name: string;
  primary_muscle: string;
  movement_pattern: string;
  movement_family?: string;
  equipment_tag: string;
  primary_split?: string;
  split_rotation?: string;
  biomechanical_cue: string;
  tempo_recommendation?: string;
  target_muscle_svg_tag?: string;
  resistance_profile?: string;
  stability_tier?: string;
  gif_url: string;
  poster_image_url?: string;
  verification_status: VerificationStatus;
  created_by_ai: boolean;
  candidate_gifs: CandidateGifOption[];
  visual_source?: 'custom_3d' | 'external' | 'missing';
  log_count?: number;
  user_count?: number;
  flag_count?: number;
  flag_reports?: AdminFlagReport[];
  aliases?: AdminAlias[];
  gif_generation_status?: 'queued' | 'skipped_no_key' | 'disabled';
}
