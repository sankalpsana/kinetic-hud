'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import HUDHeader from '@/components/layout/HUDHeader';
import StagingList from '@/components/workout/StagingList';
import ActiveSetHUD from '@/components/workout/ActiveSetHUD';
import SwapExerciseModal from '@/components/workout/SwapExerciseModal';
import ExerciseDetailModal from '@/components/workout/ExerciseDetailModal';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import {
  clearActiveWorkout,
  getActiveWorkout,
  saveActiveWorkout,
} from '@/lib/activeWorkout';
import type { CompletedSet, ExerciseItem } from '@/types/workout';

function WorkoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading } = useSupabaseAuth(true);

  const launchParam = searchParams.get('launch');
  const modeParam = searchParams.get('mode') || 'generate';
  const timeParam = Number(searchParams.get('time')) || 45;
  const energyParam = Number(searchParams.get('energy')) || 4;
  const sorenessParam = (searchParams.get('soreness') || '').split(',').filter(Boolean);
  const sorenessTextParam = searchParams.get('soreness_text') || '';
  const splitParam = searchParams.get('split') || 'Pull Day A';
  const isExplicitLaunch = launchParam === '1' || modeParam === 'translate';

  const [hasSession, setHasSession] = useState<boolean>(false);
  const [stage, setStage] = useState<'staging' | 'active'>('staging');
  const [splitName, setSplitName] = useState<string>(splitParam);
  const [splitType, setSplitType] = useState<string>('PULL_A');
  const [focusSubtitle, setFocusSubtitle] = useState<string>('Scientific Hypertrophy Prescription');
  const [coachRationale, setCoachRationale] = useState<string>('');
  const [adjustmentSummary, setAdjustmentSummary] = useState<string>('');
  const [rawPlanText, setRawPlanText] = useState<string | null>(null);
  const [energyScore, setEnergyScore] = useState<number>(energyParam);
  const [sorenessFlags, setSorenessFlags] = useState<string[]>(
    sorenessTextParam ? [sorenessTextParam] : sorenessParam
  );
  const [exercises, setExercises] = useState<ExerciseItem[]>([]);

  const [currentExIndex, setCurrentExIndex] = useState<number>(0);
  const [currentSetNumber, setCurrentSetNumber] = useState<number>(1);
  const [completedSets, setCompletedSets] = useState<CompletedSet[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [weight, setWeight] = useState<number>(35.0);
  const [reps, setReps] = useState<number>(10);
  const [sessionStartTime, setSessionStartTime] = useState<number>(() => Date.now());
  const [restEndTime, setRestEndTime] = useState<number | null>(null);
  const [restRemainingWhenPaused, setRestRemainingWhenPaused] = useState<number>(120);
  const [restSeconds, setRestSeconds] = useState<number>(120);

  const [showSwapModal, setShowSwapModal] = useState<boolean>(false);
  const [swapTargetIndex, setSwapTargetIndex] = useState<number>(0);
  const [swapQuery, setSwapQuery] = useState<string>('');
  const [swapMatchResult, setSwapMatchResult] = useState<{
    canonical_name: string;
    latency_ms: number;
    source: string;
    exercise: Record<string, unknown>;
  } | null>(null);
  const [isMatching, setIsMatching] = useState<boolean>(false);
  const [detailExercise, setDetailExercise] = useState<ExerciseItem | null>(null);

  const initializedRef = useRef<boolean>(false);
  const lastLoggedKeyRef = useRef<string | null>(null);

  // Entry & Persistence Restoration
  useEffect(() => {
    if (authLoading || !user || initializedRef.current) return;
    initializedRef.current = true;
    const activeUserId = user.id;

    let mounted = true;

    async function initWorkout() {
      // 1. Check explicit launch first
      if (isExplicitLaunch) {
        try {
          const customPlan = sessionStorage.getItem('custom_plan_translate');
          const data =
            modeParam === 'translate' && customPlan
              ? await api.translatePlan({
                  plan_text: customPlan,
                  time_minutes: timeParam,
                  energy_score: energyParam,
                  soreness_text: sorenessTextParam,
                })
              : await api.generateRoutine({
                  time_minutes: timeParam,
                  energy_score: energyParam,
                  soreness_flags: sorenessParam,
                  soreness_text: sorenessTextParam,
                  split_name: splitParam,
                });

          if (!mounted) return;
          if (data.exercises && data.exercises.length > 0) {
            const firstEx = data.exercises[0];
            const flags = sorenessTextParam ? [sorenessTextParam] : sorenessParam;
            const startedAt = Date.now();
            const initialRest = firstEx.rest_seconds || 120;

            saveActiveWorkout(activeUserId, {
              splitName: data.split_name || splitParam,
              splitType: data.split_type || 'PULL_A',
              focusSubtitle: data.focus_subtitle || 'Scientific Hypertrophy Prescription',
              coachRationale: data.coach_rationale || '',
              adjustmentSummary: data.adjustment_summary || '',
              rawPlanText: data.raw_plan_text || null,
              energyScore: energyParam,
              sorenessFlags: flags,
              exercises: data.exercises,
              completedSets: [],
              currentExIndex: 0,
              currentSetNumber: 1,
              stage: 'staging',
              sessionStartTime: startedAt,
              restEndTime: null,
              restRemainingWhenPaused: initialRest,
            });

            setExercises(data.exercises);
            setSplitName(data.split_name || splitParam);
            setSplitType(data.split_type || 'PULL_A');
            setFocusSubtitle(data.focus_subtitle || 'Scientific Hypertrophy Prescription');
            setCoachRationale(data.coach_rationale || '');
            setAdjustmentSummary(data.adjustment_summary || '');
            setRawPlanText(data.raw_plan_text || null);
            setEnergyScore(energyParam);
            setSorenessFlags(flags);
            setCurrentExIndex(0);
            setCurrentSetNumber(1);
            setCompletedSets([]);
            setStage('staging');
            setSessionStartTime(startedAt);
            setRestEndTime(null);
            setRestRemainingWhenPaused(initialRest);
            setRestSeconds(initialRest);
            setWeight(firstEx.target_weight_kg || 35.0);
            setHasSession(true);
            lastLoggedKeyRef.current = null;
            sessionStorage.removeItem('custom_plan_translate');

            // Strip ?launch=1 so refreshing restores from localStorage instead of re-calling Gemini
            router.replace('/workout', { scroll: false });
          } else {
            setHasSession(false);
          }
        } catch (e) {
          console.error('Failed to generate routine:', e);
          if (mounted) {
            setLoadError(e instanceof Error ? e.message : 'Failed to load workout plan');
            setHasSession(false);
          }
        } finally {
          if (mounted) setIsLoading(false);
        }
        return;
      }

      // 2. Otherwise restore existing active/staged session (zero API calls)
      await Promise.resolve();
      const stored = getActiveWorkout(activeUserId);
      if (!mounted) return;

      if (stored && stored.exercises.length > 0) {
        const idx = Math.min(stored.currentExIndex || 0, stored.exercises.length - 1);
        const curEx = stored.exercises[idx];
        const liveRest =
          stored.restEndTime && stored.restEndTime > Date.now()
            ? Math.max(0, Math.ceil((stored.restEndTime - Date.now()) / 1000))
            : stored.restRemainingWhenPaused ?? (curEx?.rest_seconds || 120);

        setExercises(stored.exercises);
        setSplitName(stored.splitName);
        setSplitType(stored.splitType);
        setFocusSubtitle(stored.focusSubtitle);
        setCoachRationale(stored.coachRationale);
        setAdjustmentSummary(stored.adjustmentSummary);
        setRawPlanText(stored.rawPlanText);
        setEnergyScore(stored.energyScore || 4);
        setSorenessFlags(stored.sorenessFlags || []);
        setCompletedSets(stored.completedSets || []);
        setCurrentExIndex(idx);
        setCurrentSetNumber(stored.currentSetNumber || 1);
        setStage(stored.stage || 'staging');
        setSessionStartTime(stored.sessionStartTime || Date.now());
        setRestEndTime(stored.restEndTime && stored.restEndTime > Date.now() ? stored.restEndTime : null);
        setRestRemainingWhenPaused(liveRest);
        setRestSeconds(liveRest);
        setWeight(curEx?.target_weight_kg || 35.0);
        setHasSession(true);
      } else {
        setHasSession(false);
      }

      setIsLoading(false);
    }

    initWorkout();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user]);

  // Persist every state change back to activeWorkout store
  useEffect(() => {
    if (!user?.id || !hasSession || exercises.length === 0) return;
    saveActiveWorkout(user.id, {
      splitName,
      splitType,
      focusSubtitle,
      coachRationale,
      adjustmentSummary,
      rawPlanText,
      energyScore,
      sorenessFlags,
      exercises,
      completedSets,
      currentExIndex,
      currentSetNumber,
      stage,
      sessionStartTime,
      restEndTime,
      restRemainingWhenPaused,
    });
  }, [
    user?.id,
    hasSession,
    splitName,
    splitType,
    focusSubtitle,
    coachRationale,
    adjustmentSummary,
    rawPlanText,
    energyScore,
    sorenessFlags,
    exercises,
    completedSets,
    currentExIndex,
    currentSetNumber,
    stage,
    sessionStartTime,
    restEndTime,
    restRemainingWhenPaused,
  ]);

  // Timestamp-accurate rest timer countdown across tab switches
  const isTimerRunning = restEndTime !== null;

  useEffect(() => {
    if (!restEndTime) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((restEndTime - Date.now()) / 1000));
      setRestSeconds(remaining);
      if (remaining <= 0) {
        setRestEndTime(null);
        setRestRemainingWhenPaused(0);
      }
    };
    const raf = requestAnimationFrame(tick);
    const interval = setInterval(tick, 500);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(interval);
    };
  }, [restEndTime]);

  const currentExercise: ExerciseItem = exercises[currentExIndex] || {
    exercise_id: 'default',
    name: 'Chest-Supported Row',
    primary_muscle: 'Upper Back / Lats',
    movement_pattern: 'Horizontal Pull',
    equipment_tag: 'cable_row',
    biomechanical_cue: 'Pull elbows back toward hips with chest firmly braced against pad.',
    sets: 3,
    target_reps: '8–10',
    target_weight_kg: 35.0,
    rest_seconds: 120,
    resistance_profile: 'lengthened',
    stability_tier: 'S',
    target_division: 'lats',
  };

  const moveExercise = (index: number, direction: 'up' | 'down') => {
    setExercises((prev) => {
      const copy = [...prev];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= copy.length) return prev;
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
  };

  const handleToggleTimer = () => {
    if (restEndTime && restEndTime > Date.now()) {
      const rem = Math.max(0, Math.ceil((restEndTime - Date.now()) / 1000));
      setRestEndTime(null);
      setRestRemainingWhenPaused(rem);
      setRestSeconds(rem);
    } else {
      const startFrom = restSeconds > 0 ? restSeconds : currentExercise.rest_seconds || 120;
      setRestEndTime(Date.now() + startFrom * 1000);
      setRestRemainingWhenPaused(startFrom);
      setRestSeconds(startFrom);
    }
  };

  const handleAddRestTime = (sec: number) => {
    if (restEndTime && restEndTime > Date.now()) {
      const nextEnd = restEndTime + sec * 1000;
      setRestEndTime(nextEnd);
      setRestSeconds(Math.max(0, Math.ceil((nextEnd - Date.now()) / 1000)));
    } else {
      const next = restSeconds + sec;
      setRestRemainingWhenPaused(next);
      setRestSeconds(next);
    }
  };

  const handleResetTimer = () => {
    const def = currentExercise.rest_seconds || 120;
    setRestEndTime(null);
    setRestRemainingWhenPaused(def);
    setRestSeconds(def);
  };

  const handleLogSet = () => {
    const targetSets = currentExercise.sets || 3;
    const existingForExercise = completedSets.filter(
      (s) => s.exercise_id === currentExercise.exercise_id
    );
    const logKey = `${currentExIndex}:${currentExercise.exercise_id}:${currentSetNumber}`;

    if (
      currentSetNumber > targetSets ||
      existingForExercise.length >= targetSets ||
      existingForExercise.some((s) => s.set_number === currentSetNumber) ||
      lastLoggedKeyRef.current === logKey
    ) {
      return;
    }
    lastLoggedKeyRef.current = logKey;

    const newLog: CompletedSet = {
      exercise_id: currentExercise.exercise_id,
      set_number: currentSetNumber,
      weight_kg: weight,
      reps,
      rpe: 8.5,
    };
    setCompletedSets((prev) => {
      const prevForEx = prev.filter((s) => s.exercise_id === currentExercise.exercise_id);
      if (
        prevForEx.length >= targetSets ||
        prevForEx.some((s) => s.set_number === currentSetNumber)
      ) {
        return prev;
      }
      return [...prev, newLog];
    });

    const defRest = currentExercise.rest_seconds || 120;
    setRestEndTime(null);

    if (currentSetNumber < targetSets) {
      setCurrentSetNumber((prev) => prev + 1);
      setRestRemainingWhenPaused(defRest);
      setRestSeconds(defRest);
    } else if (currentExIndex < exercises.length - 1) {
      const nextIdx = currentExIndex + 1;
      const nextEx = exercises[nextIdx];
      const nextRest = nextEx.rest_seconds || 120;
      const existingNextCount = completedSets.filter(
        (s) => s.exercise_id === nextEx.exercise_id
      ).length;
      setCurrentExIndex(nextIdx);
      setCurrentSetNumber(existingNextCount + 1);
      setWeight(nextEx.target_weight_kg);
      setRestRemainingWhenPaused(nextRest);
      setRestSeconds(nextRest);
    } else {
      setCurrentSetNumber(targetSets + 1);
      setRestRemainingWhenPaused(defRest);
      setRestSeconds(defRest);
    }
  };

  const handleSearchSwap = async () => {
    if (!swapQuery.trim()) return;
    setIsMatching(true);
    try {
      const data = await api.matchExercise(swapQuery, true);
      setSwapMatchResult(data);
    } catch (e) {
      console.error('Swap search failed:', e);
    } finally {
      setIsMatching(false);
    }
  };

  const handleApplySwap = () => {
    if (!swapMatchResult?.canonical_name) return;
    setExercises((prev) => {
      const updated = [...prev];
      const target = updated[swapTargetIndex];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const matchEx = (swapMatchResult.exercise || {}) as any;
      if (target) {
        updated[swapTargetIndex] = {
          ...target,
          exercise_id: matchEx.id || matchEx.exercise_id || target.exercise_id,
          name: swapMatchResult.canonical_name,
          primary_muscle: matchEx.primary_muscle || target.primary_muscle,
          movement_pattern: matchEx.movement_pattern || target.movement_pattern,
          equipment_tag: matchEx.equipment_tag || target.equipment_tag,
          joint_stress_flags: matchEx.joint_stress_flags || target.joint_stress_flags,
          video_url: matchEx.video_url || matchEx.gif_url || '',
          gif_url: matchEx.gif_url || '',
          poster_image_url: matchEx.poster_image_url || matchEx.gif_url || '',
          target_muscle_svg_tag: matchEx.target_muscle_svg_tag || target.target_muscle_svg_tag,
          tempo_recommendation: matchEx.tempo_recommendation || target.tempo_recommendation,
          biomechanical_cue: matchEx.biomechanical_cue || target.biomechanical_cue,
          target_division: matchEx.target_division || target.target_division,
          resistance_profile: matchEx.resistance_profile || target.resistance_profile,
          stability_tier: matchEx.stability_tier || target.stability_tier,
          verification_status: matchEx.verification_status || 'verified',
          created_by_ai: Boolean(matchEx.created_by_ai),
          substitution_applied: `Match-or-Create via ${swapMatchResult.source} (${swapMatchResult.latency_ms}ms)`,
        };
      }
      return updated;
    });
    setShowSwapModal(false);
    setSwapQuery('');
    setSwapMatchResult(null);
  };

  const handleFinishSession = async () => {
    setIsSaving(true);
    setSaveError(null);
    const elapsedMinutes = Math.max(1, Math.round((Date.now() - sessionStartTime) / 60000));
    const setsToLog =
      completedSets.length > 0
        ? completedSets
        : [
            {
              exercise_id: currentExercise.exercise_id,
              set_number: 1,
              weight_kg: weight,
              reps,
              rpe: 8.5,
            },
          ];

    try {
      const data = await api.logRoutine({
        split_name: splitName,
        split_type: splitType,
        duration_minutes: elapsedMinutes,
        energy_score: energyScore,
        soreness_flags: sorenessFlags,
        coach_rationale: coachRationale || null,
        raw_plan_text: rawPlanText,
        sets: setsToLog,
      });
      sessionStorage.setItem('last_workout_summary', JSON.stringify(data));
      if (user?.id) {
        clearActiveWorkout(user.id);
      }
      router.push('/summary?completed=1');
    } catch (e) {
      console.warn('Logging session error:', e);
      setSaveError(
        e instanceof Error
          ? `${e.message}. Your sets remain saved locally—please retry.`
          : 'Could not save workout. Your sets remain saved locally—please retry.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const currentExerciseSets = completedSets.filter(
    (s) => s.exercise_id === currentExercise.exercise_id
  );

  return (
    <>
      <HUDHeader title={hasSession ? (stage === 'staging' ? 'Routine Staging' : 'Workout Cockpit') : 'Workout'} />

      <main
        className={`flex flex-col relative w-full pt-hud px-4 max-w-lg mx-auto ${
          hasSession && stage === 'active' ? 'pb-hud' : 'pb-hud-sticky'
        }`}
      >
        {authLoading || isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className="w-8 h-8 border-2 border-[#4edea3] border-t-transparent rounded-full animate-spin" />
            <span className="font-metric text-xs text-[#86948a] tracking-wider uppercase text-center">
              {modeParam === 'translate'
                ? 'Translating Plan via Match-or-Create & Vision AI...'
                : isExplicitLaunch
                ? 'Coach AI Assembling Personalized Routine...'
                : 'Restoring Active Session...'}
            </span>
          </div>
        ) : !hasSession || exercises.length === 0 ? (
          /* Empty State when navigated directly with no active/staged workout */
          <div className="mt-8 bg-[#181b25] border border-[#2b3548] rounded-2xl p-6 text-center flex flex-col items-center gap-3 shadow-lg">
            <div className="w-12 h-12 rounded-full bg-[#4edea3]/10 border border-[#4edea3]/30 flex items-center justify-center text-[#4edea3]">
              <span className="material-symbols-outlined text-[28px]">fitness_center</span>
            </div>
            <h1 className="font-headline text-xl font-bold text-[#dfe2ef]">No Active Workout</h1>
            <p className="font-body text-xs text-[#bbcabf] max-w-xs leading-relaxed">
              {loadError ||
                'Complete a quick daily readiness check-in or paste a custom routine on the Train tab to build today’s workout.'}
            </p>
            <button
              type="button"
              onClick={() => router.push('/readiness')}
              className="mt-2 px-5 py-3 rounded-xl bg-[#4edea3] hover:bg-[#10b981] text-[#003824] font-headline text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-md active:scale-95 transition-all"
            >
              <span>Go to Train Check-in →</span>
            </button>
          </div>
        ) : stage === 'staging' ? (
          <StagingList
            splitName={splitName}
            focusSubtitle={focusSubtitle}
            coachRationale={coachRationale}
            adjustmentSummary={adjustmentSummary}
            exercises={exercises}
            onMoveExercise={moveExercise}
            onOpenSwap={(idx) => {
              setSwapTargetIndex(idx);
              setShowSwapModal(true);
            }}
            onExpandExercise={(ex) => setDetailExercise(ex)}
            onStartWorkout={() => {
              setStage('active');
              const cur = exercises[currentExIndex] || exercises[0];
              if (cur) {
                setWeight(cur.target_weight_kg || 35.0);
                const defRest = cur.rest_seconds || 120;
                if (!restEndTime) {
                  setRestRemainingWhenPaused(defRest);
                  setRestSeconds(defRest);
                }
              }
            }}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {saveError && (
              <div className="p-3 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-xs text-[#ffb4ab]">
                {saveError}
              </div>
            )}
            <ActiveSetHUD
              splitName={splitName}
              exercises={exercises}
              currentExIndex={currentExIndex}
              currentExercise={currentExercise}
              currentSetNumber={currentSetNumber}
              currentExerciseSets={currentExerciseSets}
              weight={weight}
              reps={reps}
              restSeconds={restSeconds}
              isTimerRunning={isTimerRunning}
              isSaving={isSaving}
              onSetWeight={(fn) => setWeight(fn)}
              onSetReps={(fn) => setReps(fn)}
              onToggleTimer={handleToggleTimer}
              onAddRestTime={handleAddRestTime}
              onResetTimer={handleResetTimer}
              onBackToStaging={() => setStage('staging')}
              onOpenSwap={() => {
                setSwapTargetIndex(currentExIndex);
                setShowSwapModal(true);
              }}
              onExpandExercise={() => setDetailExercise(currentExercise)}
              onLogSet={handleLogSet}
              onNextExercise={() => {
                const next = currentExIndex + 1;
                const nextEx = exercises[next];
                const nextRest = nextEx?.rest_seconds || 120;
                const existingNextCount = completedSets.filter(
                  (s) => s.exercise_id === nextEx?.exercise_id
                ).length;
                setCurrentExIndex(next);
                setCurrentSetNumber(existingNextCount + 1);
                setWeight(nextEx?.target_weight_kg || 35.0);
                setRestEndTime(null);
                setRestRemainingWhenPaused(nextRest);
                setRestSeconds(nextRest);
              }}
              onFinishSession={handleFinishSession}
            />
          </div>
        )}
      </main>

      <SwapExerciseModal
        isOpen={showSwapModal}
        swapQuery={swapQuery}
        isMatching={isMatching}
        matchResult={swapMatchResult}
        onQueryChange={setSwapQuery}
        onSearch={handleSearchSwap}
        onApply={handleApplySwap}
        onClose={() => {
          setShowSwapModal(false);
          setSwapQuery('');
          setSwapMatchResult(null);
        }}
      />

      <ExerciseDetailModal
        exercise={detailExercise}
        isOpen={!!detailExercise}
        onClose={() => setDetailExercise(null)}
        onFlagged={(eid) => {
          setExercises((prev) =>
            prev.map((e) => (e.exercise_id === eid ? { ...e, verification_status: 'flagged' } : e))
          );
        }}
      />
    </>
  );
}

export default function WorkoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0f131c] flex items-center justify-center text-white">
          <div className="w-8 h-8 border-2 border-[#4edea3] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <WorkoutContent />
    </Suspense>
  );
}
