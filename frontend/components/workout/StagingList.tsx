'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import ExerciseMediaVisual from './ExerciseMediaVisual';
import { CollapsePanel } from '@/components/layout/MotionPrimitives';
import type { CompletedSet, ExerciseItem } from '@/types/workout';

interface StagingListProps {
  splitName: string;
  focusSubtitle: string;
  coachRationale?: string;
  adjustmentSummary?: string;
  exercises: ExerciseItem[];
  completedSets?: CompletedSet[];
  currentExIndex?: number;
  onMoveExercise: (index: number, direction: 'up' | 'down') => void;
  onOpenSwap: (index: number) => void;
  onExpandExercise: (exercise: ExerciseItem) => void;
  onDoNow?: (index: number) => void;
  onStartWorkout: () => void;
}

export default function StagingList({
  splitName,
  focusSubtitle,
  coachRationale,
  adjustmentSummary,
  exercises,
  completedSets = [],
  currentExIndex = 0,
  onMoveExercise,
  onOpenSwap,
  onExpandExercise,
  onDoNow,
  onStartWorkout,
}: StagingListProps) {
  const [showRationale, setShowRationale] = useState(false);
  const hasMidSessionProgress = completedSets.length > 0;
  const totalEstimatedMins = Math.max(
    15,
    Math.round(
      exercises.reduce((sum, ex) => sum + (ex.sets || 3) * (((ex.rest_seconds || 120) / 60) + 1), 0)
    )
  );

  return (
    <div className="flex flex-col w-full gap-gutter-lg">
      {/* Workout Summary + Progressive Disclosure Coach Rationale */}
      <article className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-sm text-primary uppercase tabular-nums">
              {exercises.length} exercises • ~{totalEstimatedMins} min
            </span>
            {adjustmentSummary && (
              <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm truncate max-w-[55%]">
                Adjusted for today
              </span>
            )}
          </div>
          <h1 className="font-display text-display-md-mobile text-on-surface text-balance">
            {splitName}
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant text-pretty">
            {focusSubtitle}
          </p>
        </header>

        {(coachRationale || adjustmentSummary) && (
          <div className="pt-gutter-sm border-t border-outline-variant">
            <button
              type="button"
              aria-expanded={showRationale}
              onClick={() => setShowRationale((prev) => !prev)}
              className="w-full flex items-center justify-between gap-gutter-sm text-left"
            >
              <div className="flex items-center gap-gutter-xs">
                <span className="material-symbols-outlined text-body-md text-primary" aria-hidden="true">
                  auto_awesome
                </span>
                <span className="font-label text-label-sm text-on-surface">
                  Why Smart Coach picked this plan
                </span>
              </div>
              <span className="material-symbols-outlined text-title-md text-on-surface-variant" aria-hidden="true">
                {showRationale ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            <CollapsePanel isOpen={showRationale}>
              <div className="mt-gutter-sm flex flex-col gap-gutter-xs">
                {coachRationale && (
                  <p className="font-body text-body-sm text-on-surface-variant text-pretty leading-relaxed">
                    {coachRationale}
                  </p>
                )}
                {adjustmentSummary && (
                  <p className="font-body text-body-sm text-tertiary text-pretty">
                    {adjustmentSummary}
                  </p>
                )}
              </div>
            </CollapsePanel>
          </div>
        )}
      </article>

      {/* Prescribed Movements Cards */}
      <div className="flex flex-col gap-gutter-lg">
        {exercises.map((ex, idx) => {
          const exDone = completedSets.filter((s) => s.exercise_id === ex.exercise_id).length;
          const isExComplete = exDone >= (ex.sets || 3);
          const isCurrent = idx === currentExIndex;

          return (
            <motion.article
              layout
              key={ex.exercise_id || `${idx}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                layout: { type: 'spring', stiffness: 420, damping: 34 },
                opacity: { duration: 0.2, delay: Math.min(idx * 0.04, 0.24) },
                y: { duration: 0.22, delay: Math.min(idx * 0.04, 0.24), ease: [0.2, 0, 0, 1] },
              }}
              className={`rounded-lg bg-surface-container border overflow-hidden flex flex-col ${
                isCurrent && hasMidSessionProgress
                  ? 'border-primary/60'
                  : isExComplete
                  ? 'border-secondary/60'
                  : 'border-outline-variant'
              }`}
            >
              <div className="p-gutter-lg pb-gutter-md flex items-start justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs min-w-0">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <span className="font-mono text-mono-md tabular-nums text-primary">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                      {ex.primary_muscle}
                    </span>
                    {hasMidSessionProgress && (
                      <span
                        className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                          isExComplete
                            ? 'bg-secondary-container text-primary'
                            : exDone > 0
                            ? 'bg-tertiary-container/20 text-tertiary'
                            : 'bg-surface-container-high text-on-surface-variant'
                        }`}
                      >
                        {isExComplete
                          ? `Done ${exDone}/${ex.sets}`
                          : exDone > 0
                          ? `${exDone}/${ex.sets} done`
                          : `0/${ex.sets} left`}
                      </span>
                    )}
                  </div>
                  <h2 className="font-headline text-headline-md text-on-surface break-words">
                    {ex.name}
                  </h2>
                </div>

                {/* Keep Reorder & Swap Controls */}
                <div className="flex items-center gap-gutter-xs shrink-0">
                  {hasMidSessionProgress && onDoNow && (
                    <button
                      type="button"
                      onClick={() => onDoNow(idx)}
                      className="min-h-[36px] px-gutter-sm rounded-md bg-secondary-container text-on-secondary-container border border-primary/40 font-label text-label-sm hover:opacity-90"
                    >
                      Do now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onMoveExercise(idx, 'up')}
                    disabled={idx === 0}
                    aria-label={`Move ${ex.name} up`}
                    className="w-9 h-9 rounded-md bg-surface-container-high border border-outline-variant text-on-surface-variant inline-flex items-center justify-center hover:text-on-surface disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      arrow_upward
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveExercise(idx, 'down')}
                    disabled={idx === exercises.length - 1}
                    aria-label={`Move ${ex.name} down`}
                    className="w-9 h-9 rounded-md bg-surface-container-high border border-outline-variant text-on-surface-variant inline-flex items-center justify-center hover:text-on-surface disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      arrow_downward
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSwap(idx)}
                    aria-label={`Swap ${ex.name}`}
                    className="w-9 h-9 rounded-md bg-surface-container-high border border-outline-variant text-primary inline-flex items-center justify-center hover:bg-surface-container-highest"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      swap_horiz
                    </span>
                  </button>
                </div>
              </div>

              <div className="px-gutter-lg">
                <ExerciseMediaVisual
                  name={ex.name}
                  primaryMuscle={ex.primary_muscle}
                  targetMuscleSvgTag={ex.target_muscle_svg_tag}
                  videoUrl={ex.video_url}
                  gifUrl={ex.gif_url}
                  posterUrl={ex.poster_image_url}
                  biomechanicalCue={ex.biomechanical_cue}
                  verificationStatus={ex.verification_status}
                  showCueOverlay={true}
                  onExpand={() => onExpandExercise(ex)}
                />
              </div>

              <div className="p-gutter-lg pt-gutter-md flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-mono text-mono-md tabular-nums text-on-surface">
                    {ex.sets} sets × {ex.target_reps} • {ex.target_weight_kg} kg
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    Rest {Math.floor((ex.rest_seconds || 120) / 60)}:
                    {String((ex.rest_seconds || 120) % 60).padStart(2, '0')}
                  </span>
                </div>
                {ex.reasoning && (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {ex.reasoning}
                  </p>
                )}
              </div>
            </motion.article>
          );
        })}
      </div>

      {/* Bottom Sticky Action */}
      <div className="fixed bottom-above-dock left-0 right-0 px-page-margin py-gutter-sm max-w-md mx-auto bg-gradient-to-t from-surface via-surface/95 to-transparent z-40">
        <button
          type="button"
          onClick={onStartWorkout}
          disabled={exercises.length === 0}
          className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-xl py-gutter-md rounded-md bg-primary-container text-on-primary-container font-label text-label-lg transition-all duration-state-change hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
        >
          <span>{hasMidSessionProgress ? 'Resume workout' : "Start today's workout"}</span>
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </div>
    </div>
  );
}
