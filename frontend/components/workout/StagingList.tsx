'use client';

import ExerciseMediaVisual from './ExerciseMediaVisual';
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
  const hasMidSessionProgress = completedSets.length > 0;

  return (
    <div className="flex flex-col w-full gap-4">
      {/* Personalized Gemini Coach Rationale Banner */}
      {coachRationale && (
        <div className="flex flex-col gap-1.5 bg-gradient-to-br from-[#16222c] to-[#131924] rounded-xl p-4 border border-[#4edea3]/35 shadow-md">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[#4edea3] text-[18px]">psychology</span>
            <span className="font-metric text-[10px] text-[#4edea3] uppercase tracking-widest font-bold">
              Coach Notes • Today&apos;s Rationale
            </span>
          </div>
          <p className="font-body text-[13px] text-[#dfe2ef] leading-relaxed">
            {coachRationale}
          </p>
          {adjustmentSummary && (
            <span className="font-metric text-[11px] text-[#ffb95f] pt-1 border-t border-[#262a34]/70">
              {adjustmentSummary}
            </span>
          )}
        </div>
      )}

      {/* Split Header Banner */}
      <div className="flex flex-col gap-2 bg-[#1c1f29] rounded-xl p-4 border border-[#1F2937] shadow-sm">
        <div className="flex items-center justify-between">
          <span className="font-metric text-[10px] text-[#4edea3] tracking-widest uppercase font-bold px-2 py-0.5 rounded bg-[#4edea3]/10 border border-[#4edea3]/20">
            Today&apos;s Workout Plan
          </span>
          <span className="font-metric text-xs text-[#bbcabf]">{exercises.length} MOVEMENTS</span>
        </div>
        <h1 className="font-headline text-[20px] text-[#dfe2ef] font-bold">{splitName}</h1>
        <p className="font-body text-[13px] text-[#86948a] leading-relaxed">{focusSubtitle}</p>
        <div className="flex items-center gap-2 mt-1 pt-2 border-t border-[#262a34]">
          <span className="material-symbols-outlined text-[16px] text-[#4edea3]">science</span>
          <span className="font-body text-[12px] text-[#bbcabf]">
            2–3 focused sets per exercise • No wasted reps
          </span>
        </div>
      </div>

      {/* Prescribed Movements Cards */}
      <div className="flex flex-col gap-3">
        {exercises.map((ex, idx) => {
          const exDone = completedSets.filter((s) => s.exercise_id === ex.exercise_id).length;
          const isExComplete = exDone >= (ex.sets || 3);
          const isCurrent = idx === currentExIndex;

          return (
            <div
              key={`${ex.exercise_id}-${idx}`}
              className={`flex flex-col bg-[#181b25] rounded-xl p-4 gap-3 border shadow-sm ${
                isCurrent && hasMidSessionProgress
                  ? 'border-[#4edea3]/50'
                  : isExComplete
                  ? 'border-[#10b981]/40'
                  : 'border-[#1F2937]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-metric text-sm font-bold text-[#4edea3] w-6 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <h3 className="font-headline text-[16px] text-[#dfe2ef] font-semibold truncate">
                    {ex.name}
                  </h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {hasMidSessionProgress && onDoNow && (
                    <button
                      type="button"
                      onClick={() => onDoNow(idx)}
                      className="h-7 px-2 rounded bg-[#4edea3]/15 text-[#4edea3] border border-[#4edea3]/30 font-metric text-[10px] font-bold uppercase hover:bg-[#4edea3] hover:text-[#003824] transition-colors"
                    >
                      Do Now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onMoveExercise(idx, 'up')}
                    disabled={idx === 0}
                    aria-label="Move up"
                    className="w-7 h-7 flex items-center justify-center rounded bg-[#262a34] text-[#bbcabf] hover:text-[#dfe2ef] disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <span className="material-symbols-outlined text-[16px]">arrow_upward</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveExercise(idx, 'down')}
                    disabled={idx === exercises.length - 1}
                    aria-label="Move down"
                    className="w-7 h-7 flex items-center justify-center rounded bg-[#262a34] text-[#bbcabf] hover:text-[#dfe2ef] disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <span className="material-symbols-outlined text-[16px]">arrow_downward</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSwap(idx)}
                    aria-label="Swap exercise"
                    className="w-7 h-7 flex items-center justify-center rounded bg-[#262a34] text-[#4edea3] hover:bg-[#4edea3]/20"
                  >
                    <span className="material-symbols-outlined text-[16px]">swap_horiz</span>
                  </button>
                </div>
              </div>

              {/* Scientific Badges + Logged Set Status */}
              <div className="flex flex-wrap gap-1.5">
                {hasMidSessionProgress && (
                  <span
                    className={`font-metric text-[10px] font-bold px-2 py-0.5 rounded border uppercase ${
                      isExComplete
                        ? 'bg-[#10b981]/20 text-[#4edea3] border-[#10b981]/40'
                        : exDone > 0
                        ? 'bg-[#ffb95f]/15 text-[#ffb95f] border-[#ffb95f]/35'
                        : 'bg-[#262a34] text-[#bbcabf] border-[#353943]'
                    }`}
                  >
                    {isExComplete
                      ? `Done ${exDone}/${ex.sets}`
                      : exDone > 0
                      ? `${exDone}/${ex.sets} done`
                      : `0/${ex.sets} pending`}
                  </span>
                )}
                <span className="font-metric text-[10px] font-bold px-2 py-0.5 rounded bg-[#4edea3]/10 text-[#4edea3] border border-[#4edea3]/20 uppercase">
                  {formatStabilityLabel(ex.stability_tier)}
                </span>
                <span className="font-metric text-[10px] font-bold px-2 py-0.5 rounded bg-[#93c5fd]/10 text-[#93c5fd] border border-[#93c5fd]/20 uppercase">
                  {formatBiasLabel(ex.resistance_profile)}
                </span>
                {ex.target_division && (
                  <span className="font-metric text-[10px] font-medium px-2 py-0.5 rounded bg-[#353943] text-[#bbcabf] uppercase">
                    {ex.target_division.replace(/_/g, ' ')}
                  </span>
                )}
              </div>

              {/* Movement Visual with fallback to silhouette */}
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

              {/* Target Prescription & Rest */}
              <div className="flex items-center justify-between pt-1 border-t border-[#262a34]">
                <span className="font-body text-[13px] text-[#dfe2ef] font-medium">
                  <span className="text-[#4edea3] font-bold">{ex.sets} hard sets</span> × {ex.target_reps} reps @{' '}
                  {ex.target_weight_kg} kg
                </span>
                <span className="font-metric text-xs text-[#86948a]">
                  Rest: {Math.floor((ex.rest_seconds || 120) / 60)}:
                  {String((ex.rest_seconds || 120) % 60).padStart(2, '0')}
                </span>
              </div>

              {ex.reasoning && (
                <p className="font-body text-[11px] text-[#4edea3]/90 bg-[#4edea3]/5 px-2.5 py-1.5 rounded-lg border border-[#4edea3]/15">
                  {ex.reasoning}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Sticky Action: Start or Resume Workout */}
      <div className="fixed bottom-above-dock left-0 right-0 p-4 max-w-lg mx-auto bg-gradient-to-t from-[#0f131c] via-[#0f131c]/95 to-transparent z-40">
        <button
          type="button"
          onClick={onStartWorkout}
          disabled={exercises.length === 0}
          className="w-full h-13 rounded-xl bg-[#4edea3] text-[#003824] font-headline text-base font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-all shadow-lg shadow-[#4edea3]/20 disabled:opacity-50"
        >
          <span>{hasMidSessionProgress ? 'RESUME WORKOUT' : "START TODAY'S WORKOUT"}</span>
          <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
        </button>
      </div>
    </div>
  );
}
