'use client';

import { useState } from 'react';
import AnatomicalSilhouette from './AnatomicalSilhouette';
import { api } from '@/lib/api';
import type { ExerciseItem } from '@/types/workout';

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

  if (!isOpen || !exercise) return null;

  const mediaSrc = exercise.gif_url || exercise.video_url || exercise.poster_image_url || '';
  const imgFailed = Boolean(mediaSrc && failedSrc === mediaSrc);
  const flagDone = exercise.verification_status === 'flagged' || flaggedId === exercise.exercise_id;

  const handleReportWrongGif = async () => {
    if (!exercise.exercise_id || isFlagging || flagDone) return;
    setIsFlagging(true);
    try {
      await api.flagExerciseGif(exercise.exercise_id, `Flagged by athlete on ${exercise.name}`);
      setFlaggedId(exercise.exercise_id);
      onFlagged?.(exercise.exercise_id);
    } catch (err) {
      console.error('Failed to report wrong GIF:', err);
    } finally {
      setIsFlagging(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-exercise-title"
      className="fixed inset-0 z-[60] flex items-start sm:items-center justify-center p-4 pt-safe pb-safe bg-black/85 backdrop-blur-md overflow-y-auto"
    >
      <div className="relative my-auto w-full max-w-lg bg-[#141824] rounded-2xl border border-[#353943] shadow-2xl p-5 flex flex-col gap-4 max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-[#262a34] pb-3">
          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-metric text-[10px] uppercase font-bold text-[#4edea3] px-2 py-0.5 rounded bg-[#4edea3]/10 border border-[#4edea3]/20">
                {formatStabilityLabel(exercise.stability_tier)}
              </span>
              <span className="font-metric text-[10px] uppercase font-semibold text-[#93c5fd] px-2 py-0.5 rounded bg-[#93c5fd]/10 border border-[#93c5fd]/20">
                {formatBiasLabel(exercise.resistance_profile)}
              </span>
            </div>
            <h2 id="modal-exercise-title" className="font-headline text-[20px] font-bold text-[#dfe2ef] mt-1">
              {exercise.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#262a34] text-[#bbcabf] hover:text-[#dfe2ef] active:scale-95 transition-all"
            aria-label="Close form guide"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="relative w-full h-52 sm:h-64 rounded-xl overflow-hidden bg-white border border-[#262a34] shadow-inner shrink-0 flex items-center justify-center">
          {mediaSrc && !imgFailed ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={mediaSrc}
              alt={exercise.name}
              onError={() => setFailedSrc(mediaSrc)}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-full h-full bg-[#131722] flex items-center justify-center">
              <AnatomicalSilhouette targetMuscle={exercise.target_muscle_svg_tag || exercise.primary_muscle} />
            </div>
          )}
          <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 backdrop-blur-sm text-[10px] font-metric text-[#4edea3] font-bold">
            {mediaSrc && !imgFailed ? 'LIVE FORM DEMO' : 'ANATOMICAL PREVIEW'}
          </div>

          <button
            type="button"
            onClick={handleReportWrongGif}
            disabled={isFlagging || flagDone}
            className={`absolute bottom-2 right-2 px-2.5 py-1 rounded-lg text-[10px] font-metric font-bold uppercase flex items-center gap-1 shadow transition-all ${
              flagDone
                ? 'bg-[#ef4444] text-white'
                : 'bg-[#0f131c]/85 hover:bg-[#ef4444] text-[#ffb95f] hover:text-white border border-[#ffb95f]/40'
            }`}
          >
            <span className="material-symbols-outlined text-[13px]">flag</span>
            <span>{flagDone ? 'Reported for Review' : isFlagging ? 'Reporting...' : 'Wrong Demo Video?'}</span>
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-metric text-[11px] text-[#86948a] uppercase font-bold tracking-wider">
              Target Muscle Focus
            </span>
            <span className="font-metric text-xs text-[#4edea3] font-bold uppercase">
              {exercise.target_division?.replace(/_/g, ' ') || exercise.primary_muscle}
            </span>
          </div>
          <AnatomicalSilhouette targetMuscle={exercise.target_muscle_svg_tag || exercise.primary_muscle} />
        </div>

        <div className="flex flex-col gap-3 bg-[#181b25] p-4 rounded-xl border border-[#262a34]">
          <div className="flex items-center gap-2 text-[#ffb95f]">
            <span className="material-symbols-outlined text-[18px]">speed</span>
            <h3 className="font-metric text-xs font-bold uppercase tracking-wider">
              Rep Speed &amp; Timing
            </h3>
          </div>
          <p className="font-body text-[13px] text-[#dfe2ef] font-medium leading-relaxed bg-[#262a34]/60 p-2.5 rounded-lg border border-[#353943]">
            {exercise.tempo_recommendation || '3s lower under control, 1s stretch pause, strong push/pull up'}
          </p>

          <div className="flex items-center gap-2 text-[#4edea3] pt-1">
            <span className="material-symbols-outlined text-[18px]">fitness_center</span>
            <h3 className="font-metric text-xs font-bold uppercase tracking-wider">
              Form Tips
            </h3>
          </div>
          <p className="font-body text-[13px] text-[#bbcabf] italic leading-relaxed">
            &ldquo;{exercise.biomechanical_cue}&rdquo;
          </p>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#262a34]">
            <div className="flex flex-col">
              <span className="font-metric text-[10px] text-[#86948a] uppercase">Sets &amp; Reps</span>
              <span className="font-metric text-sm font-bold text-[#dfe2ef]">
                {exercise.sets} sets × {exercise.target_reps} reps
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-metric text-[10px] text-[#86948a] uppercase">Recommended Rest</span>
              <span className="font-metric text-sm font-bold text-[#dfe2ef]">
                {Math.floor((exercise.rest_seconds || 120) / 60)}:00 min
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-12 rounded-xl bg-[#4edea3] text-[#003824] font-headline text-sm font-bold flex items-center justify-center gap-2 active:scale-98 transition-all shadow-lg shadow-[#4edea3]/20"
        >
          <span>GOT IT • BACK TO WORKOUT</span>
          <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
        </button>
      </div>
    </div>
  );
}
