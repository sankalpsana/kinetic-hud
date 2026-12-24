'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import HUDHeader from '@/components/layout/HUDHeader';
import { AnimatedModal, CollapsePanel } from '@/components/layout/MotionPrimitives';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import {
  clearActiveWorkout,
  getActiveWorkout,
  saveActiveWorkout,
  type ActiveWorkoutState,
} from '@/lib/activeWorkout';
import {
  getCachedReadiness,
  setCachedReadinessFromLatestSession,
} from '@/lib/readinessCache';
import { getCachedSessions } from '@/lib/summaryCache';

const SPLIT_OPTIONS = [
  'Pull Day A',
  'Push Day A',
  'Legs Day A',
  'Pull Day B',
  'Push Day B',
  'Legs Day B',
] as const;

const DURATION_CARDS = [
  { time: 30, label: '30 min', tag: 'Quick session', exercises: '3–4 exercises' },
  { time: 45, label: '45 min', tag: 'Standard fit', exercises: '4–5 exercises' },
  { time: 60, label: '60 min', tag: 'Full routine', exercises: '5–6 exercises' },
  { time: 75, label: '75+ min', tag: 'High volume', exercises: '6–7 exercises' },
] as const;

const ENERGY_OPTIONS = [
  { score: 1, label: 'Low', hint: 'Lighter recovery pace' },
  { score: 2, label: 'Fair', hint: 'Moderate pace' },
  { score: 3, label: 'Good', hint: 'Steady working sets' },
  { score: 4, label: 'High', hint: 'Normal intensity' },
  { score: 5, label: 'Peak', hint: 'Push for new PRs' },
] as const;

const SORE_CHIPS = [
  'Right shoulder',
  'Lower back',
  'Knees',
  'Elbows',
  'Hamstrings',
  'Biceps tendon',
] as const;

const LAUNCH_STAGES = [
  'Checking your gym gear...',
  'Reviewing recent weights & soreness...',
  "Sizing today's volume...",
  'Matching form demos...',
] as const;

export default function ReadinessPage() {
  const router = useRouter();
  const { user, authLoading } = useSupabaseAuth(true);

  const [plannerMode, setPlannerMode] = useState<'coach' | 'translate'>('coach');
  const [timeMinutes, setTimeMinutes] = useState<number>(45);
  const [energyScore, setEnergyScore] = useState<number>(4);
  const [sorenessText, setSorenessText] = useState<string>('');
  const [sorenessOpen, setSorenessOpen] = useState<boolean>(false);
  const [splitName, setSplitName] = useState<string>('Pull Day A');
  const [isResolvingSplit, setIsResolvingSplit] = useState<boolean>(true);
  const [customPlanText, setCustomPlanText] = useState<string>('');
  const [estimatedFinish, setEstimatedFinish] = useState<string>('--:--');
  const [lastSessionInfo, setLastSessionInfo] = useState<string | null>(null);
  const [isLaunching, setIsLaunching] = useState<boolean>(false);
  const [launchStageIdx, setLaunchStageIdx] = useState<number>(0);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [pendingReplaceWorkout, setPendingReplaceWorkout] = useState<ActiveWorkoutState | null>(null);
  const userPickedSplitRef = useRef<boolean>(false);

  const selectedDurationMeta =
    DURATION_CARDS.find((c) => c.time === timeMinutes) || DURATION_CARDS[1];
  const selectedEnergyMeta =
    ENERGY_OPTIONS.find((e) => e.score === energyScore) || ENERGY_OPTIONS[3];

  const appendQuickTag = (tag: string) => {
    setSorenessText((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return tag;
      if (trimmed.toLowerCase().includes(tag.toLowerCase())) return prev;
      return `${trimmed}, ${tag}`;
    });
  };

  useEffect(() => {
    if (authLoading || !user) return;
    let mounted = true;
    const activeUserId = user.id;

    async function loadRecommendation() {
      // 1. Hydrate immediately from user-scoped readiness cache (fallback to cached Logbook page 1)
      let hadCache = false;
      const cached = getCachedReadiness(activeUserId);
      if (cached && mounted && !userPickedSplitRef.current) {
        setSplitName(cached.splitName);
        setLastSessionInfo(cached.lastSessionInfo);
        setIsResolvingSplit(false);
        hadCache = true;
      } else {
        const cachedSessions = getCachedSessions(activeUserId);
        const latestCached = cachedSessions?.sessions?.[0];
        if (latestCached?.split_type && mounted && !userPickedSplitRef.current) {
          const derived = setCachedReadinessFromLatestSession(activeUserId, latestCached);
          setSplitName(derived.splitName);
          setLastSessionInfo(derived.lastSessionInfo);
          setIsResolvingSplit(false);
          hadCache = true;
        }
      }

      // 2. Quietly revalidate from backend (catches workouts logged on other devices)
      try {
        const res = await api.getReadinessBootstrap();
        if (!mounted) return;
        const latest = res.latest_session;
        if (latest?.split_type) {
          const fresh = setCachedReadinessFromLatestSession(activeUserId, latest);
          if (!userPickedSplitRef.current) {
            setSplitName((prev) => (prev === fresh.splitName ? prev : fresh.splitName));
            setLastSessionInfo((prev) =>
              prev === fresh.lastSessionInfo ? prev : fresh.lastSessionInfo
            );
          }
        } else if (!hadCache && !userPickedSplitRef.current) {
          setSplitName('Pull Day A');
          setLastSessionInfo(null);
        }
      } catch {
        // Keep cached value if offline/error
      } finally {
        if (mounted) setIsResolvingSplit(false);
      }
    }

    void loadRecommendation();
    return () => {
      mounted = false;
    };
  }, [authLoading, user]);

  useEffect(() => {
    const updateClock = () => {
      const d = new Date();
      d.setMinutes(d.getMinutes() + timeMinutes);
      setEstimatedFinish(
        d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
      );
    };
    const raf = requestAnimationFrame(updateClock);
    const timer = setInterval(updateClock, 60000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
    };
  }, [timeMinutes]);

  useEffect(() => {
    if (!isLaunching) return;
    const id = setInterval(() => {
      setLaunchStageIdx((prev) => Math.min(LAUNCH_STAGES.length - 1, prev + 1));
    }, 1250);
    return () => clearInterval(id);
  }, [isLaunching]);

  const proceedToWorkout = async () => {
    if (!user?.id) return;
    if (plannerMode === 'translate' && !customPlanText.trim()) return;

    setLaunchStageIdx(0);
    setIsLaunching(true);
    setLaunchError(null);
    const trimmedSoreness = sorenessText.trim();

    try {
      const data =
        plannerMode === 'translate'
          ? await api.translatePlan({
              plan_text: customPlanText.trim(),
              time_minutes: timeMinutes,
              energy_score: energyScore,
              soreness_text: trimmedSoreness,
            })
          : await api.generateRoutine({
              time_minutes: timeMinutes,
              energy_score: energyScore,
              soreness_flags: trimmedSoreness ? [trimmedSoreness] : [],
              soreness_text: trimmedSoreness,
              split_name: splitName,
            });

      if (!data.exercises || data.exercises.length === 0) {
        throw new Error(
          'Smart Coach returned an empty routine. Please check your equipment or notes and retry.'
        );
      }

      const firstEx = data.exercises[0];
      saveActiveWorkout(user.id, {
        splitName: data.split_name || splitName,
        splitType: data.split_type || 'PULL_A',
        focusSubtitle: data.focus_subtitle || 'Strength & hypertrophy focus',
        coachRationale: data.coach_rationale || '',
        adjustmentSummary: data.adjustment_summary || '',
        rawPlanText: data.raw_plan_text || null,
        energyScore,
        sorenessFlags: trimmedSoreness ? [trimmedSoreness] : [],
        exercises: data.exercises,
        completedSets: [],
        swaps: [],
        sessionNotes: '',
        currentExIndex: 0,
        currentSetNumber: 1,
        stage: 'staging',
        sessionStartTime: Date.now(),
        restEndTime: null,
        restRemainingWhenPaused: firstEx.rest_seconds || 120,
      });

      sessionStorage.removeItem('custom_plan_translate');
      router.push('/workout');
    } catch (e) {
      setLaunchError(
        e instanceof Error
          ? e.message
          : 'Failed to build workout plan. Your inputs are preserved.'
      );
    } finally {
      setIsLaunching(false);
    }
  };

  const handleLaunchWorkout = () => {
    if (plannerMode === 'translate' && !customPlanText.trim()) return;

    const existing = getActiveWorkout(user?.id);
    if (existing) {
      setPendingReplaceWorkout(existing);
      return;
    }
    void proceedToWorkout();
  };

  const handleConfirmReplace = () => {
    if (user?.id) {
      clearActiveWorkout(user.id);
    }
    setPendingReplaceWorkout(null);
    void proceedToWorkout();
  };

  return (
    <>
      <HUDHeader title="Train" />

      <main className="flex-1 w-full max-w-md mx-auto pt-hud pb-hud-sticky px-page-margin flex flex-col gap-gutter-lg">
        {authLoading ? (
          <div className="py-20 flex flex-col items-center gap-gutter-sm">
            <span className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            {/* Mode Switcher */}
            <div
              className="relative grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded-md bg-surface-container-low border border-outline-variant"
              role="tablist"
              aria-label="Workout source"
            >
              <button
                type="button"
                role="tab"
                aria-selected={plannerMode === 'coach'}
                onClick={() => setPlannerMode('coach')}
                className={`relative z-10 min-h-[40px] rounded-sm font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs transition-colors duration-state-change ${
                  plannerMode === 'coach'
                    ? 'text-on-secondary-container'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {plannerMode === 'coach' && (
                  <motion.span
                    layoutId="readiness-mode-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 -z-10 rounded-sm bg-secondary-container"
                  />
                )}
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  auto_awesome
                </span>
                <span>Smart Coach</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={plannerMode === 'translate'}
                onClick={() => setPlannerMode('translate')}
                className={`relative z-10 min-h-[40px] rounded-sm font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs transition-colors duration-state-change ${
                  plannerMode === 'translate'
                    ? 'text-on-secondary-container'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {plannerMode === 'translate' && (
                  <motion.span
                    layoutId="readiness-mode-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 -z-10 rounded-sm bg-secondary-container"
                  />
                )}
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  content_paste
                </span>
                <span>Paste plan</span>
              </button>
            </div>

            {launchError && (
              <div className="p-gutter-md rounded-md bg-error-container/40 border border-error/40 text-body-sm text-error flex items-start justify-between gap-gutter-sm">
                <span>{launchError}</span>
                <button
                  type="button"
                  onClick={() => setLaunchError(null)}
                  className="text-error hover:text-on-surface shrink-0"
                  aria-label="Dismiss error"
                >
                  <span className="material-symbols-outlined text-title-md">close</span>
                </button>
              </div>
            )}

            {plannerMode === 'translate' ? (
              <article className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                <h1 className="font-headline text-headline-md text-on-surface">
                  Paste your own workout
                </h1>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Drop in exercises from your notes or coach and we will turn them into interactive tracking cards.
                </p>
                <textarea
                  rows={6}
                  value={customPlanText}
                  onChange={(e) => setCustomPlanText(e.target.value)}
                  placeholder={`e.g.\nFlat Chest Press 3x8-10\nPec Deck Flye 3x10-12\nCable Lateral Raise 3x12-15`}
                  className="w-full p-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-sm focus:border-primary focus:outline-none resize-none"
                />
                <button
                  type="button"
                  onClick={handleLaunchWorkout}
                  disabled={isLaunching || !customPlanText.trim()}
                  className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-xl py-gutter-md rounded-md bg-primary-container text-on-primary-container font-label text-label-lg transition-all duration-state-change hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
                >
                  {isLaunching ? (
                    <>
                      <span className="w-4 h-4 border-2 border-on-primary-container border-t-transparent rounded-full animate-spin" />
                      <span>Building workout cards...</span>
                    </>
                  ) : (
                    <>
                      <span>Build workout cards</span>
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        arrow_forward
                      </span>
                    </>
                  )}
                </button>
              </article>
            ) : (
              <div className="flex flex-col gap-gutter-lg">
                {/* Hero 1-Tap Start Card */}
                <article className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-lg">
                  <header className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-sm text-primary uppercase">
                        Today&apos;s session
                      </span>
                      {lastSessionInfo && (
                        <span className="font-body text-body-sm text-on-surface-variant truncate">
                          {lastSessionInfo}
                        </span>
                      )}
                    </div>
                    <h1 className="font-display text-display-md-mobile text-on-surface text-balance">
                      {isResolvingSplit ? (
                        <span className="inline-block h-7 w-40 rounded-md bg-surface-container-highest animate-pulse align-middle" />
                      ) : (
                        splitName
                      )}
                    </h1>
                    <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      {selectedDurationMeta.exercises} • {timeMinutes} min • Finish ~{estimatedFinish}
                    </p>
                  </header>

                  {/* 6 Split Pills (Pull/Push/Legs A & B) */}
                  <div
                    className="flex flex-wrap items-center gap-gutter-sm"
                    role="group"
                    aria-label="Choose workout day"
                  >
                    {SPLIT_OPTIONS.map((split) => {
                      const active = !isResolvingSplit && splitName === split;
                      return (
                        <button
                          key={split}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            userPickedSplitRef.current = true;
                            setIsResolvingSplit(false);
                            setSplitName(split);
                          }}
                          className={`min-h-[36px] px-gutter-md py-gutter-xs rounded-full border font-label text-label-sm transition-colors duration-state-change ${
                            active
                              ? 'bg-secondary-container text-on-secondary-container border-primary'
                              : 'bg-surface-container-high text-on-surface-variant border-outline-variant hover:text-on-surface'
                          }`}
                        >
                          {split}
                        </button>
                      );
                    })}
                  </div>

                  <footer>
                    <button
                      type="button"
                      onClick={handleLaunchWorkout}
                      disabled={isLaunching}
                      className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-xl py-gutter-md rounded-md bg-primary-container text-on-primary-container font-label text-label-lg transition-all duration-state-change hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
                    >
                      {isLaunching ? (
                        <>
                          <span className="w-5 h-5 border-2 border-on-primary-container border-t-transparent rounded-full animate-spin" />
                          <span>{LAUNCH_STAGES[launchStageIdx]}</span>
                        </>
                      ) : (
                        <>
                          <span>
                            Start {splitName} • {timeMinutes} min
                          </span>
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            arrow_forward
                          </span>
                        </>
                      )}
                    </button>
                  </footer>
                </article>

                {/* Time Available */}
                <section className="flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="font-title text-title-md text-on-surface">Time available</h2>
                    <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      {selectedDurationMeta.exercises}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-gutter-sm" role="group" aria-label="Session duration">
                    {DURATION_CARDS.map((card) => {
                      const active = timeMinutes === card.time;
                      return (
                        <button
                          key={card.time}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setTimeMinutes(card.time)}
                          className={`rounded-md p-gutter-md text-left flex flex-col gap-gutter-xs border transition-colors duration-state-change ${
                            active
                              ? 'bg-secondary-container border-primary text-on-secondary-container'
                              : 'bg-surface-container-low border-outline-variant text-on-surface hover:bg-surface-container'
                          }`}
                        >
                          <span className="font-mono text-mono-md tabular-nums">
                            {card.label}
                          </span>
                          <span
                            className={`font-body text-body-sm ${
                              active ? 'text-on-secondary-container' : 'text-on-surface-variant'
                            }`}
                          >
                            {card.tag}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Energy Today */}
                <section className="flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="font-title text-title-md text-on-surface">Energy today</h2>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {selectedEnergyMeta.hint}
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-gutter-xs" role="group" aria-label="Energy level">
                    {ENERGY_OPTIONS.map((item) => {
                      const active = energyScore === item.score;
                      return (
                        <button
                          key={item.score}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setEnergyScore(item.score)}
                          className={`min-h-[52px] rounded-md border flex flex-col items-center justify-center gap-0.5 transition-colors duration-state-change ${
                            active
                              ? 'bg-secondary-container border-primary text-on-secondary-container'
                              : 'bg-surface-container-low border-outline-variant text-on-surface hover:bg-surface-container'
                          }`}
                        >
                          <span className="font-mono text-mono-md tabular-nums">{item.score}</span>
                          <span
                            className={`font-label text-label-sm ${
                              active ? 'text-on-secondary-container' : 'text-on-surface-variant'
                            }`}
                          >
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* Collapsible Soreness / Joint Check */}
            <section className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-md">
              <button
                type="button"
                aria-expanded={sorenessOpen}
                onClick={() => setSorenessOpen((prev) => !prev)}
                className="w-full flex items-center justify-between gap-gutter-sm text-left"
              >
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="material-symbols-outlined text-title-md text-primary shrink-0" aria-hidden="true">
                    healing
                  </span>
                  <span className="font-label text-label-lg text-on-surface truncate">
                    Any sore muscles or stiff joints?
                  </span>
                </div>
                <div className="flex items-center gap-gutter-xs shrink-0">
                  {sorenessText.trim() && (
                    <span className="px-gutter-sm py-0.5 rounded-full bg-tertiary-container/20 border border-tertiary-container/40 text-tertiary font-label text-label-sm">
                      Active
                    </span>
                  )}
                  <span className="material-symbols-outlined text-title-md text-on-surface-variant" aria-hidden="true">
                    {sorenessOpen ? 'expand_less' : 'expand_more'}
                  </span>
                </div>
              </button>

              <CollapsePanel isOpen={sorenessOpen}>
                <div className="flex flex-col gap-gutter-md pt-gutter-sm border-t border-outline-variant">
                  <div className="flex flex-wrap gap-gutter-xs">
                    {SORE_CHIPS.map((chip) => {
                      const active = sorenessText.toLowerCase().includes(chip.toLowerCase());
                      return (
                        <button
                          key={chip}
                          type="button"
                          aria-pressed={active}
                          onClick={() => appendQuickTag(chip)}
                          className={`min-h-[34px] px-gutter-md py-gutter-xs rounded-full border font-label text-label-sm transition-colors duration-state-change ${
                            active
                              ? 'bg-secondary-container border-primary text-on-secondary-container'
                              : 'bg-surface-container-high border-outline-variant text-on-surface'
                          }`}
                        >
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={sorenessText}
                      onChange={(e) => setSorenessText(e.target.value)}
                      placeholder="Optional note (e.g., right shoulder feels tight)"
                      className="w-full min-h-[44px] pl-gutter-md pr-10 py-gutter-sm rounded-md bg-surface-container border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-sm focus:border-primary focus:outline-none"
                    />
                    {sorenessText && (
                      <button
                        type="button"
                        onClick={() => setSorenessText('')}
                        aria-label="Clear soreness note"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-on-surface"
                      >
                        <span className="material-symbols-outlined text-body-md">close</span>
                      </button>
                    )}
                  </div>
                </div>
              </CollapsePanel>
            </section>
          </>
        )}
      </main>

      <AnimatedModal
        isOpen={Boolean(pendingReplaceWorkout)}
        onClose={() => setPendingReplaceWorkout(null)}
        maxWidthClass="max-w-sm"
        zIndexClass="z-[60]"
      >
        {pendingReplaceWorkout && (
          <div className="w-full bg-surface-container border border-outline-variant rounded-lg p-gutter-xl shadow-2xl flex flex-col gap-gutter-lg">
            <div className="flex items-center gap-gutter-md text-tertiary">
              <div className="w-10 h-10 rounded-full bg-tertiary-container/15 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">fitness_center</span>
              </div>
              <div>
                <h3 className="font-headline text-headline-md text-on-surface">
                  Workout already in progress
                </h3>
                <span className="font-label text-label-sm text-primary">
                  {pendingReplaceWorkout.splitName}
                </span>
              </div>
            </div>

            <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">
              You have an active session ({pendingReplaceWorkout.completedSets.length} sets logged
              across {pendingReplaceWorkout.exercises.length} movements). Resume it or start a new one?
            </p>

            <div className="flex flex-col gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  setPendingReplaceWorkout(null);
                  router.push('/workout');
                }}
                className="w-full min-h-[44px] rounded-md bg-primary-container hover:opacity-90 font-label text-label-lg text-on-primary-container"
              >
                Resume current workout
              </button>
              <div className="flex gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setPendingReplaceWorkout(null)}
                  className="flex-1 min-h-[44px] rounded-md bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant font-label text-label-lg text-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReplace}
                  className="flex-1 min-h-[44px] rounded-md bg-error-container hover:opacity-90 font-label text-label-lg text-on-error-container"
                >
                  Start new
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatedModal>
    </>
  );
}
