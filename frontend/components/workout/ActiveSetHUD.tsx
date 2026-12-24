'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import ExerciseMediaVisual from './ExerciseMediaVisual';
import { AnimatedModal, CollapsePanel } from '@/components/layout/MotionPrimitives';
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
  restTotalSeconds?: number;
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

const EFFORT_OPTIONS = [
  { value: 7.5, label: 'Easy', hint: 'Could do 4+ more reps' },
  { value: 8.5, label: 'Solid', hint: '2–3 reps left in the tank' },
  { value: 9.5, label: 'All-Out', hint: '0–1 reps left—max effort' },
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
  restTotalSeconds,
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
  const [noteOpen, setNoteOpen] = useState(Boolean(sessionNotes));
  const [editingSetNum, setEditingSetNum] = useState<number | null>(null);
  const [editWeight, setEditWeight] = useState<string>('');
  const [editReps, setEditReps] = useState<string>('');
  const [editRpe, setEditRpe] = useState<number>(8.5);
  const [weightStep, setWeightStep] = useState<number>(2.5);
  const holdTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const liveRegionRef = useRef<HTMLSpanElement | null>(null);
  const prevSetsCountRef = useRef<number>(allCompletedSets.length);
  const prevRestRef = useRef<number>(restSeconds);

  const stopHoldRepeat = () => {
    if (holdTimeoutRef.current) {
      clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  const startHoldRepeat = (stepFn: () => void) => {
    stopHoldRepeat();
    stepFn();
    holdTimeoutRef.current = setTimeout(() => {
      holdIntervalRef.current = setInterval(stepFn, 95);
    }, 360);
  };

  useEffect(() => stopHoldRepeat, []);

  useEffect(() => {
    if (allCompletedSets.length > prevSetsCountRef.current) {
      const latest = allCompletedSets[allCompletedSets.length - 1];
      if (latest && liveRegionRef.current) {
        liveRegionRef.current.textContent =
          `Logged set ${latest.set_number}: ${latest.weight_kg} kg for ${latest.reps} reps.`;
      }
    }
    prevSetsCountRef.current = allCompletedSets.length;
  }, [allCompletedSets]);

  useEffect(() => {
    if (prevRestRef.current > 0 && restSeconds === 0 && !isTimerRunning) {
      if (liveRegionRef.current) {
        liveRegionRef.current.textContent = 'Rest timer complete.';
      }
    }
    prevRestRef.current = restSeconds;
  }, [restSeconds, isTimerRunning]);

  const effectiveRestTotal = Math.max(1, restTotalSeconds || currentExercise.rest_seconds || 120);
  const restRatio = Math.max(0, Math.min(1, restSeconds / effectiveRestTotal));
  const ringRadius = 23;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - restRatio);
  const restRingColor =
    restSeconds === 0
      ? '#78FFBD'
      : restSeconds <= 15 && isTimerRunning
      ? '#FFBE61'
      : isTimerRunning
      ? '#2EE59D'
      : '#3C4A41';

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
  const allSetsComplete = allCompletedSets.length >= totalPrescribedSets;
  const activeEffortMeta =
    EFFORT_OPTIONS.find((opt) => Math.abs(rpe - opt.value) < 0.25) || EFFORT_OPTIONS[1];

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
    <div className="flex flex-col w-full gap-gutter-lg">
      {/* Visually hidden live announcer for screen readers */}
      <span ref={liveRegionRef} className="sr-only" role="status" aria-live="polite" aria-atomic="true" />

      {/* Top Task Header + Progress */}
      <div className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={onBackToStaging}
            className="inline-flex items-center gap-gutter-xs min-h-[36px] px-gutter-md py-gutter-xs rounded-full bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-sm hover:bg-surface-container-high transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Plan</span>
          </button>

          <span className="font-label text-label-sm text-on-surface-variant truncate">
            {splitName}
          </span>

          <button
            type="button"
            onClick={() => setShowQueueDrawer(true)}
            aria-label="Open exercise list"
            className="inline-flex items-center gap-gutter-xs min-h-[36px] px-gutter-md py-gutter-xs rounded-full bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-sm hover:bg-surface-container-highest transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-body-md text-primary" aria-hidden="true">
              format_list_numbered
            </span>
            <span className="tabular-nums">
              {currentExIndex + 1} / {exercises.length}
            </span>
          </button>
        </div>

        <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
          <div
            className="h-full rounded-full bg-primary-container transition-all duration-surface-enter ease-surface-enter"
            style={{ width: `${Math.max(progressPct, 6)}%` }}
          />
        </div>
      </div>

      {/* Active Exercise Title & Visual Card */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-start justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs min-w-0">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                {currentExercise.primary_muscle}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                Target: {currentExercise.target_reps} reps • {currentExercise.target_weight_kg} kg
              </span>
            </div>
            <h1 className="font-display text-display-md-mobile text-on-surface text-balance">
              {currentExercise.name}
            </h1>
            {currentExercise.reasoning && (
              <p className="font-body text-body-sm text-on-surface-variant">
                {currentExercise.reasoning}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenSwap}
            aria-label="Swap exercise"
            className="w-10 h-10 rounded-md bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              swap_horiz
            </span>
          </button>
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
      </section>

      {/* Active Set Logger Card */}
      <article className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-lg">
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-primary-container" />
            <h2 className="font-title text-title-md text-on-surface tabular-nums">
              {currentExerciseSets.length >= currentExercise.sets
                ? `All ${currentExercise.sets} sets logged`
                : `Set ${currentSetNumber} of ${currentExercise.sets}`}
            </h2>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs" aria-label="Set progress">
              {Array.from({ length: Math.max(1, currentExercise.sets || 3) }, (_, i) => {
                const n = i + 1;
                const isDone = n <= currentExerciseSets.length;
                const isCurrent = !isDone && n === currentSetNumber;
                return (
                  <span
                    key={`${n}-${isDone ? 'done' : 'todo'}`}
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center font-label text-label-sm tabular-nums transition-colors duration-state-change ${
                      isDone
                        ? 'bg-secondary-container text-on-secondary-container anim-pop'
                        : isCurrent
                        ? 'bg-primary-container text-on-primary-container'
                        : 'bg-surface-container-high text-on-surface-variant'
                    }`}
                  >
                    {isDone ? '✓' : n}
                  </span>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onAddSet}
              className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-sm text-primary font-label text-label-sm hover:bg-surface-container-high"
            >
              + Add
            </button>
          </div>
        </header>

        {/* Already-logged sets with inline edit & undo */}
        {currentExerciseSets.length > 0 && (
          <div className="flex flex-col gap-gutter-xs">
            <AnimatePresence initial={false}>
            {currentExerciseSets.map((s) => {
              const isEditing = editingSetNum === s.set_number;
              return (
                <motion.div
                  key={`${s.exercise_id}-${s.set_number}`}
                  layout
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -12, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
                  className="flex flex-col gap-gutter-sm p-gutter-sm rounded-md bg-secondary-container/35 border border-primary/25"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-sm">
                      <span className="w-6 h-6 rounded-full bg-secondary-container text-on-secondary-container inline-flex items-center justify-center font-label text-label-sm tabular-nums">
                        {s.set_number}
                      </span>
                      <span className="font-mono text-mono-md tabular-nums text-on-surface">
                        {s.weight_kg} kg × {s.reps}
                      </span>
                      <span className="font-label text-label-sm text-primary">
                        • {getEffortLabel(s.rpe)}
                      </span>
                    </div>
                    <div className="flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingSetNum(null) : startInlineEdit(s))}
                        aria-label={`Edit set ${s.set_number}`}
                        className="w-8 h-8 rounded-sm bg-surface-container-high text-on-surface-variant hover:text-on-surface inline-flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined text-body-md">
                          {isEditing ? 'close' : 'edit'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLoggedSet(s.exercise_id, s.set_number)}
                        aria-label={`Remove set ${s.set_number}`}
                        className="w-8 h-8 rounded-sm bg-surface-container-high text-on-surface-variant hover:text-error inline-flex items-center justify-center"
                      >
                        <span className="material-symbols-outlined text-body-md">delete</span>
                      </button>
                    </div>
                  </div>

                  <CollapsePanel isOpen={isEditing}>
                    <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs border-t border-outline-variant">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={editWeight}
                        onChange={(e) => setEditWeight(e.target.value)}
                        aria-label="Edit weight kg"
                        className="w-20 min-h-[36px] px-gutter-sm rounded-sm bg-surface-container-low border border-outline-variant font-mono text-body-sm text-on-surface"
                      />
                      <span className="font-body text-body-sm text-on-surface-variant">kg ×</span>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        value={editReps}
                        onChange={(e) => setEditReps(e.target.value)}
                        aria-label="Edit reps"
                        className="w-16 min-h-[36px] px-gutter-sm rounded-sm bg-surface-container-low border border-outline-variant font-mono text-body-sm text-on-surface"
                      />
                      <select
                        value={editRpe}
                        onChange={(e) => setEditRpe(Number(e.target.value))}
                        aria-label="Edit effort"
                        className="min-h-[36px] px-gutter-sm rounded-sm bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface"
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
                        className="ml-auto min-h-[36px] px-gutter-md rounded-sm bg-primary-container text-on-primary-container font-label text-label-sm"
                      >
                        Save
                      </button>
                    </div>
                  </CollapsePanel>
                </motion.div>
              );
            })}
            </AnimatePresence>
          </div>
        )}

        {currentSetNumber <= currentExercise.sets &&
        currentExerciseSets.length < currentExercise.sets ? (
          <>
            {/* Weight & Reps Steppers */}
            <div className="grid grid-cols-2 gap-gutter-md">
              <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant uppercase">
                    Weight (kg)
                  </span>
                  <button
                    type="button"
                    onClick={() => setWeightStep((prev) => (prev === 2.5 ? 1.25 : 2.5))}
                    aria-label="Toggle weight step increment"
                    className="px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant font-mono text-[10px] text-primary hover:bg-surface-container-highest transition-colors duration-state-change"
                  >
                    ±{weightStep}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-gutter-xs">
                  <button
                    type="button"
                    aria-label={`Decrease weight by ${weightStep} kg`}
                    onPointerDown={() =>
                      startHoldRepeat(() =>
                        onSetWeight((prev) => Math.max(0, Number((prev - weightStep).toFixed(2))))
                      )
                    }
                    onPointerUp={stopHoldRepeat}
                    onPointerLeave={stopHoldRepeat}
                    onPointerCancel={stopHoldRepeat}
                    className="min-w-[44px] min-h-[44px] rounded-sm bg-surface-container-high text-on-surface font-label text-label-sm hover:bg-surface-container-highest active:scale-95 transition-transform duration-state-change select-none touch-none"
                  >
                    -{weightStep}
                  </button>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    value={weight}
                    onChange={(e) =>
                      onSetWeight(() => Math.max(0, Number(e.target.value) || 0))
                    }
                    aria-label="Weight in kilograms"
                    className="w-14 text-center bg-transparent font-mono text-mono-lg tabular-nums text-on-surface outline-none min-w-0"
                  />
                  <button
                    type="button"
                    aria-label={`Increase weight by ${weightStep} kg`}
                    onPointerDown={() =>
                      startHoldRepeat(() =>
                        onSetWeight((prev) => Number((prev + weightStep).toFixed(2)))
                      )
                    }
                    onPointerUp={stopHoldRepeat}
                    onPointerLeave={stopHoldRepeat}
                    onPointerCancel={stopHoldRepeat}
                    className="min-w-[44px] min-h-[44px] rounded-sm bg-surface-container-high text-on-surface font-label text-label-sm hover:bg-surface-container-highest active:scale-95 transition-transform duration-state-change select-none touch-none"
                  >
                    +{weightStep}
                  </button>
                </div>
              </div>

              <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <span className="font-label text-label-sm text-on-surface-variant uppercase">
                  Reps
                </span>
                <div className="flex items-center justify-between gap-gutter-xs">
                  <button
                    type="button"
                    aria-label="Decrease reps"
                    onPointerDown={() =>
                      startHoldRepeat(() => onSetReps((prev) => Math.max(1, prev - 1)))
                    }
                    onPointerUp={stopHoldRepeat}
                    onPointerLeave={stopHoldRepeat}
                    onPointerCancel={stopHoldRepeat}
                    className="min-w-[44px] min-h-[44px] rounded-sm bg-surface-container-high text-on-surface font-label text-label-lg hover:bg-surface-container-highest active:scale-95 transition-transform duration-state-change select-none touch-none"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    value={reps}
                    onChange={(e) =>
                      onSetReps(() => Math.max(1, Math.round(Number(e.target.value) || 1)))
                    }
                    aria-label="Reps completed"
                    className="w-12 text-center bg-transparent font-mono text-mono-lg tabular-nums text-on-surface outline-none min-w-0"
                  />
                  <button
                    type="button"
                    aria-label="Increase reps"
                    onPointerDown={() => startHoldRepeat(() => onSetReps((prev) => prev + 1))}
                    onPointerUp={stopHoldRepeat}
                    onPointerLeave={stopHoldRepeat}
                    onPointerCancel={stopHoldRepeat}
                    className="min-w-[44px] min-h-[44px] rounded-sm bg-surface-container-high text-on-surface font-label text-label-lg hover:bg-surface-container-highest active:scale-95 transition-transform duration-state-change select-none touch-none"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Effort Selector */}
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-sm text-on-surface-variant uppercase">
                  How did it feel?
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  {activeEffortMeta.hint}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-gutter-sm" role="group" aria-label="Set effort">
                {EFFORT_OPTIONS.map((opt) => {
                  const active = Math.abs(rpe - opt.value) < 0.25;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSetRpe(opt.value)}
                      className={`min-h-[44px] rounded-md border font-label text-label-lg transition-colors duration-state-change ${
                        active
                          ? 'bg-secondary-container text-on-secondary-container border-primary'
                          : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Single Primary Green CTA */}
            <footer>
              <button
                type="button"
                onClick={onLogSet}
                className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-xl py-gutter-md rounded-md bg-primary-container text-on-primary-container font-label text-label-lg transition-all duration-state-change hover:opacity-90 active:scale-[0.98]"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  check
                </span>
                <span>Log Set {currentSetNumber}</span>
              </button>
            </footer>
          </>
        ) : (
          <div className="flex items-center justify-between gap-gutter-md p-gutter-md rounded-md bg-secondary-container/40 border border-primary/40">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-primary text-[22px]" aria-hidden="true">
                task_alt
              </span>
              <div className="flex flex-col">
                <span className="font-label text-label-lg text-on-surface">
                  All {currentExercise.sets} sets logged
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Tap Next, open the exercise list, or finish below.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onAddSet}
              className="shrink-0 min-h-[36px] px-gutter-md rounded-md bg-surface-container-high text-primary border border-outline-variant font-label text-label-sm"
            >
              +1 set
            </button>
          </div>
        )}
      </article>

      {/* Compact Rest Timer with SVG Countdown Ring */}
      <section className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 56 56" className="w-14 h-14 -rotate-90" aria-hidden="true">
              <circle
                cx="28"
                cy="28"
                r={ringRadius}
                fill="none"
                stroke="#242C26"
                strokeWidth="4"
              />
              <circle
                cx="28"
                cy="28"
                r={ringRadius}
                fill="none"
                stroke={restRingColor}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                style={{ transition: 'stroke-dashoffset 450ms linear, stroke 220ms ease-out' }}
              />
            </svg>
            <span
              className={`absolute material-symbols-outlined text-title-md transition-colors duration-200 ${
                restSeconds === 0
                  ? 'text-primary anim-pop'
                  : restSeconds <= 15 && isTimerRunning
                  ? 'text-tertiary'
                  : isTimerRunning
                  ? 'text-primary'
                  : 'text-on-surface-variant'
              }`}
              aria-hidden="true"
            >
              {restSeconds === 0 ? 'notifications_active' : 'timer'}
            </span>
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-gutter-sm">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">
                Rest timer
              </span>
              <button
                type="button"
                onClick={onToggleAutoStartRest}
                className="font-label text-label-sm text-primary hover:underline"
              >
                Auto {autoStartRest ? 'on' : 'off'}
              </button>
            </div>
            <span
              className={`font-mono text-mono-lg tabular-nums transition-colors duration-200 ${
                restSeconds <= 15 && isTimerRunning
                  ? 'text-tertiary'
                  : isTimerRunning
                  ? 'text-primary'
                  : 'text-on-surface'
              }`}
            >
              {formatTimer(restSeconds)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={onToggleTimer}
            className={`inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded-md border font-label text-label-lg active:scale-95 transition-all duration-state-change ${
              isTimerRunning
                ? 'bg-secondary-container text-on-secondary-container border-primary'
                : 'bg-surface-container-high text-on-surface border-outline-variant hover:bg-surface-container-highest'
            }`}
          >
            {isTimerRunning ? 'Pause' : 'Start'}
          </button>

          <button
            type="button"
            onClick={() => onAddRestTime(30)}
            className="inline-flex items-center justify-center min-h-[44px] px-gutter-md py-gutter-sm rounded-md bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-sm hover:bg-surface-container-highest"
          >
            +30s
          </button>

          <button
            type="button"
            onClick={onResetTimer}
            aria-label="Reset rest timer"
            className="inline-flex items-center justify-center w-[44px] h-[44px] rounded-md bg-surface-container-high text-on-surface border border-outline-variant hover:bg-surface-container-highest active:scale-95 transition-transform duration-state-change"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              refresh
            </span>
          </button>
        </div>
      </section>

      {/* Collapsible Session Note */}
      <section className="flex flex-col gap-gutter-sm">
        <button
          type="button"
          aria-expanded={noteOpen}
          onClick={() => setNoteOpen((prev) => !prev)}
          className="self-start inline-flex items-center gap-gutter-xs py-gutter-xs text-on-surface-variant font-label text-label-sm hover:text-on-surface"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            edit_note
          </span>
          <span>Add session note (optional)</span>
        </button>

        <CollapsePanel isOpen={noteOpen}>
          <input
            type="text"
            value={sessionNotes}
            onChange={(e) => onChangeSessionNotes(e.target.value)}
            maxLength={240}
            placeholder="e.g., Shoulder felt great, ready to increase weight next week"
            className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-sm focus:border-primary focus:outline-none"
          />
        </CollapsePanel>
      </section>

      {/* Bottom Exercise Navigation */}
      <footer className="pt-gutter-md border-t border-outline-variant flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          {exercises.length > 1 && (
            <>
              <button
                type="button"
                onClick={onPrevExercise}
                disabled={currentExIndex === 0}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg py-gutter-sm rounded-md bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-lg disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  skip_previous
                </span>
                <span>Prev</span>
              </button>
              <button
                type="button"
                onClick={onNextExercise}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg py-gutter-sm rounded-md bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-lg hover:bg-surface-container-highest"
              >
                <span>Next</span>
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  skip_next
                </span>
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onFinishSession}
          disabled={isSaving}
          className={`inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg py-gutter-sm rounded-md font-label text-label-lg transition-all duration-state-change disabled:opacity-50 ${
            allSetsComplete
              ? 'bg-primary-container text-on-primary-container hover:opacity-90'
              : 'bg-surface-container text-on-surface-variant border border-outline-variant hover:bg-surface-container-high hover:text-on-surface'
          }`}
        >
          <span>{isSaving ? 'Saving...' : 'Finish'}</span>
        </button>
      </footer>

      {/* In-Workout Exercise List Drawer */}
      <AnimatedModal
        isOpen={showQueueDrawer}
        onClose={() => setShowQueueDrawer(false)}
        variant="sheet"
        zIndexClass="z-[70]"
        maxWidthClass="max-w-md"
        ariaLabelledBy="queue-drawer-title"
      >
        <div className="w-full bg-surface-container border-t sm:border border-outline-variant rounded-t-xl sm:rounded-lg p-gutter-xl pb-safe max-h-[82vh] flex flex-col gap-gutter-md shadow-2xl">
          <div className="w-10 h-1 rounded-full bg-outline-variant mx-auto sm:hidden shrink-0" />
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-primary">format_list_numbered</span>
              <div>
                <h3 id="queue-drawer-title" className="font-headline text-headline-md text-on-surface">Exercise list</h3>
                  <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    {allCompletedSets.length}/{totalPrescribedSets} sets logged • Reorder or jump
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowQueueDrawer(false)}
                className="w-9 h-9 rounded-full bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center"
                aria-label="Close queue drawer"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-gutter-sm overflow-y-auto pr-1">
              {exercises.map((ex, idx) => {
                const doneCount = allCompletedSets.filter(
                  (s) => s.exercise_id === ex.exercise_id
                ).length;
                const targetCount = ex.sets || 3;
                const statusLabel =
                  doneCount >= targetCount
                    ? `Done ${doneCount}/${targetCount}`
                    : doneCount > 0
                    ? `In progress ${doneCount}/${targetCount}`
                    : `Pending ${doneCount}/${targetCount}`;
                const isActive = idx === currentExIndex;

                return (
                  <motion.div
                    layout
                    key={ex.exercise_id || `${idx}`}
                    transition={{ layout: { type: 'spring', stiffness: 420, damping: 34 } }}
                    className={`flex items-center justify-between gap-gutter-sm p-gutter-md rounded-md border ${
                      isActive
                        ? 'bg-secondary-container/40 border-primary/50'
                        : doneCount >= targetCount
                        ? 'bg-secondary-container/20 border-secondary/30'
                        : 'bg-surface-container-low border-outline-variant'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-gutter-xs">
                        <span className="font-mono text-body-sm font-bold text-primary tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="font-title text-title-md text-on-surface truncate">
                          {ex.name}
                        </span>
                      </div>
                      <span
                        className={`font-body text-body-sm ${
                          doneCount >= targetCount
                            ? 'text-primary'
                            : doneCount > 0
                            ? 'text-tertiary'
                            : 'text-on-surface-variant'
                        }`}
                      >
                        {statusLabel} • {ex.primary_muscle}
                      </span>
                    </div>

                    <div className="flex items-center gap-gutter-xs shrink-0">
                      <button
                        type="button"
                        onClick={() => onMoveExercise(idx, 'up')}
                        disabled={idx === 0}
                        aria-label={`Move ${ex.name} up`}
                        className="w-8 h-8 rounded-sm bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center disabled:opacity-30"
                      >
                        <span className="material-symbols-outlined text-body-md">arrow_upward</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveExercise(idx, 'down')}
                        disabled={idx === exercises.length - 1}
                        aria-label={`Move ${ex.name} down`}
                        className="w-8 h-8 rounded-sm bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center disabled:opacity-30"
                      >
                        <span className="material-symbols-outlined text-body-md">arrow_downward</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectExercise(idx);
                          setShowQueueDrawer(false);
                        }}
                        className="min-h-[32px] px-gutter-sm rounded-sm bg-primary-container text-on-primary-container font-label text-label-sm active:scale-95"
                      >
                        Do now
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
      </AnimatedModal>
    </div>
  );
}
