'use client';

import ExerciseMediaVisual from './ExerciseMediaVisual';
import type { CompletedSet, ExerciseItem } from '@/types/workout';

interface ActiveSetHUDProps {
  splitName: string;
  exercises: ExerciseItem[];
  currentExIndex: number;
  currentExercise: ExerciseItem;
  currentSetNumber: number;
  currentExerciseSets: CompletedSet[];
  weight: number;
  reps: number;
  restSeconds: number;
  isTimerRunning: boolean;
  isSaving: boolean;
  onSetWeight: (updater: (prev: number) => number) => void;
  onSetReps: (updater: (prev: number) => number) => void;
  onToggleTimer: () => void;
  onAddRestTime: (seconds: number) => void;
  onResetTimer: () => void;
  onBackToStaging: () => void;
  onOpenSwap: () => void;
  onExpandExercise: () => void;
  onLogSet: () => void;
  onNextExercise: () => void;
  onFinishSession: () => void;
}

export default function ActiveSetHUD({
  splitName,
  exercises,
  currentExIndex,
  currentExercise,
  currentSetNumber,
  currentExerciseSets,
  weight,
  reps,
  restSeconds,
  isTimerRunning,
  isSaving,
  onSetWeight,
  onSetReps,
  onToggleTimer,
  onAddRestTime,
  onResetTimer,
  onBackToStaging,
  onOpenSwap,
  onExpandExercise,
  onLogSet,
  onNextExercise,
  onFinishSession,
}: ActiveSetHUDProps) {
  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col w-full gap-4">
      {/* Active Session Progress & Stage Switcher */}
      <div className="flex flex-col gap-2 bg-[#1c1f29] rounded-xl p-4 border border-[#1F2937] shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <span className="font-headline text-[17px] text-[#dfe2ef] font-semibold">{splitName}</span>
            <span className="font-body text-[12px] text-[#bbcabf]">
              {currentExercise.primary_muscle} • Tier {currentExercise.stability_tier || 'S'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToStaging}
              className="font-metric text-[11px] text-[#bbcabf] hover:text-[#dfe2ef] px-2 py-1 rounded bg-[#262a34] border border-[#353943]"
            >
              Review Routine
            </button>
            <span className="font-metric text-xs text-[#4edea3] font-bold px-2 py-1 rounded-full bg-[#4edea3]/10 border border-[#4edea3]/20">
              {currentExIndex + 1}/{exercises.length}
            </span>
          </div>
        </div>
        <div className="w-full h-1.5 bg-[#31353f] rounded-full overflow-hidden mt-1">
          <div
            className="h-full bg-[#4edea3] rounded-full transition-all duration-300"
            style={{
              width: `${((currentExIndex + (currentSetNumber - 1) / (currentExercise.sets || 3)) / (exercises.length || 1)) * 100}%`,
            }}
          />
        </div>
      </div>

      {/* Rest Timer */}
      <div className="sticky top-hud z-30 flex items-center justify-between bg-[#262a34]/95 backdrop-blur-md px-4 py-3 rounded-xl border border-[#353943]/40 shadow-lg">
        <div className="flex items-center gap-3">
          <div
            className={`flex items-center justify-center w-9 h-9 rounded-full ${
              isTimerRunning ? 'bg-[#4edea3]/20 text-[#4edea3] animate-pulse' : 'bg-[#353943] text-[#bbcabf]'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">
              {isTimerRunning ? 'timer' : 'timer_off'}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-metric text-[10px] text-[#86948a] uppercase tracking-wider">
              {isTimerRunning ? 'Rest Countdown' : 'Rest Timer (Idle)'}
            </span>
            <span
              className={`font-metric text-[22px] font-bold leading-tight ${
                isTimerRunning ? 'text-[#4edea3]' : 'text-[#dfe2ef]'
              }`}
            >
              {formatTimer(restSeconds)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTimer}
            className={`h-9 px-3 rounded-lg font-metric text-xs font-bold transition-all active:scale-95 ${
              isTimerRunning
                ? 'bg-[#ffb95f]/20 text-[#ffb95f] border border-[#ffb95f]/30'
                : 'bg-[#4edea3] text-[#003824] shadow-sm'
            }`}
          >
            {isTimerRunning ? 'Pause' : 'Start Rest'}
          </button>
          <button
            type="button"
            onClick={() => onAddRestTime(30)}
            className="h-9 px-2.5 rounded-lg bg-[#353943] text-[#dfe2ef] font-metric text-xs font-semibold active:scale-95 transition-all hover:bg-[#31353f]"
          >
            +30s
          </button>
          <button
            type="button"
            onClick={onResetTimer}
            aria-label="Reset timer"
            className="flex items-center justify-center w-9 h-9 rounded-lg bg-[#353943] text-[#bbcabf] hover:text-[#dfe2ef] active:scale-95 transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">restart_alt</span>
          </button>
        </div>
      </div>

      {/* Active Exercise Card */}
      <div className="flex flex-col bg-[#181b25] rounded-xl p-4 gap-4 border border-[#1F2937] shadow-md">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[19px] text-[#dfe2ef] font-semibold tracking-tight">
              {String(currentExIndex + 1).padStart(2, '0')} · {currentExercise.name}
            </h2>
            <button
              type="button"
              onClick={onOpenSwap}
              aria-label="Exercise info and swap"
              className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#262a34] text-[#bbcabf] hover:text-[#dfe2ef]"
            >
              <span className="material-symbols-outlined text-[18px]">swap_horiz</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-metric text-[10px] text-[#4edea3] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#4edea3]/10">
              TARGET: {currentExercise.sets} sets × {currentExercise.target_reps} reps @{' '}
              {currentExercise.target_weight_kg} kg
            </span>
            <span className="font-metric text-[10px] text-[#93c5fd] uppercase font-semibold px-2 py-0.5 rounded bg-[#93c5fd]/10">
              {currentExercise.resistance_profile || 'lengthened'}
            </span>
            {currentExercise.tempo_recommendation && (
              <span className="font-metric text-[10px] text-[#ffb95f] uppercase font-semibold px-2 py-0.5 rounded bg-[#ffb95f]/10 border border-[#ffb95f]/20">
                ⏱ {currentExercise.tempo_recommendation}
              </span>
            )}
          </div>
        </div>

        <ExerciseMediaVisual
          name={currentExercise.name}
          primaryMuscle={currentExercise.primary_muscle}
          targetMuscleSvgTag={currentExercise.target_muscle_svg_tag}
          videoUrl={currentExercise.video_url}
          gifUrl={currentExercise.gif_url}
          posterUrl={currentExercise.poster_image_url}
          biomechanicalCue={currentExercise.biomechanical_cue}
          verificationStatus={currentExercise.verification_status}
          showCueOverlay={true}
          onExpand={onExpandExercise}
        />

        {/* Set Log Matrix */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <span className="font-metric text-[10px] text-[#86948a] uppercase tracking-wider font-semibold">
              Set Matrix
            </span>
            <span className="font-metric text-[10px] text-[#86948a] uppercase tracking-wider font-semibold">
              Completed: {currentExerciseSets.length} of {currentExercise.sets}
            </span>
          </div>

          {currentExerciseSets.map((s, idx) => (
            <div
              key={`${s.exercise_id}-${s.set_number}-${idx}`}
              className="flex items-center justify-between p-3 rounded-lg bg-[#10b981]/10 border border-[#10b981]/30 transition-all"
            >
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-full bg-[#4edea3] text-[#003824] flex items-center justify-center font-metric text-xs font-bold">
                  {s.set_number}
                </div>
                <div className="flex flex-col">
                  <span className="font-metric text-[14px] text-[#dfe2ef] font-semibold">
                    {s.weight_kg} kg × {s.reps} reps
                  </span>
                  <span className="font-body text-[11px] text-[#4edea3]">Locked • 0–2 RIR</span>
                </div>
              </div>
              <span className="material-symbols-outlined text-[#4edea3] text-[20px]">check_circle</span>
            </div>
          ))}

          {currentSetNumber <= currentExercise.sets && currentExerciseSets.length < currentExercise.sets ? (
            <div className="flex flex-col gap-3 p-3.5 rounded-lg bg-[#262a34] border border-[#4edea3]/40 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#4edea3] animate-pulse" />
                  <span className="font-metric text-xs font-bold text-[#4edea3] uppercase tracking-wider">
                    Current Set {currentSetNumber} of {currentExercise.sets}
                  </span>
                </div>
                <span className="font-metric text-[11px] text-[#86948a]">
                  Target: {currentExercise.target_reps} reps
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <span className="font-metric text-[10px] text-[#86948a] uppercase tracking-wider text-center">
                    Weight (kg)
                  </span>
                  <div className="flex items-center justify-between bg-[#181b25] rounded-lg p-1.5 border border-[#353943]">
                    <button
                      type="button"
                      onClick={() => onSetWeight((prev) => Math.max(0, Number((prev - 2.5).toFixed(1))))}
                      className="w-8 h-8 rounded bg-[#262a34] text-[#dfe2ef] font-bold text-lg flex items-center justify-center active:scale-90"
                    >
                      -
                    </button>
                    <span className="font-metric text-lg font-bold text-[#dfe2ef]">{weight}</span>
                    <button
                      type="button"
                      onClick={() => onSetWeight((prev) => Number((prev + 2.5).toFixed(1)))}
                      className="w-8 h-8 rounded bg-[#262a34] text-[#dfe2ef] font-bold text-lg flex items-center justify-center active:scale-90"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-metric text-[10px] text-[#86948a] uppercase tracking-wider text-center">
                    Reps
                  </span>
                  <div className="flex items-center justify-between bg-[#181b25] rounded-lg p-1.5 border border-[#353943]">
                    <button
                      type="button"
                      onClick={() => onSetReps((prev) => Math.max(1, prev - 1))}
                      className="w-8 h-8 rounded bg-[#262a34] text-[#dfe2ef] font-bold text-lg flex items-center justify-center active:scale-90"
                    >
                      -
                    </button>
                    <span className="font-metric text-lg font-bold text-[#dfe2ef]">{reps}</span>
                    <button
                      type="button"
                      onClick={() => onSetReps((prev) => prev + 1)}
                      className="w-8 h-8 rounded bg-[#262a34] text-[#dfe2ef] font-bold text-lg flex items-center justify-center active:scale-90"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogSet}
                className="w-full h-11 rounded-lg bg-[#4edea3] text-[#003824] font-headline text-sm font-bold flex items-center justify-center gap-2 active:scale-95 transition-all shadow"
              >
                <span className="material-symbols-outlined text-[18px]">check</span>
                <span>LOG SET {currentSetNumber}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3 p-3.5 rounded-lg bg-[#10b981]/10 border border-[#4edea3]/40">
              <span className="material-symbols-outlined text-[#4edea3] text-[22px]">task_alt</span>
              <div className="flex flex-col">
                <span className="font-metric text-xs font-bold text-[#4edea3] uppercase tracking-wider">
                  All {currentExercise.sets} Prescribed Sets Complete
                </span>
                <span className="font-body text-xs text-[#bbcabf]">
                  {currentExIndex < exercises.length - 1
                    ? 'Tap Next Movement below to continue.'
                    : 'Tap Save & Finish Workout below to record your session.'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Actions */}
      <div className="flex gap-2">
        {currentExIndex < exercises.length - 1 && (
          <button
            type="button"
            onClick={onNextExercise}
            className="flex-1 h-12 rounded-xl bg-[#262a34] text-[#dfe2ef] font-headline text-sm font-semibold flex items-center justify-center gap-2 border border-[#353943] active:scale-95"
          >
            <span>Next Movement</span>
            <span className="material-symbols-outlined text-[18px]">skip_next</span>
          </button>
        )}
        <button
          type="button"
          onClick={onFinishSession}
          disabled={isSaving}
          className="flex-1 h-12 rounded-xl bg-[#4edea3] text-[#003824] font-headline text-sm font-bold flex items-center justify-center gap-2 active:scale-95 shadow-md shadow-[#4edea3]/20 disabled:opacity-50"
        >
          <span>{isSaving ? 'Saving...' : 'Save & Finish Workout'}</span>
          <span className="material-symbols-outlined text-[18px]">done_all</span>
        </button>
      </div>
    </div>
  );
}
