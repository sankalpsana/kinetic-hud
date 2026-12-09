'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import HUDHeader from '@/components/layout/HUDHeader';
import StagingList from '@/components/workout/StagingList';
import ActiveSetHUD from '@/components/workout/ActiveSetHUD';
import SwapExerciseModal from '@/components/workout/SwapExerciseModal';
import ExerciseDetailModal from '@/components/workout/ExerciseDetailModal';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import type { CompletedSet, ExerciseItem } from '@/types/workout';

function WorkoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading } = useSupabaseAuth(true);

  const modeParam = searchParams.get('mode') || 'generate';
  const timeParam = Number(searchParams.get('time')) || 45;
  const energyParam = Number(searchParams.get('energy')) || 4;
  const sorenessParam = (searchParams.get('soreness') || '').split(',').filter(Boolean);
  const sorenessTextParam = searchParams.get('soreness_text') || '';
  const splitParam = searchParams.get('split') || 'Pull Day A';

  const [stage, setStage] = useState<'staging' | 'active'>('staging');
  const [splitName, setSplitName] = useState<string>(splitParam);
  const [splitType, setSplitType] = useState<string>('PULL_A');
  const [focusSubtitle, setFocusSubtitle] = useState<string>('Scientific Hypertrophy Prescription');
  const [coachRationale, setCoachRationale] = useState<string>('');
  const [adjustmentSummary, setAdjustmentSummary] = useState<string>('');
  const [rawPlanText, setRawPlanText] = useState<string | null>(null);
  const [exercises, setExercises] = useState<ExerciseItem[]>([]);

  const [currentExIndex, setCurrentExIndex] = useState<number>(0);
  const [currentSetNumber, setCurrentSetNumber] = useState<number>(1);
  const [completedSets, setCompletedSets] = useState<CompletedSet[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [weight, setWeight] = useState<number>(35.0);
  const [reps, setReps] = useState<number>(10);
  const [sessionStartTime] = useState<number>(() => Date.now());
  const [restSeconds, setRestSeconds] = useState<number>(120);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);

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

  useEffect(() => {
    if (authLoading || !user) return;

    let mounted = true;
    async function loadRoutine() {
      setIsLoading(true);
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
          setExercises(data.exercises);
          setSplitName(data.split_name || splitParam);
          setSplitType(data.split_type || 'PULL_A');
          setFocusSubtitle(data.focus_subtitle || 'Scientific Hypertrophy Prescription');
          setCoachRationale(data.coach_rationale || '');
          setAdjustmentSummary(data.adjustment_summary || '');
          setRawPlanText(data.raw_plan_text || null);
          setWeight(data.exercises[0].target_weight_kg || 35.0);
          setRestSeconds(data.exercises[0].rest_seconds || 120);
        }
      } catch (e) {
        console.error('Failed to load routine:', e);
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    loadRoutine();

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user, modeParam, timeParam, energyParam, splitParam, sorenessTextParam]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isTimerRunning && restSeconds > 0) {
      interval = setInterval(() => {
        setRestSeconds((prev) => {
          if (prev <= 1) {
            setIsTimerRunning(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, restSeconds]);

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

  const handleLogSet = () => {
    const newLog: CompletedSet = {
      exercise_id: currentExercise.exercise_id,
      set_number: currentSetNumber,
      weight_kg: weight,
      reps,
      rpe: 8.5,
    };
    setCompletedSets((prev) => [...prev, newLog]);
    setRestSeconds(currentExercise.rest_seconds || 120);
    setIsTimerRunning(false);

    if (currentSetNumber < currentExercise.sets) {
      setCurrentSetNumber((prev) => prev + 1);
    } else if (currentExIndex < exercises.length - 1) {
      const nextIdx = currentExIndex + 1;
      setCurrentExIndex(nextIdx);
      setCurrentSetNumber(1);
      setWeight(exercises[nextIdx].target_weight_kg);
      setRestSeconds(exercises[nextIdx].rest_seconds || 120);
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
        energy_score: energyParam,
        soreness_flags: sorenessTextParam ? [sorenessTextParam] : sorenessParam,
        coach_rationale: coachRationale || null,
        raw_plan_text: rawPlanText,
        sets: setsToLog,
      });
      sessionStorage.setItem('last_workout_summary', JSON.stringify(data));
    } catch (e) {
      console.warn('Logging session error:', e);
    } finally {
      setIsSaving(false);
    }
    router.push('/summary');
  };

  const currentExerciseSets = completedSets.filter(
    (s) => s.exercise_id === currentExercise.exercise_id
  );

  return (
    <>
      <HUDHeader title={stage === 'staging' ? 'Routine Staging' : 'Workout Cockpit'} />

      <main className="flex flex-col relative w-full pt-16 pb-36 px-4 max-w-lg mx-auto">
        {authLoading || isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className="w-8 h-8 border-2 border-[#4edea3] border-t-transparent rounded-full animate-spin" />
            <span className="font-metric text-xs text-[#86948a] tracking-wider uppercase text-center">
              {modeParam === 'translate'
                ? 'Translating Plan via Match-or-Create & Vision AI...'
                : 'Coach AI Assembling Personalized Routine...'}
            </span>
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
              setCurrentExIndex(0);
              setCurrentSetNumber(1);
              setWeight(exercises[0]?.target_weight_kg || 35.0);
              setRestSeconds(exercises[0]?.rest_seconds || 120);
              setIsTimerRunning(false);
            }}
          />
        ) : (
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
            onToggleTimer={() => setIsTimerRunning((prev) => !prev)}
            onAddRestTime={(sec) => setRestSeconds((prev) => prev + sec)}
            onResetTimer={() => {
              setRestSeconds(currentExercise.rest_seconds || 120);
              setIsTimerRunning(false);
            }}
            onBackToStaging={() => setStage('staging')}
            onOpenSwap={() => {
              setSwapTargetIndex(currentExIndex);
              setShowSwapModal(true);
            }}
            onExpandExercise={() => setDetailExercise(currentExercise)}
            onLogSet={handleLogSet}
            onNextExercise={() => {
              const next = currentExIndex + 1;
              setCurrentExIndex(next);
              setCurrentSetNumber(1);
              setWeight(exercises[next]?.target_weight_kg || 35.0);
              setRestSeconds(exercises[next]?.rest_seconds || 120);
              setIsTimerRunning(false);
            }}
            onFinishSession={handleFinishSession}
          />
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
