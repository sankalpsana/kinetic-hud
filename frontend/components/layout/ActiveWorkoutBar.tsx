'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  clearActiveWorkout,
  getActiveWorkout,
  subscribeActiveWorkout,
  type ActiveWorkoutState,
} from '@/lib/activeWorkout';

export default function ActiveWorkoutBar() {
  const pathname = usePathname();
  const router = useRouter();

  const [userId, setUserId] = useState<string | null>(null);
  const [workout, setWorkout] = useState<ActiveWorkoutState | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState<boolean>(false);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      const uid = session?.user?.id ?? null;
      setUserId(uid);
      setWorkout(getActiveWorkout(uid));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      const uid = nextSession?.user?.id ?? null;
      setUserId(uid);
      setWorkout(getActiveWorkout(uid));
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    const sync = () => setWorkout(getActiveWorkout(userId));
    const raf = requestAnimationFrame(sync);
    const unsub = subscribeActiveWorkout(sync);
    return () => {
      cancelAnimationFrame(raf);
      unsub();
    };
  }, [userId, pathname]);

  if (!userId || !workout || workout.exercises.length === 0) {
    return null;
  }

  if (pathname === '/workout' || pathname === '/login') {
    return null;
  }

  const currentExNum = Math.min(workout.currentExIndex + 1, workout.exercises.length);
  const totalExercises = workout.exercises.length;
  const completedCount = workout.completedSets.length;

  const handleConfirmDiscard = () => {
    clearActiveWorkout(userId);
    setWorkout(null);
    setShowDiscardConfirm(false);
  };

  return (
    <>
      <div className="fixed bottom-above-dock left-0 right-0 z-40 max-w-lg mx-auto px-3 mb-2">
        <div className="bg-[#181f2c]/95 backdrop-blur-xl border border-[#4edea3]/40 rounded-xl px-3 py-2.5 shadow-[0_6px_24px_rgba(0,0,0,0.65)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#4edea3] animate-pulse shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="font-metric text-[9px] text-[#4edea3] uppercase tracking-wider font-bold">
                Workout in Progress
              </span>
              <span className="font-headline text-xs font-semibold text-[#dfe2ef] truncate">
                {workout.splitName} (Ex {currentExNum}/{totalExercises} • {completedCount} sets)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => router.push('/workout')}
              className="px-2.5 py-1.5 rounded-lg bg-[#4edea3] hover:bg-[#10b981] text-[#003824] font-headline text-[11px] font-bold uppercase tracking-wide active:scale-95 transition-all"
            >
              Resume →
            </button>
            <button
              type="button"
              onClick={() => setShowDiscardConfirm(true)}
              className="px-2 py-1.5 rounded-lg bg-[#262a34] hover:bg-[#3d1f24] text-[#bbcabf] hover:text-[#ffb4ab] font-metric text-[10px] font-bold uppercase border border-[#353943] active:scale-95 transition-all"
            >
              Discard
            </button>
          </div>
        </div>
      </div>

      {showDiscardConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 pt-safe pb-safe bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-[#161a26] border border-[#ffb95f]/40 rounded-2xl p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center gap-3 text-[#ffb95f]">
              <div className="w-10 h-10 rounded-full bg-[#ffb95f]/15 flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">warning</span>
              </div>
              <div>
                <h3 className="font-headline text-base font-bold text-[#dfe2ef]">Discard Active Workout?</h3>
                <span className="font-metric text-[11px] text-[#ffb95f] uppercase font-semibold">
                  Unsaved Session Telemetry
                </span>
              </div>
            </div>

            <p className="font-body text-xs text-[#bbcabf] leading-relaxed">
              Discard <strong className="text-[#dfe2ef]">{workout.splitName}</strong> ({completedCount} sets logged so far)? This will clear your active session without saving to Logbook.
            </p>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#242b3d] hover:bg-[#344054] text-xs font-headline font-bold text-[#dfe2ef]"
              >
                Keep Session
              </button>
              <button
                type="button"
                onClick={handleConfirmDiscard}
                className="flex-1 py-2.5 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] text-xs font-headline font-bold text-white shadow-md"
              >
                Confirm Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
