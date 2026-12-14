import type { CompletedSet, ExerciseItem, SessionSwapItem } from '@/types/workout';

export interface ActiveWorkoutState {
  splitName: string;
  splitType: string;
  focusSubtitle: string;
  coachRationale: string;
  adjustmentSummary: string;
  rawPlanText: string | null;
  energyScore: number;
  sorenessFlags: string[];
  exercises: ExerciseItem[];
  completedSets: CompletedSet[];
  swaps?: SessionSwapItem[];
  sessionNotes?: string;
  currentExIndex: number;
  currentSetNumber: number;
  stage: 'staging' | 'active';
  sessionStartTime: number;
  restEndTime: number | null;
  restRemainingWhenPaused: number;
}

export const ACTIVE_WORKOUT_EVENT = 'kinetic:active-workout-changed';

export function getActiveWorkoutStorageKey(userId: string): string {
  return `kinetic_hud_active_workout_${userId}`;
}

export function getActiveWorkout(userId?: string | null): ActiveWorkoutState | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = localStorage.getItem(getActiveWorkoutStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveWorkoutState;
    if (!parsed || !Array.isArray(parsed.exercises) || parsed.exercises.length === 0) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveWorkout(userId: string, state: ActiveWorkoutState): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(getActiveWorkoutStorageKey(userId), JSON.stringify(state));
    window.dispatchEvent(new Event(ACTIVE_WORKOUT_EVENT));
  } catch (err) {
    console.warn('Failed to persist active workout:', err);
  }
}

export function clearActiveWorkout(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.removeItem(getActiveWorkoutStorageKey(userId));
    window.dispatchEvent(new Event(ACTIVE_WORKOUT_EVENT));
  } catch (err) {
    console.warn('Failed to clear active workout:', err);
  }
}

export function subscribeActiveWorkout(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onChange = () => listener();
  window.addEventListener(ACTIVE_WORKOUT_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(ACTIVE_WORKOUT_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}
