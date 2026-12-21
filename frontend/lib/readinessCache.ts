'use client';

const READINESS_PREFIX = 'kinetic_hud_readiness:';

export const SPLIT_CYCLE = [
  'PULL_A',
  'PUSH_A',
  'LEGS_A',
  'PULL_B',
  'PUSH_B',
  'LEGS_B',
] as const;

export const SPLIT_LABEL_MAP: Record<string, string> = {
  PULL_A: 'Pull Day A',
  PUSH_A: 'Push Day A',
  LEGS_A: 'Legs Day A',
  PULL_B: 'Pull Day B',
  PUSH_B: 'Push Day B',
  LEGS_B: 'Legs Day B',
};

export interface CachedReadinessRecommendation {
  splitName: string;
  lastSessionInfo: string | null;
  latestSessionId?: string | null;
  updatedAt: number;
}

export function computeNextSplitRecommendation(
  latest?: { id?: string | null; split_type?: string | null; split_name?: string | null } | null
): { splitName: string; lastSessionInfo: string | null; latestSessionId: string | null } {
  if (!latest?.split_type) {
    return {
      splitName: 'Pull Day A',
      lastSessionInfo: null,
      latestSessionId: latest?.id ? String(latest.id) : null,
    };
  }
  const lastType = latest.split_type.toUpperCase();
  const idx = SPLIT_CYCLE.indexOf(lastType as (typeof SPLIT_CYCLE)[number]);
  const nextType = idx !== -1 ? SPLIT_CYCLE[(idx + 1) % SPLIT_CYCLE.length] : 'PULL_A';
  return {
    splitName: SPLIT_LABEL_MAP[nextType] || 'Pull Day A',
    lastSessionInfo: `Last logged: ${latest.split_name || lastType}`,
    latestSessionId: latest.id ? String(latest.id) : null,
  };
}

export function getCachedReadiness(userId: string): CachedReadinessRecommendation | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(`${READINESS_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedReadinessRecommendation>;
    if (!parsed.splitName) return null;
    return {
      splitName: parsed.splitName,
      lastSessionInfo: parsed.lastSessionInfo ?? null,
      latestSessionId: parsed.latestSessionId ?? null,
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

export function setCachedReadiness(
  userId: string,
  payload: Omit<CachedReadinessRecommendation, 'updatedAt'>
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const data: CachedReadinessRecommendation = {
      ...payload,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(`${READINESS_PREFIX}${userId}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function setCachedReadinessFromLatestSession(
  userId: string,
  latest?: { id?: string | null; split_type?: string | null; split_name?: string | null } | null
): { splitName: string; lastSessionInfo: string | null; latestSessionId: string | null } {
  const rec = computeNextSplitRecommendation(latest);
  setCachedReadiness(userId, rec);
  return rec;
}

export function invalidateCachedReadiness(userId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      window.localStorage.removeItem(`${READINESS_PREFIX}${userId}`);
      return;
    }
    for (const k of Object.keys(window.localStorage)) {
      if (k.startsWith(READINESS_PREFIX)) {
        window.localStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage errors
  }
}
