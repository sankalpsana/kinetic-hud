'use client';

import { useState } from 'react';
import ExerciseMediaVisual from './ExerciseMediaVisual';
import type { CompletedSet, ExerciseItem } from '@/types/workout';

interface ActiveSetHUDProps {
  splitName: string;
  exercises: ExerciseItem[];
  currentExIndex: number;
  currentExercise: ExerciseItem;
  currentSetNumber: number;
  currentExerciseSets: CompletedSet[];
  allCompletedSets: CompletedSet[];
  weight: number;
  reps: number;
  rpe: number;
  restSeconds: number;
  isTimerRunning: boolean;
  autoStartRest: boolean;
  isSaving: boolean;
  sessionNotes: string;
  onChangeSessionNotes: (val: string) => void;
  onSetWeight: (updater: (prev: number) => number) => void;
  onSetReps: (updater: (prev: number) => number) => void;
  onSetRpe: (val: number) => void;
  onToggleAutoStartRest: () => void;
  onToggleTimer: () => void;
  onAddRestTime: (seconds: number) => void;
  onResetTimer: () => void;
  onBackToStaging: () => void;
  onOpenSwap: () => void;
  onExpandExercise: () => void;
  onMoveExercise: (index: number, direction: 'up' | 'down') => void;
  onSelectExercise: (index: number) => void;
  onLogSet: () => void;
  onEditLoggedSet: (
    exerciseId: string,
    setNumber: number,
    patch: { weight_kg: number; reps: number; rpe: number }
  ) => void;
  onDeleteLoggedSet: (exerciseId: string, setNumber: number) => void;
  onAddSet: () => void;
  onPrevExercise: () => void;
  onNextExercise: () => void;
  onFinishSession: () => void;
}

function formatStabilityLabel(tier?: string): string {
  const t = (tier || 'S').toUpperCase();
  if (t === 'S' || t === 'A') return 'High Stability';
  if (t === 'B') return 'Moderate Stability';
  return 'Free-Motion';
}

function formatBiasLabel(profile?: string): string {
  const p = (profile || 'lengthened').toLowerCase();
  if (p === 'shortened') return 'Peak Squeeze';
  if (p === 'even') return 'Even Tension';
  return 'Deep Stretch';
}

const EFFORT_OPTIONS = [
  { value: 7.5, label: 'Easy' },
  { value: 8.5, label: 'Solid' },
  { value: 9.5, label: 'All-Out' },
];

function getEffortLabel(rpeVal?: number): string {
  const val = rpeVal ?? 8.5;
  if (val <= 7.75) return 'Easy';
  if (val >= 9.25) return 'All-Out';
  return 'Solid';
}

export default function ActiveSetHUD({
  splitName,
  exercises,
  currentExIndex,
  currentExercise,
  currentSetNumber,
  currentExerciseSets,
  allCompletedSets,
  weight,
  reps,
  rpe,
  restSeconds,
  isTimerRunning,
  autoStartRest,
  isSaving,
  sessionNotes,
  onChangeSessionNotes,
  onSetWeight,
  onSetReps,
  onSetRpe,
  onToggleAutoStartRest,
  onToggleTimer,
  onAddRestTime,
  onResetTimer,
  onBackToStaging,
  onOpenSwap,
  onExpandExercise,
  onMoveExercise,
  onSelectExercise,
  onLogSet,
  onEditLoggedSet,
  onDeleteLoggedSet,
  onAddSet,
  onPrevExercise,
  onNextExercise,
  onFinishSession,
}: ActiveSetHUDProps) {
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [editingSetNum, setEditingSetNum] = useState<number | null>(null);
  const [editWeight, setEditWeight] = useState<string>('');
  const [editReps, setEditReps] = useState<string>('');
  const [editRpe, setEditRpe] = useState<number>(8.5);

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const totalPrescribedSets = Math.max(
    1,
    exercises.reduce((sum, ex) => sum + (ex.sets || 3), 0)
  );
  const progressPct = Math.min(100, Math.round((allCompletedSets.length / totalPrescribedSets) * 100));

  const startInlineEdit = (s: CompletedSet) => {
    setEditingSetNum(s.set_number);
    setEditWeight(String(s.weight_kg));
    setEditReps(String(s.reps));
    setEditRpe(s.rpe || 8.5);
  };

  const saveInlineEdit = (exerciseId: string, setNumber: number) => {
    const parsedW = Math.max(0, Number(editWeight) || 0);
    const parsedR = Math.max(1, Math.round(Number(editReps) || 1));
    onEditLoggedSet(exerciseId, setNumber, {
      weight_kg: Number(parsedW.toFixed(2)),
      reps: parsedR,
      rpe: editRpe,
    });
    setEditingSetNum(null);
  };

  return (
    <div className="flex flex-col w-full gap-4">
      {/* Active Session Progress & Stage/List Switcher */}
      <div className="flex flex-col gap-2 bg-[#1c1f29] rounded-xl p-4 border border-[#1F2937] shadow-sm">
        <span className="font-headline text-[17px] text-[#dfe2ef] font-semibold leading-snug">
          {splitName}
        </span>
        <div className="flex items-center justify-between gap-2">
          <span className="font-body text-[12px] text-[#bbcabf] truncate min-w-0">
            {currentExercise.primary_muscle} • {formatStabilityLabel(currentExercise.stability_tier)}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onBackToStaging}
              className="font-metric text-[11px] text-[#bbcabf] hover:text-[#dfe2ef] px-2.5 py-1 rounded-md bg-[#262a34] border border-[#353943] whitespace-nowrap"
            >
              Staging
            </button>
            <button
              type="button"
              onClick={() => setShowQueueDrawer(true)}
              aria-label="Open exercise list"
              className="flex items-center gap-1 font-metric text-[11px] text-[#4edea3] font-bold px-2.5 py-1 rounded-full bg-[#4edea3]/10 border border-[#4edea3]/30 hover:bg-[#4edea3]/20 active:scale-95 transition-all whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">format_list_numbered</span>
              <span>
                {currentExIndex + 1}/{exercises.length} List
              </span>
            </button>
          </div>
        </div>
        <div className="w-full h-1.5 bg-[#31353f] rounded-full overflow-hidden mt-0.5">
          <div
            className="h-full bg-[#4edea3] rounded-full transition-all duration-300"
            style={{ width: `${Math.max(progressPct, 4)}%` }}
          />
        </div>
      </div>

      {/* Rest Timer */}
      <div className="sticky top-hud z-30 flex flex-col gap-2.5 bg-[#262a34]/95 backdrop-blur-md px-4 py-3 rounded-xl border border-[#353943]/40 shadow-lg">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex items-center justify-center w-9 h-9 rounded-full shrink-0 ${
                isTimerRunning ? 'bg-[#4edea3]/20 text-[#4edea3] animate-pulse' : 'bg-[#353943] text-[#bbcabf]'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">
                {isTimerRunning ? 'timer' : 'timer_off'}
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-metric text-[10px] text-[#86948a] uppercase tracking-wider whitespace-nowrap">
                {isTimerRunning ? 'Rest Countdown' : 'Rest Timer'}
              </span>
              <span
                className={`font-metric text-[22px] font-bold leading-tight whitespace-nowrap ${
                  isTimerRunning ? 'text-[#4edea3]' : 'text-[#dfe2ef]'
                }`}
              >
                {formatTimer(restSeconds)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleAutoStartRest}
            className={`font-metric text-[10px] px-2.5 py-1 rounded-full border uppercase font-bold whitespace-nowrap shrink-0 transition-colors ${
              autoStartRest
                ? 'bg-[#4edea3]/15 text-[#4edea3] border-[#4edea3]/35'
                : 'bg-[#181b25] text-[#86948a] border-[#353943]'
            }`}
          >
            Auto: {autoStartRest ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-[#353943]/50">
          <button
            type="button"
            onClick={onToggleTimer}
            className={`flex-1 h-9 px-3 rounded-lg font-metric text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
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
            className="h-9 px-3.5 rounded-lg bg-[#353943] text-[#dfe2ef] font-metric text-xs font-semibold active:scale-95 transition-all hover:bg-[#31353f] whitespace-nowrap"
          >
            +30s
          </button>
          <button
            type="button"
            onClick={onResetTimer}
            aria-label="Reset timer"
            className="flex items-center justify-center w-9 h-9 rounded-lg bg-[#353943] text-[#bbcabf] hover:text-[#dfe2ef] active:scale-95 transition-all shrink-0"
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
              {formatBiasLabel(currentExercise.resistance_profile)}
            </span>
            {currentExercise.tempo_recommendation && (
              <span className="font-metric text-[10px] text-[#ffb95f] uppercase font-semibold px-2 py-0.5 rounded bg-[#ffb95f]/10 border border-[#ffb95f]/20">
                ⏱ {currentExercise.tempo_recommendation}
              </span>
            )}
          </div>
          {currentExercise.reasoning && (
            <p className="font-body text-[11px] text-[#4edea3]/90 bg-[#4edea3]/5 px-2.5 py-1.5 rounded-lg border border-[#4edea3]/15 mt-0.5">
              {currentExercise.reasoning}
            </p>
          )}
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
              Set Matrix ({currentExerciseSets.length}/{currentExercise.sets})
            </span>
            <button
              type="button"
              onClick={onAddSet}
              className="font-metric text-[10px] text-[#4edea3] hover:text-[#dfe2ef] uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-[#4edea3]/10 border border-[#4edea3]/25"
            >
              + Add Set
            </button>
          </div>

          {currentExerciseSets.map((s, idx) => {
            const isEditing = editingSetNum === s.set_number;
            return (
              <div
                key={`${s.exercise_id}-${s.set_number}-${idx}`}
                className="flex flex-col gap-2 p-3 rounded-lg bg-[#10b981]/10 border border-[#10b981]/30 transition-all"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-[#4edea3] text-[#003824] flex items-center justify-center font-metric text-xs font-bold shrink-0">
                      {s.set_number}
                    </div>
                    <div className="flex flex-col">
                      <span className="font-metric text-[14px] text-[#dfe2ef] font-semibold">
                        {s.weight_kg} kg × {s.reps} reps
                      </span>
                      <span className="font-metric text-[10px] text-[#4edea3]">
                        {getEffortLabel(s.rpe)} • Logged
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingSetNum(null) : startInlineEdit(s))}
                      aria-label={`Edit set ${s.set_number}`}
                      className="w-7 h-7 rounded bg-[#262a34] text-[#bbcabf] hover:text-[#4edea3] flex items-center justify-center"
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        {isEditing ? 'close' : 'edit'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLoggedSet(s.exercise_id, s.set_number)}
                      aria-label={`Remove set ${s.set_number}`}
                      className="w-7 h-7 rounded bg-[#262a34] text-[#bbcabf] hover:text-[#ffb4ab] flex items-center justify-center"
                    >
                      <span className="material-symbols-outlined text-[15px]">delete</span>
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#10b981]/20">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={editWeight}
                      onChange={(e) => setEditWeight(e.target.value)}
                      className="w-20 h-8 px-2 rounded bg-[#0f131c] border border-[#353943] font-metric text-xs text-[#dfe2ef]"
                      aria-label="Edit weight kg"
                    />
                    <span className="font-metric text-[10px] text-[#86948a]">kg ×</span>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={editReps}
                      onChange={(e) => setEditReps(e.target.value)}
                      className="w-16 h-8 px-2 rounded bg-[#0f131c] border border-[#353943] font-metric text-xs text-[#dfe2ef]"
                      aria-label="Edit reps"
                    />
                    <select
                      value={editRpe}
                      onChange={(e) => setEditRpe(Number(e.target.value))}
                      aria-label="Edit Effort"
                      className="h-8 px-2 rounded bg-[#0f131c] border border-[#353943] font-metric text-[11px] text-[#dfe2ef]"
                    >
                      {EFFORT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => saveInlineEdit(s.exercise_id, s.set_number)}
                      className="ml-auto h-8 px-3 rounded bg-[#4edea3] text-[#003824] font-metric text-xs font-bold"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>
            );
          })}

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

              {/* Weight & Reps 2-Column Stepper + Full-Width Effort Selector */}
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <span className="font-metric text-[10px] text-[#86948a] uppercase tracking-wider">
                      WEIGHT (KG)
                    </span>
                    <div className="flex items-center justify-between bg-[#181b25] rounded-lg p-1.5 border border-[#353943]">
                      <button
                        type="button"
                        onClick={() => onSetWeight((prev) => Math.max(0, Number((prev - 2.5).toFixed(2))))}
                        className="h-8 px-2 rounded bg-[#262a34] text-[#dfe2ef] font-metric font-bold text-xs active:scale-90 shrink-0"
                      >
                        -2.5
                      </button>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={weight}
                        onChange={(e) => onSetWeight(() => Math.max(0, Number(e.target.value) || 0))}
                        aria-label="Weight in kilograms"
                        className="w-12 text-center bg-transparent font-metric text-lg font-bold text-[#dfe2ef] outline-none min-w-0"
                      />
                      <button
                        type="button"
                        onClick={() => onSetWeight((prev) => Number((prev + 2.5).toFixed(2)))}
                        className="h-8 px-2 rounded bg-[#262a34] text-[#dfe2ef] font-metric font-bold text-xs active:scale-90 shrink-0"
                      >
                        +2.5
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="font-metric text-[10px] text-[#86948a] uppercase tracking-wider">
                      Reps
                    </span>
                    <div className="flex items-center justify-between bg-[#181b25] rounded-lg p-1.5 border border-[#353943]">
                      <button
                        type="button"
                        onClick={() => onSetReps((prev) => Math.max(1, prev - 1))}
                        className="w-8 h-8 rounded bg-[#262a34] text-[#dfe2ef] font-bold text-lg flex items-center justify-center active:scale-90 shrink-0"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        value={reps}
                        onChange={(e) => onSetReps(() => Math.max(1, Math.round(Number(e.target.value) || 1)))}
                        aria-label="Reps completed"
                        className="w-12 text-center bg-transparent font-metric text-lg font-bold text-[#dfe2ef] outline-none min-w-0"
                      />
                      <button
                        type="button"
                        onClick={() => onSetReps((prev) => prev + 1)}
                        className="w-8 h-8 rounded bg-[#262a34] text-[#dfe2ef] font-bold text-lg flex items-center justify-center active:scale-90 shrink-0"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* Full-Width Plain-English Effort Selector */}
                <div className="flex flex-col gap-1">
                  <span className="font-metric text-[10px] text-[#86948a] uppercase tracking-wider">
                    Effort
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 bg-[#181b25] rounded-lg p-1 border border-[#353943]">
                    {EFFORT_OPTIONS.map((opt) => {
                      const active = Math.abs(rpe - opt.value) < 0.25;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onSetRpe(opt.value)}
                          className={`h-9 rounded-md font-metric text-xs font-bold transition-all ${
                            active
                              ? opt.value >= 9.5
                                ? 'bg-[#ffb95f] text-[#281800]'
                                : 'bg-[#4edea3] text-[#003824]'
                              : 'text-[#bbcabf] hover:text-[#dfe2ef]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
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
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-[#10b981]/10 border border-[#4edea3]/40">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-[#4edea3] text-[22px]">task_alt</span>
                <div className="flex flex-col">
                  <span className="font-metric text-xs font-bold text-[#4edea3] uppercase tracking-wider">
                    All {currentExercise.sets} Prescribed Sets Complete
                  </span>
                  <span className="font-body text-xs text-[#bbcabf]">
                    Use Queue, Next, or Save &amp; Finish Workout below.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onAddSet}
                className="shrink-0 font-metric text-[10px] font-bold px-2.5 py-1.5 rounded bg-[#262a34] text-[#4edea3] border border-[#4edea3]/30"
              >
                +1 Set
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Optional Session Note */}
      <div className="bg-[#181b25] border border-[#2b3548] rounded-xl px-3.5 py-2.5">
        <label
          htmlFor="session-note-input"
          className="block font-metric text-[10px] font-semibold uppercase tracking-wider text-[#86948a] mb-1.5"
        >
          Session Note (optional)
        </label>
        <input
          id="session-note-input"
          type="text"
          value={sessionNotes}
          onChange={(e) => onChangeSessionNotes(e.target.value)}
          maxLength={240}
          placeholder="e.g. Cable curl felt great, knee tight on squats"
          className="w-full bg-[#111520] border border-[#2b3548] focus:border-[#4edea3] rounded-lg px-3 py-2 text-xs text-[#dfe2ef] placeholder-[#68746d] outline-none transition-colors"
        />
      </div>

      {/* Bottom Actions */}
      <div className="flex gap-2">
        {exercises.length > 1 && (
          <>
            <button
              type="button"
              onClick={onPrevExercise}
              disabled={currentExIndex === 0}
              className="h-12 px-3 rounded-xl bg-[#262a34] text-[#dfe2ef] font-headline text-xs font-semibold flex items-center justify-center gap-1 border border-[#353943] active:scale-95 disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[18px]">skip_previous</span>
              <span>Prev</span>
            </button>
            <button
              type="button"
              onClick={onNextExercise}
              className="h-12 px-3.5 rounded-xl bg-[#262a34] text-[#dfe2ef] font-headline text-xs font-semibold flex items-center justify-center gap-1 border border-[#353943] active:scale-95"
            >
              <span>Next</span>
              <span className="material-symbols-outlined text-[18px]">skip_next</span>
            </button>
          </>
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

      {/* In-Workout Movement Queue Bottom Sheet Drawer */}
      {showQueueDrawer && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowQueueDrawer(false)}
        >
          <div
            className="w-full max-w-lg bg-[#161a26] border-t sm:border border-[#2b3548] rounded-t-2xl sm:rounded-2xl p-5 pb-safe max-h-[82vh] flex flex-col gap-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#4edea3]">format_list_numbered</span>
                <div>
                  <h3 className="font-headline text-base font-bold text-[#dfe2ef]">Exercise List</h3>
                  <span className="font-metric text-[10px] text-[#86948a]">
                    {allCompletedSets.length}/{totalPrescribedSets} sets complete • Reorder or jump to any movement
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowQueueDrawer(false)}
                className="w-8 h-8 rounded-lg bg-[#262a34] text-[#bbcabf] hover:text-[#dfe2ef] flex items-center justify-center"
                aria-label="Close queue drawer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-2 overflow-y-auto pr-1">
              {exercises.map((ex, idx) => {
                const doneCount = allCompletedSets.filter((s) => s.exercise_id === ex.exercise_id).length;
                const targetCount = ex.sets || 3;
                const statusLabel =
                  doneCount >= targetCount
                    ? `Done ${doneCount}/${targetCount}`
                    : doneCount > 0
                    ? `In Progress ${doneCount}/${targetCount}`
                    : `Pending ${doneCount}/${targetCount}`;
                const isActive = idx === currentExIndex;

                return (
                  <div
                    key={`${ex.exercise_id}-${idx}`}
                    className={`flex items-center justify-between gap-2 p-3 rounded-xl border ${
                      isActive
                        ? 'bg-[#1c2530] border-[#4edea3]/50'
                        : doneCount >= targetCount
                        ? 'bg-[#10b981]/10 border-[#10b981]/30'
                        : 'bg-[#1c1f29] border-[#262a34]'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-metric text-xs font-bold text-[#4edea3]">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="font-headline text-sm font-semibold text-[#dfe2ef] truncate">
                          {ex.name}
                        </span>
                        {isActive && (
                          <span className="font-metric text-[9px] px-1.5 py-0.5 rounded bg-[#4edea3] text-[#003824] font-bold shrink-0">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span
                          className={`font-metric text-[10px] font-semibold ${
                            doneCount >= targetCount
                              ? 'text-[#4edea3]'
                              : doneCount > 0
                              ? 'text-[#ffb95f]'
                              : 'text-[#86948a]'
                          }`}
                        >
                          {statusLabel}
                        </span>
                        <span className="font-metric text-[10px] text-[#86948a]">• {ex.primary_muscle}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMoveExercise(idx, 'up')}
                        disabled={idx === 0}
                        aria-label={`Move ${ex.name} up`}
                        className="w-7 h-7 rounded bg-[#262a34] text-[#bbcabf] hover:text-[#dfe2ef] flex items-center justify-center disabled:opacity-30"
                      >
                        <span className="material-symbols-outlined text-[15px]">arrow_upward</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveExercise(idx, 'down')}
                        disabled={idx === exercises.length - 1}
                        aria-label={`Move ${ex.name} down`}
                        className="w-7 h-7 rounded bg-[#262a34] text-[#bbcabf] hover:text-[#dfe2ef] flex items-center justify-center disabled:opacity-30"
                      >
                        <span className="material-symbols-outlined text-[15px]">arrow_downward</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectExercise(idx);
                          setShowQueueDrawer(false);
                        }}
                        className="h-7 px-2.5 rounded bg-[#4edea3] text-[#003824] font-metric text-[10px] font-bold uppercase active:scale-95"
                      >
                        Do Now
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
