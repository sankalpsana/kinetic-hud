'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import HUDHeader from '@/components/layout/HUDHeader';
import StagingList from '@/components/workout/StagingList';
import ActiveSetHUD from '@/components/workout/ActiveSetHUD';
import SwapExerciseModal from '@/components/workout/SwapExerciseModal';
import ExerciseDetailModal from '@/components/workout/ExerciseDetailModal';
import { useToast } from '@/components/layout/ToastProvider';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import {
  clearActiveWorkout,
  getActiveWorkout,
  saveActiveWorkout,
} from '@/lib/activeWorkout';
import { invalidateCachedSessions, setCachedSummary } from '@/lib/summaryCache';
import { setCachedReadinessFromLatestSession } from '@/lib/readinessCache';
import type { CompletedSet, ExerciseItem, SessionSwapItem } from '@/types/workout';

const AUTO_REST_KEY = 'lyftai_auto_rest';

function parseDefaultReps(targetReps?: string): number {
  if (!targetReps) return 10;
  const nums = targetReps.match(/\d+/g)?.map(Number) || [];
  if (nums.length === 0) return 10;
  return nums[0];
}

function playRestCompleteAlert(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([180, 90, 180]);
    }
  } catch {
    // Ignore vibration errors
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [0, 0.18].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = offset === 0 ? 880 : 1046.5;
      gain.gain.setValueAtTime(0.08, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.15);
    });
  } catch {
    // Audio playback may require user gesture on some devices
  }
}

function WorkoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading } = useSupabaseAuth(true);
  const { showToast } = useToast();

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
  const [swaps, setSwaps] = useState<SessionSwapItem[]>([]);
  const [sessionNotes, setSessionNotes] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [weight, setWeight] = useState<number>(35.0);
  const [reps, setReps] = useState<number>(10);
  const [rpe, setRpe] = useState<number>(8.5);
  const [sessionStartTime, setSessionStartTime] = useState<number>(() => Date.now());
  const [restEndTime, setRestEndTime] = useState<number | null>(null);
  const [restRemainingWhenPaused, setRestRemainingWhenPaused] = useState<number>(120);
  const [restSeconds, setRestSeconds] = useState<number>(120);
  const [restTotalSeconds, setRestTotalSeconds] = useState<number>(120);
  const [autoStartRest, setAutoStartRest] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem(AUTO_REST_KEY) !== '0';
  });

  const [showSwapModal, setShowSwapModal] = useState<boolean>(false);
  const [swapTargetIndex, setSwapTargetIndex] = useState<number>(0);
  const [swapQuery, setSwapQuery] = useState<string>('');
  const [swapMatchResult, setSwapMatchResult] = useState<{
    canonical_name: string;
    latency_ms: number;
    source: string;
    last_weight_kg?: number | null;
    exercise: Record<string, unknown>;
  } | null>(null);
  const [isMatching, setIsMatching] = useState<boolean>(false);
  const [detailExercise, setDetailExercise] = useState<ExerciseItem | null>(null);

  const initializedRef = useRef<boolean>(false);
  const lastLoggedKeyRef = useRef<string | null>(null);
  const notifiedTimerEndRef = useRef<number | null>(null);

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
              swaps: [],
              sessionNotes: '',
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
            setSwaps([]);
            setSessionNotes('');
            setStage('staging');
            setSessionStartTime(startedAt);
            setRestEndTime(null);
            setRestRemainingWhenPaused(initialRest);
            setRestSeconds(initialRest);
            setWeight(firstEx.target_weight_kg || 35.0);
            setReps(parseDefaultReps(firstEx.target_reps));
            setRpe(8.5);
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
        const curDone = (stored.completedSets || []).filter(
          (s) => s.exercise_id === curEx?.exercise_id
        );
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
        setSwaps(stored.swaps || []);
        setSessionNotes(stored.sessionNotes || '');
        setCurrentExIndex(idx);
        setCurrentSetNumber(stored.currentSetNumber || curDone.length + 1);
        setStage(stored.stage || 'staging');
        setSessionStartTime(stored.sessionStartTime || Date.now());
        setRestEndTime(stored.restEndTime && stored.restEndTime > Date.now() ? stored.restEndTime : null);
        setRestRemainingWhenPaused(liveRest);
        setRestSeconds(liveRest);
        setWeight(curDone[curDone.length - 1]?.weight_kg ?? (curEx?.target_weight_kg || 35.0));
        setReps(curDone[curDone.length - 1]?.reps ?? parseDefaultReps(curEx?.target_reps));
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
      swaps,
      sessionNotes,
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
    swaps,
    sessionNotes,
    currentExIndex,
    currentSetNumber,
    stage,
    sessionStartTime,
    restEndTime,
    restRemainingWhenPaused,
  ]);

  // Timestamp-accurate rest timer countdown across tab switches with completion alert
  const isTimerRunning = restEndTime !== null;

  useEffect(() => {
    if (!restEndTime) return;
    const activeEnd = restEndTime;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((activeEnd - Date.now()) / 1000));
      setRestSeconds(remaining);
      if (remaining <= 0) {
        if (notifiedTimerEndRef.current !== activeEnd) {
          notifiedTimerEndRef.current = activeEnd;
          playRestCompleteAlert();
        }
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

  const findNextIncompleteIndex = (
    fromIdx: number,
    list: ExerciseItem[],
    setsSnapshot: CompletedSet[]
  ): number | null => {
    if (list.length === 0) return null;
    for (let offset = 1; offset < list.length; offset += 1) {
      const candidateIdx = (fromIdx + offset) % list.length;
      const ex = list[candidateIdx];
      const doneCount = setsSnapshot.filter((s) => s.exercise_id === ex.exercise_id).length;
      if (doneCount < (ex.sets || 3)) {
        return candidateIdx;
      }
    }
    return null;
  };

  const selectExercise = (targetIdx: number, switchToActive = false) => {
    if (exercises.length === 0) return;
    const clampedIdx = Math.max(0, Math.min(targetIdx, exercises.length - 1));
    const targetEx = exercises[clampedIdx];
    const exSets = completedSets.filter((s) => s.exercise_id === targetEx.exercise_id);
    const latestLogged = exSets[exSets.length - 1];
    const targetRest = targetEx.rest_seconds || 120;

    setCurrentExIndex(clampedIdx);
    setCurrentSetNumber(exSets.length + 1);
    setWeight(latestLogged ? latestLogged.weight_kg : targetEx.target_weight_kg || 35.0);
    setReps(latestLogged ? latestLogged.reps : parseDefaultReps(targetEx.target_reps));
    setRpe(8.5);
    setRestEndTime(null);
    setRestRemainingWhenPaused(targetRest);
    setRestSeconds(targetRest);
    lastLoggedKeyRef.current = null;
    if (switchToActive) {
      setStage('active');
    }
  };

  const moveExercise = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= exercises.length) return;

    setExercises((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });

    setCurrentExIndex((cur) => {
      if (cur === index) return targetIndex;
      if (cur === targetIndex) return index;
      return cur;
    });
  };

  const handleToggleAutoStartRest = () => {
    setAutoStartRest((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(AUTO_REST_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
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
      setRestTotalSeconds((prev) => Math.max(prev, startFrom));
    }
  };

  const handleAddRestTime = (sec: number) => {
    if (restEndTime && restEndTime > Date.now()) {
      const nextEnd = restEndTime + sec * 1000;
      const nextRem = Math.max(0, Math.ceil((nextEnd - Date.now()) / 1000));
      setRestEndTime(nextEnd);
      setRestSeconds(nextRem);
      setRestTotalSeconds((prev) => Math.max(prev, nextRem));
    } else {
      const next = restSeconds + sec;
      setRestRemainingWhenPaused(next);
      setRestSeconds(next);
      setRestTotalSeconds((prev) => Math.max(prev, next));
    }
  };

  const handleResetTimer = () => {
    const def = currentExercise.rest_seconds || 120;
    setRestEndTime(null);
    setRestRemainingWhenPaused(def);
    setRestSeconds(def);
    setRestTotalSeconds(def);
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
      rpe,
    };
    const nextSets = [...completedSets, newLog];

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
    const startAutoRest = (sec: number) => {
      if (autoStartRest) {
        setRestEndTime(Date.now() + sec * 1000);
      } else {
        setRestEndTime(null);
      }
      setRestRemainingWhenPaused(sec);
      setRestSeconds(sec);
      setRestTotalSeconds(sec);
    };

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(15);
      }
    } catch {
      // Haptics optional
    }

    if (currentSetNumber < targetSets) {
      setCurrentSetNumber((prev) => prev + 1);
      startAutoRest(defRest);
    } else {
      const nextIncompleteIdx = findNextIncompleteIndex(currentExIndex, exercises, nextSets);
      if (nextIncompleteIdx !== null) {
        const nextEx = exercises[nextIncompleteIdx];
        const existingNextSets = nextSets.filter((s) => s.exercise_id === nextEx.exercise_id);
        const latestNext = existingNextSets[existingNextSets.length - 1];
        setCurrentExIndex(nextIncompleteIdx);
        setCurrentSetNumber(existingNextSets.length + 1);
        setWeight(latestNext ? latestNext.weight_kg : nextEx.target_weight_kg || 35.0);
        setReps(latestNext ? latestNext.reps : parseDefaultReps(nextEx.target_reps));
        setRpe(8.5);
        startAutoRest(defRest);
      } else {
        setCurrentSetNumber(targetSets + 1);
        setRestEndTime(null);
        setRestRemainingWhenPaused(defRest);
        setRestSeconds(defRest);
      }
    }
  };

  const handleEditLoggedSet = (
    exerciseId: string,
    setNumber: number,
    patch: { weight_kg: number; reps: number; rpe: number }
  ) => {
    setCompletedSets((prev) =>
      prev.map((s) =>
        s.exercise_id === exerciseId && s.set_number === setNumber
          ? { ...s, ...patch }
          : s
      )
    );
    if (exerciseId === currentExercise.exercise_id) {
      setWeight(patch.weight_kg);
      setReps(patch.reps);
    }
  };

  const handleDeleteLoggedSet = (exerciseId: string, setNumber: number) => {
    lastLoggedKeyRef.current = null;
    const removedSet = completedSets.find(
      (s) => s.exercise_id === exerciseId && s.set_number === setNumber
    );
    setCompletedSets((prev) => {
      let runningSetNum = 0;
      const updated: CompletedSet[] = [];
      for (const s of prev) {
        if (s.exercise_id === exerciseId) {
          if (s.set_number === setNumber) continue;
          runningSetNum += 1;
          updated.push({ ...s, set_number: runningSetNum });
        } else {
          updated.push(s);
        }
      }
      if (exerciseId === currentExercise.exercise_id) {
        setCurrentSetNumber(runningSetNum + 1);
      }
      return updated;
    });

    if (removedSet) {
      showToast({
        message: `Removed set ${removedSet.set_number} (${removedSet.weight_kg} kg × ${removedSet.reps})`,
        variant: 'info',
        durationMs: 4500,
        action: {
          label: 'Undo',
          onClick: () => {
            setCompletedSets((prev) => {
              const others = prev.filter((s) => s.exercise_id !== exerciseId);
              const forEx = prev.filter((s) => s.exercise_id === exerciseId);
              const insertIdx = Math.max(0, Math.min(removedSet.set_number - 1, forEx.length));
              forEx.splice(insertIdx, 0, removedSet);
              const renumbered = forEx.map((s, idx) => ({ ...s, set_number: idx + 1 }));
              if (exerciseId === currentExercise.exercise_id) {
                setCurrentSetNumber(renumbered.length + 1);
              }
              return [...others, ...renumbered];
            });
          },
        },
      });
    }
  };

  const handleAddSet = () => {
    lastLoggedKeyRef.current = null;
    const exSetsCount = completedSets.filter(
      (s) => s.exercise_id === currentExercise.exercise_id
    ).length;

    setExercises((prev) =>
      prev.map((ex, idx) =>
        idx === currentExIndex ? { ...ex, sets: (ex.sets || 3) + 1 } : ex
      )
    );
    setCurrentSetNumber(exSetsCount + 1);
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const matchEx = (swapMatchResult.exercise || {}) as any;
    const realPriorWeight =
      typeof swapMatchResult.last_weight_kg === 'number' && swapMatchResult.last_weight_kg > 0
        ? swapMatchResult.last_weight_kg
        : typeof matchEx.last_weight_kg === 'number' && matchEx.last_weight_kg > 0
        ? matchEx.last_weight_kg
        : null;

    const prevTarget = exercises[swapTargetIndex];
    if (
      prevTarget &&
      prevTarget.name.trim().toLowerCase() !== swapMatchResult.canonical_name.trim().toLowerCase()
    ) {
      setSwaps((prev) => [
        ...prev,
        {
          from_name: prevTarget.name,
          to_name: swapMatchResult.canonical_name,
          swapped_at: new Date().toISOString(),
        },
      ]);
    }

    setExercises((prev) => {
      const updated = [...prev];
      const target = updated[swapTargetIndex];
      if (target) {
        updated[swapTargetIndex] = {
          ...target,
          exercise_id: matchEx.id || matchEx.exercise_id || target.exercise_id,
          name: swapMatchResult.canonical_name,
          primary_muscle: matchEx.primary_muscle || target.primary_muscle,
          movement_pattern: matchEx.movement_pattern || target.movement_pattern,
          movement_family: matchEx.movement_family || undefined,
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
          target_weight_kg: realPriorWeight ?? target.target_weight_kg,
          rest_seconds: Number(matchEx.rest_default_seconds || target.rest_seconds || 120),
          verification_status: matchEx.verification_status || 'verified',
          created_by_ai: Boolean(matchEx.created_by_ai),
          substitution_applied: 'Swapped in',
        };
      }
      return updated;
    });

    if (swapTargetIndex === currentExIndex && realPriorWeight !== null) {
      setWeight(realPriorWeight);
    }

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
              rpe,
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
        session_notes: sessionNotes.trim(),
        swaps,
        sets: setsToLog,
      });
      if (user?.id) {
        setCachedSummary(user.id, data);
        invalidateCachedSessions(user.id);
        setCachedReadinessFromLatestSession(user.id, {
          id: data.session_id,
          split_type: splitType,
          split_name: splitName,
        });
        clearActiveWorkout(user.id);
      } else {
        sessionStorage.setItem('last_workout_summary', JSON.stringify(data));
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
      {!(hasSession && stage === 'active') && (
        <HUDHeader
          title={hasSession ? "Today's Plan" : 'Workout'}
          backHref={hasSession ? '/readiness' : undefined}
        />
      )}

      <main
        className={`flex flex-col relative w-full px-page-margin max-w-md mx-auto ${
          hasSession && stage === 'active' ? 'pt-safe pb-gutter-xl' : 'pt-hud pb-hud-sticky'
        }`}
      >
        {authLoading || isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-gutter-sm">
            <div className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
            <span className="font-label text-label-sm text-on-surface-variant text-center">
              {modeParam === 'translate'
                ? 'Building workout cards...'
                : isExplicitLaunch
                ? 'Building your workout...'
                : 'Restoring active session...'}
            </span>
          </div>
        ) : !hasSession || exercises.length === 0 ? (
          <div className="mt-8 bg-surface-container border border-outline-variant rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <div className="w-12 h-12 rounded-full bg-secondary-container text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[26px]">fitness_center</span>
            </div>
            <h1 className="font-headline text-headline-md text-on-surface">No active workout</h1>
            <p className="font-body text-body-sm text-on-surface-variant max-w-xs leading-relaxed">
              {loadError ||
                'Complete a quick daily check-in or paste your own plan on the Train tab to build today’s workout.'}
            </p>
            <button
              type="button"
              onClick={() => router.push('/readiness')}
              className="mt-1 min-h-[48px] px-gutter-xl rounded-md bg-primary-container hover:opacity-90 text-on-primary-container font-label text-label-lg inline-flex items-center gap-gutter-sm active:scale-95 transition-all"
            >
              <span>Go to Train check-in</span>
              <span className="material-symbols-outlined text-title-md">arrow_forward</span>
            </button>
          </div>
        ) : stage === 'staging' ? (
          <StagingList
            splitName={splitName}
            focusSubtitle={focusSubtitle}
            coachRationale={coachRationale}
            adjustmentSummary={adjustmentSummary}
            exercises={exercises}
            completedSets={completedSets}
            currentExIndex={currentExIndex}
            onMoveExercise={moveExercise}
            onOpenSwap={(idx) => {
              setSwapTargetIndex(idx);
              setShowSwapModal(true);
            }}
            onExpandExercise={(ex) => setDetailExercise(ex)}
            onDoNow={(idx) => selectExercise(idx, true)}
            onStartWorkout={() => {
              setStage('active');
              const cur = exercises[currentExIndex] || exercises[0];
              if (cur) {
                const doneForCur = completedSets.filter((s) => s.exercise_id === cur.exercise_id);
                const latest = doneForCur[doneForCur.length - 1];
                setWeight(latest ? latest.weight_kg : cur.target_weight_kg || 35.0);
                setReps(latest ? latest.reps : parseDefaultReps(cur.target_reps));
                setCurrentSetNumber(doneForCur.length + 1);
                const defRest = cur.rest_seconds || 120;
                if (!restEndTime) {
                  setRestRemainingWhenPaused(defRest);
                  setRestSeconds(defRest);
                }
              }
            }}
          />
        ) : (
          <div className="flex flex-col gap-gutter-md">
            {saveError && (
              <div className="p-gutter-md rounded-md bg-error-container/40 border border-error/40 text-body-sm text-error">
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
              allCompletedSets={completedSets}
              weight={weight}
              reps={reps}
              rpe={rpe}
              restSeconds={restSeconds}
              restTotalSeconds={restTotalSeconds}
              isTimerRunning={isTimerRunning}
              autoStartRest={autoStartRest}
              isSaving={isSaving}
              sessionNotes={sessionNotes}
              onChangeSessionNotes={setSessionNotes}
              onSetWeight={(fn) => setWeight(fn)}
              onSetReps={(fn) => setReps(fn)}
              onSetRpe={setRpe}
              onToggleAutoStartRest={handleToggleAutoStartRest}
              onToggleTimer={handleToggleTimer}
              onAddRestTime={handleAddRestTime}
              onResetTimer={handleResetTimer}
              onBackToStaging={() => setStage('staging')}
              onOpenSwap={() => {
                setSwapTargetIndex(currentExIndex);
                setShowSwapModal(true);
              }}
              onExpandExercise={() => setDetailExercise(currentExercise)}
              onMoveExercise={moveExercise}
              onSelectExercise={(idx) => selectExercise(idx)}
              onLogSet={handleLogSet}
              onEditLoggedSet={handleEditLoggedSet}
              onDeleteLoggedSet={handleDeleteLoggedSet}
              onAddSet={handleAddSet}
              onPrevExercise={() => selectExercise(Math.max(0, currentExIndex - 1))}
              onNextExercise={() => {
                const nextIncomplete = findNextIncompleteIndex(currentExIndex, exercises, completedSets);
                const nextIdx =
                  nextIncomplete !== null
                    ? nextIncomplete
                    : (currentExIndex + 1) % Math.max(1, exercises.length);
                selectExercise(nextIdx);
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
        duplicateWarning={(() => {
          const matchedFamily = String(
            (swapMatchResult?.exercise as Record<string, unknown> | undefined)?.movement_family || ''
          ).trim();
          if (!matchedFamily) return null;
          const clash = exercises.find(
            (ex, idx) => idx !== swapTargetIndex && ex.movement_family === matchedFamily
          );
          if (!clash) return null;
          return `Same movement pattern as ${clash.name} (${matchedFamily.replace(/_/g, ' ')}). You can still confirm if intentional.`;
        })()}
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
          <div className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <WorkoutContent />
    </Suspense>
  );
}
