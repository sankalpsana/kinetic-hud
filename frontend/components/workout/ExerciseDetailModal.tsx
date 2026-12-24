'use client';

import { useState } from 'react';
import AnatomicalSilhouette from './AnatomicalSilhouette';
import { AnimatedModal } from '@/components/layout/MotionPrimitives';
import { api } from '@/lib/api';
import type { ExerciseItem } from '@/types/workout';

function formatStabilityLabel(tier?: string): string {
  const t = (tier || 'S').toUpperCase();
  if (t === 'S' || t === 'A') return 'High stability';
  if (t === 'B') return 'Moderate stability';
  return 'Free-motion';
}

function formatBiasLabel(profile?: string): string {
  const p = (profile || 'lengthened').toLowerCase();
  if (p === 'shortened') return 'Peak squeeze';
  if (p === 'even') return 'Even tension';
  return 'Deep stretch';
}

interface ExerciseDetailModalProps {
  exercise: ExerciseItem | null;
  isOpen: boolean;
  onClose: () => void;
  onFlagged?: (exerciseId: string) => void;
}

export default function ExerciseDetailModal({
  exercise,
  isOpen,
  onClose,
  onFlagged,
}: ExerciseDetailModalProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [isFlagging, setIsFlagging] = useState(false);
  const [flaggedId, setFlaggedId] = useState<string | null>(null);

  const mediaSrc = exercise ? (exercise.gif_url || exercise.video_url || exercise.poster_image_url || '') : '';
  const imgFailed = Boolean(mediaSrc && failedSrc === mediaSrc);
  const flagDone = exercise ? (exercise.verification_status === 'flagged' || flaggedId === exercise.exercise_id) : false;

  const handleReportWrongGif = async () => {
    if (!exercise?.exercise_id || isFlagging || flagDone) return;
    setIsFlagging(true);
    try {
      await api.flagExerciseGif(exercise.exercise_id, `Flagged by athlete on ${exercise.name}`);
      setFlaggedId(exercise.exercise_id);
      onFlagged?.(exercise.exercise_id);
    } catch (err) {
      console.error('Failed to report wrong demo:', err);
    } finally {
      setIsFlagging(false);
    }
  };

  return (
    <AnimatedModal
      isOpen={isOpen && Boolean(exercise)}
      onClose={onClose}
      ariaLabelledBy="modal-exercise-title"
      maxWidthClass="max-w-md"
      zIndexClass="z-[60]"
    >
      {exercise && (
      <div className="relative w-full bg-surface-container rounded-lg border border-outline-variant shadow-2xl p-gutter-xl flex flex-col gap-gutter-lg max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <div className="flex items-start justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex flex-wrap items-center gap-gutter-xs">
              <span className="font-label text-label-sm text-on-secondary-container px-gutter-sm py-0.5 rounded-full bg-secondary-container">
                {formatStabilityLabel(exercise.stability_tier)}
              </span>
              <span className="font-label text-label-sm text-on-surface-variant px-gutter-sm py-0.5 rounded-full bg-surface-container-high border border-outline-variant">
                {formatBiasLabel(exercise.resistance_profile)}
              </span>
            </div>
            <h2 id="modal-exercise-title" className="font-headline text-headline-md text-on-surface mt-0.5">
              {exercise.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface shrink-0"
            aria-label="Close form guide"
          >
            <span className="material-symbols-outlined text-title-md">close</span>
          </button>
        </div>

        <div className="relative w-full h-52 rounded-md overflow-hidden bg-surface-container-lowest border border-outline-variant shrink-0 flex items-center justify-center">
          {mediaSrc && !imgFailed ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={mediaSrc}
              alt={exercise.name}
              onError={() => setFailedSrc(mediaSrc)}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-full h-full bg-surface-container-lowest flex items-center justify-center">
              <AnatomicalSilhouette targetMuscle={exercise.target_muscle_svg_tag || exercise.primary_muscle} />
            </div>
          )}

          <button
            type="button"
            onClick={handleReportWrongGif}
            disabled={isFlagging || flagDone}
            className={`absolute bottom-gutter-sm right-gutter-sm px-gutter-md py-gutter-xs rounded-full font-label text-label-sm inline-flex items-center gap-gutter-xs transition-colors ${
              flagDone
                ? 'bg-error-container text-on-error-container'
                : 'bg-surface-container/90 hover:bg-error-container text-tertiary hover:text-on-error-container border border-outline-variant'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">flag</span>
            <span>{flagDone ? 'Reported' : isFlagging ? 'Reporting...' : 'Wrong demo?'}</span>
          </button>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">
              Target muscle focus
            </span>
            <span className="font-label text-label-sm text-primary">
              {exercise.target_division?.replace(/_/g, ' ') || exercise.primary_muscle}
            </span>
          </div>
          <AnatomicalSilhouette targetMuscle={exercise.target_muscle_svg_tag || exercise.primary_muscle} />
        </div>

        <div className="flex flex-col gap-gutter-md bg-surface-container-low p-gutter-lg rounded-md border border-outline-variant">
          <div className="flex items-center gap-gutter-xs text-tertiary">
            <span className="material-symbols-outlined text-title-md">speed</span>
            <h3 className="font-label text-label-sm uppercase">Rep speed &amp; timing</h3>
          </div>
          <p className="font-body text-body-sm text-on-surface leading-relaxed bg-surface-container p-gutter-md rounded-md border border-outline-variant">
            {exercise.tempo_recommendation || '3s lower under control, 1s stretch pause, strong drive'}
          </p>

          <div className="flex items-center gap-gutter-xs text-primary">
            <span className="material-symbols-outlined text-title-md">fitness_center</span>
            <h3 className="font-label text-label-sm uppercase">Form tips</h3>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">
            &ldquo;{exercise.biomechanical_cue}&rdquo;
          </p>

          <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-on-surface-variant">Sets &amp; reps</span>
              <span className="font-mono text-mono-md tabular-nums text-on-surface">
                {exercise.sets} × {exercise.target_reps}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-on-surface-variant">Rest timer</span>
              <span className="font-mono text-mono-md tabular-nums text-on-surface">
                {Math.floor((exercise.rest_seconds || 120) / 60)}:
                {String((exercise.rest_seconds || 120) % 60).padStart(2, '0')}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-md bg-primary-container text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm hover:opacity-90"
        >
          <span>Back to workout</span>
          <span className="material-symbols-outlined text-title-md">arrow_forward</span>
        </button>
      </div>
      )}
    </AnimatedModal>
  );
}
