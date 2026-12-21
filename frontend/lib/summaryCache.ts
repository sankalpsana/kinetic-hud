'use client';

import type { PastSession, SummaryData } from '@/types/workout';

const SESSIONS_PREFIX = 'kinetic_hud_sessions_p1:';
const SUMMARY_PREFIX = 'kinetic_hud_last_summary:';
const LEGACY_SUMMARY_KEY = 'last_workout_summary';

export interface CachedSessionsPayload {
  sessions: PastSession[];
  hasMore: boolean;
  updatedAt: number;
}

export function getCachedSessions(userId: string): CachedSessionsPayload | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(`${SESSIONS_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedSessionsPayload>;
    if (!Array.isArray(parsed.sessions)) return null;
    return {
      sessions: parsed.sessions,
      hasMore: Boolean(parsed.hasMore),
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

export function setCachedSessions(
  userId: string,
  payload: { sessions: PastSession[]; hasMore: boolean }
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const data: CachedSessionsPayload = {
      sessions: payload.sessions.slice(0, 10),
      hasMore: payload.hasMore,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(`${SESSIONS_PREFIX}${userId}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function invalidateCachedSessions(userId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      window.localStorage.removeItem(`${SESSIONS_PREFIX}${userId}`);
    } else {
      for (const k of Object.keys(window.localStorage)) {
        if (k.startsWith(SESSIONS_PREFIX)) window.localStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function getCachedSummary(userId: string): SummaryData | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(`${SUMMARY_PREFIX}${userId}`);
    if (!raw) return null;
    return JSON.parse(raw) as SummaryData;
  } catch {
    return null;
  }
}

export function setCachedSummary(userId: string, summary: SummaryData): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(`${SUMMARY_PREFIX}${userId}`, JSON.stringify(summary));
    // Clean legacy unscoped key if present
    window.sessionStorage.removeItem(LEGACY_SUMMARY_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSummaryCache(userId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(LEGACY_SUMMARY_KEY);
    if (userId) {
      window.localStorage.removeItem(`${SESSIONS_PREFIX}${userId}`);
      window.localStorage.removeItem(`${SUMMARY_PREFIX}${userId}`);
      return;
    }
    for (const k of Object.keys(window.localStorage)) {
      if (k.startsWith(SESSIONS_PREFIX) || k.startsWith(SUMMARY_PREFIX)) {
        window.localStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage errors
  }
}
