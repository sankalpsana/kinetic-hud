'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { AnimatedModal } from '@/components/layout/MotionPrimitives';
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

  const shouldShowBar =
    Boolean(userId && workout && workout.exercises.length > 0) &&
    pathname !== '/workout' &&
    pathname !== '/login' &&
    pathname !== '/onboarding' &&
    !pathname.startsWith('/admin');

  const currentExNum = workout ? Math.min(workout.currentExIndex + 1, workout.exercises.length) : 0;
  const totalExercises = workout ? workout.exercises.length : 0;
  const completedCount = workout ? workout.completedSets.length : 0;

  const handleConfirmDiscard = () => {
    if (!userId) return;
    clearActiveWorkout(userId);
    setWorkout(null);
    setShowDiscardConfirm(false);
  };

  return (
    <>
      <AnimatePresence>
        {shouldShowBar && workout && (
          <motion.div
            key="active-workout-bar"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
            className="fixed bottom-above-dock left-0 right-0 z-40 max-w-md mx-auto px-page-margin mb-2"
          >
            <div className="bg-surface-container/95 backdrop-blur-xl border border-primary-container/50 kinetic-glow-emerald rounded-lg px-gutter-md py-gutter-sm shadow-[0_6px_24px_rgba(0,0,0,0.6)] flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-sm text-primary">
                    Workout in progress
                  </span>
                  <span className="font-body text-body-sm text-on-surface truncate">
                    {workout.splitName} • {currentExNum}/{totalExercises} ({completedCount} sets)
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-gutter-xs shrink-0">
                <button
                  type="button"
                  onClick={() => router.push('/workout')}
                  className="min-h-[36px] px-gutter-md rounded-md bg-primary-container hover:opacity-90 text-on-primary-container font-label text-label-sm active:scale-95 transition-all duration-state-change"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => setShowDiscardConfirm(true)}
                  className="min-h-[36px] px-gutter-sm rounded-md bg-surface-container-high hover:bg-error-container text-on-surface-variant hover:text-error font-label text-label-sm border border-outline-variant active:scale-95 transition-all duration-state-change"
                >
                  Discard
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatedModal
        isOpen={showDiscardConfirm && Boolean(workout)}
        onClose={() => setShowDiscardConfirm(false)}
        maxWidthClass="max-w-sm"
        zIndexClass="z-[60]"
      >
        {workout && (
          <div className="w-full bg-surface-container border border-outline-variant rounded-lg p-gutter-xl shadow-2xl flex flex-col gap-gutter-lg">
            <div className="flex items-center gap-gutter-md text-tertiary">
              <div className="w-10 h-10 rounded-full bg-tertiary-container/15 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">warning</span>
              </div>
              <div>
                <h3 className="font-headline text-headline-md text-on-surface">Discard active workout?</h3>
                <span className="font-label text-label-sm text-tertiary">
                  Not saved to Logbook yet
                </span>
              </div>
            </div>

            <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">
              Discard <strong className="text-on-surface">{workout.splitName}</strong> ({completedCount} sets logged so far)? This clears your current session.
            </p>

            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                className="flex-1 min-h-[44px] rounded-md bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-label-lg font-label text-on-surface"
              >
                Keep session
              </button>
              <button
                type="button"
                onClick={handleConfirmDiscard}
                className="flex-1 min-h-[44px] rounded-md bg-error-container hover:opacity-90 text-label-lg font-label text-on-error-container"
              >
                Confirm discard
              </button>
            </div>
          </div>
        )}
      </AnimatedModal>
    </>
  );
}
