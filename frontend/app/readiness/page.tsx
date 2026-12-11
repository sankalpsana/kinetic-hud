'use client';

import { useState, useEffect, useId } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import HUDHeader from '@/components/layout/HUDHeader';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import {
  clearActiveWorkout,
  getActiveWorkout,
  saveActiveWorkout,
  type ActiveWorkoutState,
} from '@/lib/activeWorkout';

export default function ReadinessPage() {
  const router = useRouter();
  const timeSliderId = useId();
  const { user, authLoading } = useSupabaseAuth(true);

  const [plannerMode, setPlannerMode] = useState<'coach' | 'translate'>('coach');
  const [timeMinutes, setTimeMinutes] = useState<number>(45);
  const [energyScore, setEnergyScore] = useState<number>(4);
  const [sorenessText, setSorenessText] = useState<string>('');
  const [splitName, setSplitName] = useState<string>('Pull Day A');
  const [customPlanText, setCustomPlanText] = useState<string>('');
  const [estimatedFinish, setEstimatedFinish] = useState<string>('--:--');
  const [lastSessionInfo, setLastSessionInfo] = useState<string | null>(null);
  const [showByokPrompt, setShowByokPrompt] = useState<boolean>(false);
  const [isLaunching, setIsLaunching] = useState<boolean>(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [pendingReplaceWorkout, setPendingReplaceWorkout] = useState<ActiveWorkoutState | null>(null);

  const getExerciseCountBadge = (mins: number) => {
    if (mins <= 35) return '3–4 exercises (Express)';
    if (mins <= 50) return mins <= 45 ? '4–5 exercises (Standard)' : '5 exercises';
    if (mins <= 70) return mins <= 60 ? '5–6 exercises (Complete)' : '6 exercises';
    return '6–7 exercises (Maximum Hypertrophy)';
  };

  const appendQuickTag = (tag: string) => {
    const cleanTag = tag.replace(/^\+\s*/, '');
    setSorenessText((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return cleanTag;
      if (trimmed.toLowerCase().includes(cleanTag.toLowerCase())) return prev;
      return `${trimmed}, ${cleanTag}`;
    });
  };

  useEffect(() => {
    if (authLoading || !user) return;

    let mounted = true;
    const dismissKey = `kinetic_hud_byok_prompt_dismissed_${user.id}`;
    const dismissedPrompt = Boolean(localStorage.getItem(dismissKey));

    api
      .getReadinessBootstrap()
      .then((res) => {
        if (!mounted) return;
        const latest = res.latest_session;
        if (latest?.split_type) {
          const CYCLE = ['PULL_A', 'PUSH_A', 'LEGS_A', 'PULL_B', 'PUSH_B', 'LEGS_B'] as const;
          const SPLIT_LABEL_MAP: Record<string, string> = {
            PULL_A: 'Pull Day A',
            PUSH_A: 'Push Day A',
            LEGS_A: 'Legs Day A',
            PULL_B: 'Pull Day B',
            PUSH_B: 'Push Day B',
            LEGS_B: 'Legs Day B',
          };
          const lastType = latest.split_type.toUpperCase();
          const idx = CYCLE.indexOf(lastType as (typeof CYCLE)[number]);
          const nextType = idx !== -1 ? CYCLE[(idx + 1) % CYCLE.length] : 'PULL_A';
          const nextLabel = SPLIT_LABEL_MAP[nextType] || 'Pull Day A';
          setSplitName(nextLabel);
          setLastSessionInfo(`Last logged: ${latest.split_name || lastType} • Rotation suggests ${nextLabel}`);
        }
        if (!dismissedPrompt && !res.has_gemini_key) {
          setShowByokPrompt(true);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [authLoading, user]);

  useEffect(() => {
    const updateClock = () => {
      const d = new Date();
      d.setMinutes(d.getMinutes() + timeMinutes);
      setEstimatedFinish(d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }));
    };
    const raf = requestAnimationFrame(updateClock);
    const timer = setInterval(updateClock, 60000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
    };
  }, [timeMinutes]);

  const getEnergyFeedback = () => {
    switch (energyScore) {
      case 1:
        return 'Low Energy • Deload Protocol (Volume -30%)';
      case 2:
        return 'Fair Energy • Moderate Volume & Controlled RPE';
      case 3:
        return 'Good Energy • Standard Hypertrophy Target';
      case 4:
        return 'High Energy • Normal Intensity Target';
      case 5:
        return 'Peak Energy • Overdrive Protocol (PR Attempt Ready)';
      default:
        return 'Standard Protocol';
    }
  };

  const getAdjustmentPreview = () => {
    const list: string[] = [];
    const textLower = sorenessText.toLowerCase();

    if (['back', 'spine', 'deadlift', 'lumbar'].some((k) => textLower.includes(k))) {
      list.push('Spinal axial load swapped for chest-supported / machine variations');
    }
    if (['shoulder', 'rotator', 'click', 'front delt'].some((k) => textLower.includes(k))) {
      list.push('Overhead pressing substituted for scapular-plane neutral movements');
    }
    if (['knee', 'patella', 'squat'].some((k) => textLower.includes(k))) {
      list.push('Knee-shearing deep squats swapped for joint-friendly alternatives');
    }
    if (['elbow', 'tricep', 'bicep'].some((k) => textLower.includes(k))) {
      list.push('Joint-sparing cable variations with lengthened resistance profile active');
    }

    if (timeMinutes <= 35) {
      list.push('Express protocol: 3–4 movements with 2 hard working sets');
    } else if (timeMinutes >= 75) {
      list.push('Full 6–7 exercise protocol tailored to your profile & active gym gear');
    }

    if (list.length === 0) {
      return `Coach AI targeting ${getExerciseCountBadge(timeMinutes)} across ${splitName} using your profile biometrics & gym gear.`;
    }
    return list.join(' • ');
  };

  const proceedToWorkout = async () => {
    if (!user?.id) return;
    if (plannerMode === 'translate' && !customPlanText.trim()) return;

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
        throw new Error('Coach AI returned an empty routine. Please adjust your equipment or notes and retry.');
      }

      const firstEx = data.exercises[0];
      saveActiveWorkout(user.id, {
        splitName: data.split_name || splitName,
        splitType: data.split_type || 'PULL_A',
        focusSubtitle: data.focus_subtitle || 'Scientific Hypertrophy Prescription',
        coachRationale: data.coach_rationale || '',
        adjustmentSummary: data.adjustment_summary || '',
        rawPlanText: data.raw_plan_text || null,
        energyScore,
        sorenessFlags: trimmedSoreness ? [trimmedSoreness] : [],
        exercises: data.exercises,
        completedSets: [],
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
      setLaunchError(e instanceof Error ? e.message : 'Failed to build workout plan. Your inputs are preserved.');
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

      <main className="flex flex-col relative w-full pt-hud pb-hud-sticky px-4 max-w-lg mx-auto">
        {authLoading ? (
          <div className="py-20 flex flex-col items-center gap-3">
            <span className="animate-spin material-symbols-outlined text-[#4edea3] text-[32px]">
              progress_activity
            </span>
          </div>
        ) : (
          <div className="flex flex-col w-full space-y-5">
            <section className="flex flex-col space-y-1 pt-1">
              <div className="inline-flex items-center gap-2 self-start px-2 py-0.5 rounded-full bg-[#262a34] text-[#4edea3] border border-[#3c4a42]/40">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4edea3] animate-pulse"></span>
                <span className="font-metric text-[10px] tracking-wider uppercase font-semibold">
                  Pre-Lift Protocol
                </span>
              </div>
              <h1 className="font-headline text-[28px] font-bold tracking-tight text-[#dfe2ef]">
                Daily Check-in
              </h1>
              <p className="font-body text-[14px] text-[#bbcabf]">
                Personalized Coach AI check-in or paste your own routine for visual translation
              </p>
              {lastSessionInfo && (
                <div className="flex items-center gap-2 mt-1 px-3 py-1.5 rounded-lg bg-[#181b25] border border-[#3c4a42]/40 text-[#4edea3] font-metric text-xs">
                  <span className="material-symbols-outlined text-[16px]">sync_alt</span>
                  <span>{lastSessionInfo}</span>
                </div>
              )}
              {showByokPrompt && (
                <div className="flex items-center justify-between gap-2 mt-1 px-3 py-2 rounded-lg bg-[#181b25] border border-[#ffb95f]/35 text-xs">
                  <Link href="/profile" className="flex items-center gap-2 text-[#dfe2ef] hover:text-[#4edea3] min-w-0">
                    <span className="material-symbols-outlined text-[#ffb95f] text-[16px] shrink-0">vpn_key</span>
                    <span className="font-body text-[11px] truncate">
                      Optional: Connect your own Gemini API key in <strong className="text-[#4edea3]">Profile</strong>
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      if (user?.id) {
                        localStorage.setItem(`kinetic_hud_byok_prompt_dismissed_${user.id}`, '1');
                      }
                      setShowByokPrompt(false);
                    }}
                    className="text-[#86948a] hover:text-[#dfe2ef] shrink-0 p-0.5"
                    aria-label="Dismiss Gemini key suggestion"
                  >
                    <span className="material-symbols-outlined text-[15px]">close</span>
                  </button>
                </div>
              )}
            </section>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#141824] border border-[#242b3d] rounded-2xl">
              <button
                type="button"
                onClick={() => setPlannerMode('coach')}
                className={`py-2.5 rounded-xl font-headline text-xs font-bold uppercase flex items-center justify-center gap-1.5 transition-all ${
                  plannerMode === 'coach' ? 'bg-[#4edea3] text-[#003824]' : 'text-[#86948a] hover:text-[#dfe2ef]'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]">psychology</span>
                <span>Gemini Coach AI</span>
              </button>
              <button
                type="button"
                onClick={() => setPlannerMode('translate')}
                className={`py-2.5 rounded-xl font-headline text-xs font-bold uppercase flex items-center justify-center gap-1.5 transition-all ${
                  plannerMode === 'translate' ? 'bg-[#4edea3] text-[#003824]' : 'text-[#86948a] hover:text-[#dfe2ef]'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]">text_snippet</span>
                <span>Paste Custom Plan</span>
              </button>
            </div>

            {plannerMode === 'translate' ? (
              <section className="flex flex-col space-y-3 bg-[#181b25] p-4 rounded-xl border border-[#1F2937] shadow-md">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#4edea3] text-[20px]">translate</span>
                  <h2 className="font-headline text-[16px] text-[#dfe2ef] font-semibold">
                    Paste or Write Workout Plan
                  </h2>
                </div>
                <p className="font-body text-[12px] text-[#bbcabf]">
                  Enter any text workout plan. Match-or-Create converts each movement into verified visual HUD cards with weights, tempo, and Vision-matched GIFs.
                </p>
                <textarea
                  rows={6}
                  value={customPlanText}
                  onChange={(e) => setCustomPlanText(e.target.value)}
                  placeholder={`Example:\nPendulum Squat - 3x8-10\nSeated Leg Curl - 3x10-12\nDumbbell Romanian Deadlift - 3x8\nSeated Calf Raise - 3x12-15\nCable Kneeling Crunch - 3x12`}
                  className="w-full bg-[#0f131c] border border-[#2b3548] focus:border-[#4edea3] rounded-xl p-3 text-sm text-[#dfe2ef] placeholder-[#656f7d] font-body resize-none outline-none"
                />
              </section>
            ) : (
              <>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {['Pull Day A', 'Push Day A', 'Legs Day A', 'Pull Day B', 'Push Day B', 'Legs Day B'].map(
                    (split) => (
                      <button
                        key={split}
                        onClick={() => setSplitName(split)}
                        type="button"
                        className={`px-3 py-1.5 rounded-lg text-xs font-metric font-semibold whitespace-nowrap transition-all ${
                          splitName === split
                            ? 'bg-[#4edea3] text-[#003824] shadow-md'
                            : 'bg-[#181b25] text-[#86948a] hover:text-[#dfe2ef] border border-[#1F2937]'
                        }`}
                      >
                        {split}
                      </button>
                    )
                  )}
                </div>

                <section className="flex flex-col space-y-3 bg-[#181b25] p-4 rounded-xl border border-[#1F2937] shadow-md">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[#4edea3] text-[20px]">schedule</span>
                      <h2 className="font-headline text-[16px] text-[#dfe2ef] font-semibold">
                        How much time do you have?
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded font-metric text-[11px] bg-[#262a34] text-[#4edea3] border border-[#3c4a42]/60 font-semibold">
                        {getExerciseCountBadge(timeMinutes)}
                      </span>
                      <span className="px-2.5 py-0.5 rounded font-metric text-xs bg-[#4edea3] text-[#003824] font-bold">
                        {timeMinutes} MIN
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {[
                      { time: 30, tag: 'Quick Burn' },
                      { time: 45, tag: 'Standard Fit' },
                      { time: 60, tag: 'Full Routine' },
                      { time: 75, tag: 'High Volume' },
                    ].map((card) => {
                      const isActive = timeMinutes === card.time;
                      return (
                        <button
                          key={card.time}
                          type="button"
                          onClick={() => setTimeMinutes(card.time)}
                          className={`flex flex-col p-3 rounded-lg text-left transition-all border ${
                            isActive
                              ? 'bg-[#10b981] text-[#00422b] border-[#4edea3] shadow-md font-bold'
                              : 'bg-[#1c1f29] hover:bg-[#262a34] text-[#dfe2ef] border-[#1F2937]'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-metric text-[20px] font-bold">
                              {card.time === 75 ? '75+' : card.time}
                            </span>
                            <span className="font-metric text-[11px] opacity-80 uppercase tracking-wider">
                              MIN
                            </span>
                          </div>
                          <span className="font-body text-[12px] opacity-90 mt-0.5">{card.tag}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 px-1 flex flex-col space-y-1.5">
                    <input
                      id={timeSliderId}
                      type="range"
                      min="30"
                      max="90"
                      step="15"
                      value={timeMinutes}
                      onChange={(e) => setTimeMinutes(Number(e.target.value))}
                      aria-label="Workout duration slider"
                      className="w-full h-1.5 bg-[#31353f] rounded-lg appearance-none cursor-pointer accent-[#4edea3]"
                    />
                    <div className="flex justify-between items-center text-[#86948a] font-metric text-[10px] tracking-wider uppercase">
                      <span>30m Express</span>
                      <span>60m Complete</span>
                      <span>75m+ Full Volume</span>
                    </div>
                  </div>
                </section>
              </>
            )}

            <section className="flex flex-col space-y-3 bg-[#181b25] p-4 rounded-xl border border-[#1F2937] shadow-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#ffb95f] text-[20px]">bolt</span>
                  <h2 className="font-headline text-[16px] text-[#dfe2ef] font-semibold">Energy Level</h2>
                </div>
                <span className="font-metric text-[11px] text-[#86948a] tracking-wider">RATING 1–5</span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {[
                  { score: 1, label: 'Low' },
                  { score: 2, label: 'Fair' },
                  { score: 3, label: 'Good' },
                  { score: 4, label: 'High' },
                  { score: 5, label: 'Peak' },
                ].map((item) => {
                  const isActive = energyScore === item.score;
                  return (
                    <button
                      key={item.score}
                      type="button"
                      onClick={() => setEnergyScore(item.score)}
                      className={`flex flex-col items-center justify-center py-3 rounded-lg transition-all border ${
                        isActive
                          ? 'bg-[#10b981] text-[#00422b] border-[#4edea3] shadow-md font-bold'
                          : 'bg-[#1c1f29] hover:bg-[#262a34] text-[#dfe2ef] border-[#1F2937]'
                      }`}
                    >
                      <span className="font-metric text-[20px] font-bold">{item.score}</span>
                      <span className="font-metric text-[10px] mt-0.5">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#1c1f29] border border-[#1F2937]">
                <span className="material-symbols-outlined text-[#4edea3] text-[18px]">verified</span>
                <span className="font-body text-[13px] text-[#dfe2ef] font-medium">{getEnergyFeedback()}</span>
              </div>
            </section>

            <section className="flex flex-col space-y-3 bg-[#181b25] p-4 rounded-xl border border-[#1F2937] shadow-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#ffb95f] text-[20px]">healing</span>
                  <h2 className="font-headline text-[16px] text-[#dfe2ef] font-semibold">
                    Any soreness or joint fatigue?
                  </h2>
                </div>
                {sorenessText.trim() && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-metric font-bold bg-[#ee9800]/20 text-[#ffb95f] border border-[#ee9800]/40">
                    AUTO-FILTER ACTIVE
                  </span>
                )}
              </div>

              <div className="relative">
                <textarea
                  value={sorenessText}
                  onChange={(e) => setSorenessText(e.target.value)}
                  placeholder="e.g., Lower back tight from deadlifts, right shoulder clicks on overhead press"
                  rows={2}
                  className="w-full bg-[#1c1f29] border border-[#1F2937] focus:border-[#4edea3] rounded-lg p-3 text-[13px] text-[#dfe2ef] placeholder-[#86948a] font-body resize-none outline-none"
                />
                {sorenessText && (
                  <button
                    type="button"
                    onClick={() => setSorenessText('')}
                    className="absolute top-2 right-2 text-[#86948a] hover:text-[#dfe2ef] p-1"
                    title="Clear text"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  '+ Lower Back',
                  '+ Right Shoulder',
                  '+ Knees / Patella',
                  '+ Elbows',
                  '+ Biceps Tendon',
                  '+ Tight Hamstrings',
                  '+ Groin / Adductors',
                ].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => appendQuickTag(tag)}
                    className="px-2.5 py-1 rounded-full text-xs font-metric font-medium bg-[#262a34] hover:bg-[#31353f] text-[#4edea3] border border-[#3c4a42]/60 active:scale-95 transition-all"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </section>

            <section className="flex flex-col p-3.5 rounded-xl bg-[#262a34]/70 border border-[#ffb95f]/30 space-y-1.5">
              <div className="flex items-center gap-2 text-[#ffb95f]">
                <span className="material-symbols-outlined text-[18px]">tune</span>
                <span className="font-metric text-[11px] font-bold uppercase tracking-wider">
                  Live Auto-Regulation Preview
                </span>
              </div>
              <p className="font-body text-[13px] text-[#dfe2ef] leading-relaxed">{getAdjustmentPreview()}</p>
            </section>

            <section className="flex flex-col space-y-2 pt-2">
              {launchError && (
                <div className="p-3 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-xs text-[#ffb4ab] flex items-start justify-between gap-2">
                  <span>{launchError}</span>
                  <button
                    type="button"
                    onClick={() => setLaunchError(null)}
                    className="text-[#ffb4ab] hover:text-white shrink-0"
                    aria-label="Dismiss error"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={handleLaunchWorkout}
                disabled={isLaunching || (plannerMode === 'translate' && !customPlanText.trim())}
                className="w-full min-h-[54px] py-3.5 px-4 rounded-xl bg-[#4edea3] hover:bg-[#10b981] text-[#003824] font-headline text-[17px] font-bold flex items-center justify-center gap-2 shadow-lg active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50"
              >
                {isLaunching ? (
                  <>
                    <span className="w-5 h-5 border-2 border-[#003824] border-t-transparent rounded-full animate-spin" />
                    <span className="text-sm uppercase tracking-wider">
                      {plannerMode === 'translate'
                        ? 'Translating Plan & Vision GIFs...'
                        : 'Coach AI Assembling Routine...'}
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      {plannerMode === 'translate'
                        ? 'Translate Plan to Visual HUD'
                        : `Start Workout • ${timeMinutes} Mins`}
                    </span>
                    <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
                  </>
                )}
              </button>
              <div className="flex items-center justify-center gap-1.5 text-[#86948a] font-metric text-[11px]">
                <span className="material-symbols-outlined text-[14px]">history_toggle_off</span>
                <span>
                  Estimated Finish: <strong className="text-[#dfe2ef] font-semibold">{estimatedFinish}</strong>
                </span>
              </div>
            </section>
          </div>
        )}
      </main>

      {pendingReplaceWorkout && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 pt-safe pb-safe bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-[#161a26] border border-[#4edea3]/40 rounded-2xl p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center gap-3 text-[#ffb95f]">
              <div className="w-10 h-10 rounded-full bg-[#ffb95f]/15 flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">fitness_center</span>
              </div>
              <div>
                <h3 className="font-headline text-base font-bold text-[#dfe2ef]">Workout Already in Progress</h3>
                <span className="font-metric text-[11px] text-[#4edea3] uppercase font-semibold">
                  {pendingReplaceWorkout.splitName}
                </span>
              </div>
            </div>

            <p className="font-body text-xs text-[#bbcabf] leading-relaxed">
              You have an active session ({pendingReplaceWorkout.completedSets.length} sets logged across{' '}
              {pendingReplaceWorkout.exercises.length} movements). Resume it or replace it with a new workout?
            </p>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingReplaceWorkout(null);
                  router.push('/workout');
                }}
                className="w-full py-2.5 rounded-xl bg-[#4edea3] hover:bg-[#10b981] text-xs font-headline font-bold text-[#003824] uppercase"
              >
                Resume Current Workout →
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPendingReplaceWorkout(null)}
                  className="flex-1 py-2.5 rounded-xl bg-[#242b3d] hover:bg-[#344054] text-xs font-headline font-bold text-[#dfe2ef]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReplace}
                  className="flex-1 py-2.5 rounded-xl bg-[#ef4444]/90 hover:bg-[#dc2626] text-xs font-headline font-bold text-white"
                >
                  Start New &amp; Replace
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
