'use client';

import type { PastSession } from '@/types/workout';

interface HistoryTimelineProps {
  sessions: PastSession[];
  isLoading: boolean;
  onRefresh: () => void;
  onEdit: (session: PastSession) => void;
  onDelete: (session: PastSession) => void;
  formatDate: (isoString: string) => string;
}

export default function HistoryTimeline({
  sessions,
  isLoading,
  onRefresh,
  onEdit,
  onDelete,
  formatDate,
}: HistoryTimelineProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="font-headline text-[17px] text-[#dfe2ef] font-bold tracking-tight">
            Session Timeline
          </h2>
          <p className="font-body text-[12px] text-[#86948a]">
            Complete history of logged workouts and set telemetry
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="p-2 rounded-lg bg-[#1c2230] text-[#86948a] hover:text-[#4edea3] transition-colors"
          title="Refresh Timeline"
        >
          <span className="material-symbols-outlined text-[18px]">refresh</span>
        </button>
      </div>

      {isLoading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3">
          <span className="animate-spin material-symbols-outlined text-[#4edea3] text-[32px]">
            progress_activity
          </span>
          <span className="font-body text-xs text-[#86948a]">Loading workout history...</span>
        </div>
      ) : sessions.length === 0 ? (
        <div className="p-8 text-center bg-[#181b25] border border-[#2b3548] rounded-2xl flex flex-col items-center gap-2">
          <span className="material-symbols-outlined text-[#86948a] text-[40px]">fitness_center</span>
          <h3 className="font-headline text-base text-[#dfe2ef] font-semibold">No Logged Sessions Found</h3>
          <p className="font-body text-xs text-[#86948a] max-w-xs">
            Complete your first workout to record volume, set metrics, and auto-regulation telemetry.
          </p>
        </div>
      ) : (
        sessions.map((session) => (
          <div
            key={session.id}
            className="bg-[#1c1f29] rounded-2xl p-4 border border-[#353943]/40 shadow-md flex flex-col gap-3 transition-all hover:border-[#4edea3]/40"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-[#4edea3]/15 text-[#4edea3] font-metric text-[10px] font-bold uppercase tracking-wider">
                    {session.split_type || 'WORKOUT'}
                  </span>
                  <span className="font-metric text-[11px] text-[#86948a]">
                    {formatDate(session.created_at)}
                  </span>
                </div>
                <h3 className="font-headline text-[16px] font-bold text-[#dfe2ef] mt-1">
                  {session.split_name}
                </h3>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onEdit(session)}
                  className="w-8 h-8 rounded-lg bg-[#242b3d] hover:bg-[#344054] text-[#bbcabf] hover:text-[#4edea3] flex items-center justify-center transition-colors"
                  title="Edit Workout"
                >
                  <span className="material-symbols-outlined text-[17px]">edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(session)}
                  className="w-8 h-8 rounded-lg bg-[#242b3d] hover:bg-[#3d1f24] text-[#bbcabf] hover:text-[#ff6e6e] flex items-center justify-center transition-colors"
                  title="Delete Session"
                >
                  <span className="material-symbols-outlined text-[17px]">delete</span>
                </button>
              </div>
            </div>

            {session.coach_rationale && (
              <p className="font-body text-[11px] text-[#bbcabf] bg-[#141824] px-2.5 py-1.5 rounded-lg border border-[#232938]">
                <span className="text-[#4edea3] font-semibold">Coach AI:</span> {session.coach_rationale}
              </p>
            )}

            <div className="grid grid-cols-3 gap-2 bg-[#121620] rounded-xl p-2.5 border border-[#232938] text-center">
              <div className="flex flex-col">
                <span className="font-metric text-[9px] uppercase text-[#86948a] font-semibold">Duration</span>
                <span className="font-metric text-[13px] font-bold text-[#dfe2ef]">
                  {session.duration_minutes}m
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-metric text-[9px] uppercase text-[#86948a] font-semibold">Volume</span>
                <span className="font-metric text-[13px] font-bold text-[#4edea3]">
                  {Math.round(session.total_volume_kg)}kg
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-metric text-[9px] uppercase text-[#86948a] font-semibold">Sets Done</span>
                <span className="font-metric text-[13px] font-bold text-[#dfe2ef]">{session.total_sets}</span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 mt-0.5">
              {session.exercises.map((ex) => (
                <div
                  key={ex.exercise_id}
                  className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-[#141824] border border-[#232938]"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#4edea3]" />
                    <span className="font-body text-[#dfe2ef] font-medium truncate">{ex.canonical_name}</span>
                    <span className="text-[10px] text-[#86948a] uppercase font-metric">
                      ({ex.primary_muscle})
                    </span>
                  </div>
                  <span className="font-metric text-[11px] text-[#bbcabf] shrink-0 font-semibold">
                    {ex.sets.length} sets • {ex.sets.length > 0 ? `${ex.sets[0].weight_kg}kg` : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
