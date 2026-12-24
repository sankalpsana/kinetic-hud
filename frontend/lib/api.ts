import { supabase } from '@/lib/supabase';
import type {
  AdminQueueCounts,
  AdminQueuedExercise,
  BodyCompDraft,
  BodyScan,
  CandidateGifOption,
  CanonicalExerciseOption,
  CoachMemory,
  MachineCandidate,
  PastSession,
  PromptPreviewResponse,
  RoutineGenerateResponse,
  SessionSwapItem,
  SplitPromptRule,
  SummaryData,
  UserEquipment,
  UserProfile,
} from '@/types/workout';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (session?.access_token) {
    headers['Authorization'] = `Bearer ${session.access_token}`;
  }
  return headers;
}

const DIRECT_API_BASE = (process.env.NEXT_PUBLIC_MODAL_API_URL || '').replace(/\/+$/, '');
let directApiDisabled = false;

function resolveApiUrl(path: string): string {
  if (DIRECT_API_BASE && !directApiDisabled && path.startsWith('/api/')) {
    return `${DIRECT_API_BASE}${path}`;
  }
  return path;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  config: { requireDirectForLargeUpload?: boolean } = {}
): Promise<T> {
  const authHeaders = await getAuthHeaders();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (isFormData) {
    delete authHeaders['Content-Type'];
  }
  const mergedHeaders = {
    ...authHeaders,
    ...(options.headers as Record<string, string> | undefined),
  };

  const fetchInit: RequestInit = {
    ...options,
    headers: mergedHeaders,
    cache: 'no-store',
  };

  const targetUrl =
    config.requireDirectForLargeUpload && DIRECT_API_BASE && path.startsWith('/api/')
      ? `${DIRECT_API_BASE}${path}`
      : resolveApiUrl(path);
  let res: Response;
  try {
    res = await fetch(targetUrl, fetchInit);
  } catch (err) {
    if (config.requireDirectForLargeUpload && targetUrl !== path) {
      throw new ApiError(
        'Direct upload to Modal failed. Check CORS/network connectivity for NEXT_PUBLIC_MODAL_API_URL.',
        0
      );
    }
    // If direct Modal URL fails (stale env var, CORS, or network block), fall back to same-origin proxy
    if (targetUrl !== path) {
      directApiDisabled = true;
      res = await fetch(path, fetchInit);
    } else {
      throw err;
    }
  }

  if (!res.ok) {
    let errDetail = `Request failed (${res.status})`;
    try {
      const errJson = await res.json();
      errDetail = errJson.detail || errJson.error || errDetail;
    } catch {
      if (res.status === 413 && targetUrl === path) {
        errDetail =
          "Upload exceeded Vercel's 4.5 MB proxy limit. Configure NEXT_PUBLIC_MODAL_API_URL in Vercel to upload raw PNGs directly to Modal.";
      }
    }
    throw new ApiError(errDetail, res.status);
  }

  return res.json() as Promise<T>;
}

export const api = {
  // Health warmup
  health: async () => {
    const targetUrl = resolveApiUrl('/api/health');
    try {
      const res = await fetch(targetUrl, { cache: 'no-store' });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      if (targetUrl !== '/api/health') {
        directApiDisabled = true;
        try {
          const fallbackRes = await fetch('/api/health', { cache: 'no-store' });
          if (!fallbackRes.ok) return null;
          return await fallbackRes.json();
        } catch {
          return null;
        }
      }
      return null;
    }
  },

  // Athlete Profile, Gemini Key Vault & Body Composition Scans
  getProfile: () => apiRequest<UserProfile>('/api/profile'),
  updateProfile: (payload: Partial<UserProfile>) =>
    apiRequest<UserProfile>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  saveGeminiKey: (apiKey: string) =>
    apiRequest<{ success: boolean; has_gemini_key: boolean; gemini_key_last4: string }>(
      '/api/profile/gemini-key',
      {
        method: 'PUT',
        body: JSON.stringify({ api_key: apiKey }),
      }
    ),
  deleteGeminiKey: () =>
    apiRequest<{ success: boolean; has_gemini_key: boolean; gemini_key_last4: null }>(
      '/api/profile/gemini-key',
      { method: 'DELETE' }
    ),

  clearCoachMemory: (kind: 'soreness' | 'swap' | 'note' | 'all' = 'all', key = '') => {
    const params = new URLSearchParams({ kind });
    if (key) params.set('key', key);
    return apiRequest<{ success: boolean; coach_memory: CoachMemory }>(
      `/api/profile/coach-memory?${params.toString()}`,
      { method: 'DELETE' }
    );
  },
  getBodyScans: (limit = 50) =>
    apiRequest<{ scans: BodyScan[]; total: number }>(`/api/profile/body-scans?limit=${limit}`),
  logBodyScan: (payload: Partial<BodyScan>) =>
    apiRequest<{ success: boolean; scan: BodyScan; profile: UserProfile | null }>(
      '/api/profile/body-scans',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  deleteBodyScan: (scanId: string) =>
    apiRequest<{ success: boolean; deleted_scan_id: string; profile: UserProfile | null }>(
      `/api/profile/body-scans/${scanId}`,
      { method: 'DELETE' }
    ),
  scanBodyCompPhoto: (imageBase64: string, mimeType = 'image/jpeg') =>
    apiRequest<{ success: boolean; extracted: BodyCompDraft }>('/api/profile/scan-body-comp', {
      method: 'POST',
      body: JSON.stringify({ image_base64: imageBase64, mime_type: mimeType }),
    }),

  // Equipment
  getEquipment: () =>
    apiRequest<{
      user_id: string;
      available_count: number;
      excluded_count: number;
      equipment: UserEquipment[];
    }>('/api/equipment'),
  saveEquipmentItem: (item: Partial<UserEquipment> & { equipment_tag: string }) =>
    apiRequest<{ success: boolean; item: UserEquipment }>('/api/equipment', {
      method: 'POST',
      body: JSON.stringify(item),
    }),
  saveEquipmentBatch: (items: UserEquipment[]) =>
    apiRequest<{ success: boolean; count: number }>('/api/equipment', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),
  removeEquipmentItem: (equipmentTag: string) =>
    apiRequest<{ success: boolean; equipment_tag: string; removed: boolean }>(
      `/api/equipment/${encodeURIComponent(equipmentTag)}`,
      { method: 'DELETE' }
    ),
  searchDisambiguateMachine: (query: string) =>
    apiRequest<{ query: string; source: string; candidates: MachineCandidate[] }>(
      '/api/equipment/search-disambiguate',
      {
        method: 'POST',
        body: JSON.stringify({ query }),
      }
    ),

  // Routine & Mediator
  getReadinessBootstrap: () =>
    apiRequest<{
      status: string;
      latest_session: {
        id: string;
        split_type?: string;
        split_name?: string;
        created_at?: string;
      } | null;
      has_gemini_key: boolean;
    }>('/api/readiness/bootstrap'),
  listExercises: () => apiRequest<{ exercises: CanonicalExerciseOption[] }>('/api/exercises'),
  generateRoutine: (payload: {
    time_minutes: number;
    energy_score: number;
    soreness_flags?: string[];
    soreness_text?: string;
    split_name?: string;
    split_type?: string;
  }) =>
    apiRequest<RoutineGenerateResponse>('/api/routine/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  translatePlan: (payload: {
    plan_text: string;
    time_minutes?: number;
    energy_score?: number;
    soreness_text?: string;
  }) =>
    apiRequest<RoutineGenerateResponse>('/api/routine/translate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  matchExercise: (query: string, allow_create = true) =>
    apiRequest<{
      query: string;
      canonical_id: string;
      canonical_name: string;
      source: string;
      latency_ms: number;
      last_weight_kg?: number | null;
      exercise: Record<string, unknown>;
    }>('/api/routine/match', {
      method: 'POST',
      body: JSON.stringify({ query, allow_create }),
    }),
  logRoutine: (payload: {
    split_name: string;
    split_type: string;
    duration_minutes: number;
    energy_score: number;
    soreness_flags: string[];
    coach_rationale?: string | null;
    raw_plan_text?: string | null;
    session_notes?: string;
    swaps?: SessionSwapItem[];
    sets: Array<{
      exercise_id: string;
      set_number: number;
      weight_kg: number;
      reps: number;
      rpe: number;
    }>;
  }) =>
    apiRequest<SummaryData>('/api/routine/log', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  flagExerciseGif: (exerciseId: string, reason?: string) =>
    apiRequest<{ success: boolean }>(`/api/exercises/${exerciseId}/flag`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // Sessions & Sets CRUD
  getSessions: (limit = 10, offset = 0, includeRecap = false) => {
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    if (includeRecap) params.set('include_recap', '1');
    return apiRequest<{
      sessions: PastSession[];
      total: number;
      has_more?: boolean;
      latest_recap?: SummaryData | null;
    }>(`/api/sessions?${params.toString()}`);
  },
  updateSessionFull: (
    sessionId: string,
    payload: {
      split_name?: string;
      duration_minutes?: number;
      energy_score?: number;
      soreness_flags?: string[];
      sets: Array<{
        id?: string;
        exercise_id: string;
        set_number: number;
        weight_kg: number;
        reps: number;
        rpe: number;
      }>;
      deleted_set_ids?: string[];
      deleted_exercise_ids?: string[];
    }
  ) =>
    apiRequest<SummaryData>(`/api/sessions/${sessionId}/full`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateSession: (
    sessionId: string,
    payload: { split_name?: string; duration_minutes?: number; energy_score?: number }
  ) =>
    apiRequest<{ success: boolean }>(`/api/sessions/${sessionId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSession: (sessionId: string) =>
    apiRequest<{ success: boolean }>(`/api/sessions/${sessionId}`, { method: 'DELETE' }),
  addSetToSession: (
    sessionId: string,
    payload: {
      exercise_id: string;
      set_number: number;
      weight_kg: number;
      reps: number;
      rpe: number;
    }
  ) =>
    apiRequest<{ success: boolean }>(`/api/sessions/${sessionId}/sets`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSet: (
    setId: string,
    payload: { weight_kg?: number; reps?: number; rpe?: number; set_number?: number }
  ) =>
    apiRequest<{ success: boolean }>(`/api/sets/${setId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSet: (setId: string) =>
    apiRequest<{ success: boolean }>(`/api/sets/${setId}`, { method: 'DELETE' }),
  deleteSessionExercise: (sessionId: string, exerciseId: string) =>
    apiRequest<{ success: boolean }>(`/api/sessions/${sessionId}/exercises/${exerciseId}`, {
      method: 'DELETE',
    }),
  recalculateSession: (sessionId: string) =>
    apiRequest<SummaryData>(`/api/sessions/${sessionId}/recalculate`, {
      method: 'POST',
    }),

  // Admin / Reviewer Verification Portal
  getReviewQueue: (
    status = 'auto_unverified,flagged',
    missingCustomGif = false,
    hasFlags = false
  ) => {
    const params = new URLSearchParams({ status });
    if (missingCustomGif) params.set('missing_custom_gif', 'true');
    if (hasFlags) params.set('has_flags', 'true');
    return apiRequest<{
      exercises: AdminQueuedExercise[];
      count: number;
      counts: AdminQueueCounts;
    }>(`/api/admin/exercises?${params.toString()}`);
  },
  getSplitPromptRules: () =>
    apiRequest<{ rules: Record<string, SplitPromptRule> }>('/api/admin/prompt-rules'),
  getPromptPreview: (
    exerciseId: string,
    payload: {
      reviewer_notes?: string;
      biomechanical_cue?: string;
      camera_override?: 'auto' | 'front' | 'rear';
    } = {}
  ) =>
    apiRequest<PromptPreviewResponse>(`/api/admin/exercises/${exerciseId}/prompt-preview`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createAdminExercise: (payload: {
    canonical_name: string;
    primary_muscle: string;
    movement_pattern: string;
    equipment_tag: string;
    primary_split: string;
    split_rotation: string;
    biomechanical_cue: string;
    auto_generate_gif: boolean;
  }) =>
    apiRequest<{
      success: boolean;
      exercise: AdminQueuedExercise;
      gif_generation_status?: 'queued' | 'skipped_no_key' | 'disabled';
    }>('/api/admin/exercises', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  uploadExerciseVisual: (exerciseId: string, formData: FormData) =>
    apiRequest<{
      success: boolean;
      gif_url: string;
      poster_image_url: string;
      gif_size_kb: number;
      top_bg_mse?: number | null;
      exercise: AdminQueuedExercise;
    }>(
      `/api/admin/exercises/${exerciseId}/upload-visual`,
      {
        method: 'POST',
        body: formData,
      },
      { requireDirectForLargeUpload: true }
    ),
  regenerateExerciseVisual: (exerciseId: string, reviewer_notes = '') =>
    apiRequest<{
      success: boolean;
      gif_url?: string;
      poster_image_url?: string;
      gif_size_kb?: number;
      top_bg_mse?: number;
      exercise: AdminQueuedExercise;
    }>(`/api/admin/exercises/${exerciseId}/regenerate-visual`, {
      method: 'POST',
      body: JSON.stringify({ reviewer_notes }),
    }),
  searchGifCatalog: (q: string, muscle = '', limit = 12) =>
    apiRequest<{ results: CandidateGifOption[]; count: number }>(
      `/api/admin/catalog-search?q=${encodeURIComponent(q)}&muscle=${encodeURIComponent(muscle)}&limit=${limit}`
    ),
  verifyExercise: (
    exerciseId: string,
    payload: {
      gif_url: string;
      poster_image_url?: string;
      canonical_name?: string;
      primary_muscle?: string;
      equipment_tag?: string;
      biomechanical_cue?: string;
      tempo_recommendation?: string;
      target_muscle_svg_tag?: string;
      resistance_profile?: string;
      stability_tier?: string;
    }
  ) =>
    apiRequest<{ success: boolean; exercise: AdminQueuedExercise }>(
      `/api/admin/exercises/${exerciseId}/verify`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  dismissExerciseFlags: (exerciseId: string) =>
    apiRequest<{ success: boolean; exercise_id: string; exercise: AdminQueuedExercise }>(
      `/api/admin/exercises/${exerciseId}/dismiss-flags`,
      { method: 'POST' }
    ),
  deleteExerciseAlias: (aliasId: string) =>
    apiRequest<{ success: boolean; deleted_alias_id: string }>(`/api/admin/aliases/${aliasId}`, {
      method: 'DELETE',
    }),
  deleteOrMergeExercise: (exerciseId: string, mergeIntoId?: string) =>
    apiRequest<{
      success: boolean;
      deleted_exercise_id: string;
      merged_into_id?: string | null;
      moved_set_logs?: number;
      merged_weight_records?: number;
      alias_added?: string | null;
    }>(
      `/api/admin/exercises/${exerciseId}${mergeIntoId ? `?merge_into_id=${encodeURIComponent(mergeIntoId)}` : ''}`,
      { method: 'DELETE' }
    ),
};
