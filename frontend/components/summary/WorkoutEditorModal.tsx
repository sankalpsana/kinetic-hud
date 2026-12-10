'use client';

import type { CanonicalExerciseOption, PastSession, SessionExercise } from '@/types/workout';

export interface EditFormState {
  split_name: string;
  duration_minutes: number;
  energy_score: number;
  exercises: SessionExercise[];
}

interface WorkoutEditorModalProps {
  session: PastSession | null;
  formData: EditFormState | null;
  availableExercises: CanonicalExerciseOption[];
  selectedAddExerciseId: string;
  isSaving: boolean;
  formatDate: (isoString: string) => string;
  onChangeMeta: (updates: Partial<EditFormState>) => void;
  onSetChange: (exIdx: number, setIdx: number, field: 'weight_kg' | 'reps' | 'rpe', val: number) => void;
  onRemoveSet: (exIdx: number, setIdx: number) => void;
  onAddSet: (exIdx: number) => void;
  onRemoveExercise: (exIdx: number) => void;
  onSelectAddExercise: (id: string) => void;
  onAddMissedExercise: () => void;
  onSave: () => void;
  onClose: () => void;
}

export default function WorkoutEditorModal({
  session,
  formData,
  availableExercises,
  selectedAddExerciseId,
  isSaving,
  formatDate,
  onChangeMeta,
  onSetChange,
  onRemoveSet,
  onAddSet,
  onRemoveExercise,
  onSelectAddExercise,
  onAddMissedExercise,
  onSave,
  onClose,
}: WorkoutEditorModalProps) {
  if (!session || !formData) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-start sm:items-center justify-center p-3 sm:p-4 pt-safe pb-safe bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="my-auto w-full max-w-xl bg-[#141824] border border-[#2b3548] rounded-2xl shadow-2xl flex flex-col max-h-[calc(100dvh-2rem)] overflow-hidden">
        <div className="p-4 bg-[#191f2e] border-b border-[#242b3d] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#4edea3]/20 flex items-center justify-center text-[#4edea3]">
              <span className="material-symbols-outlined text-[20px]">edit_note</span>
            </div>
            <div>
              <h3 className="font-headline text-[16px] font-bold text-[#dfe2ef]">Edit Workout Session</h3>
              <span className="font-metric text-[10px] text-[#86948a] uppercase">
                ID: {session.id.slice(0, 8)} • {formatDate(session.created_at)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#242b3d] text-[#bbcabf] hover:text-white flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          <div className="bg-[#191f2e] p-3 rounded-xl border border-[#2b3548] grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 flex flex-col gap-1">
              <label className="font-metric text-[10px] text-[#86948a] uppercase font-semibold">
                Split Name
              </label>
              <input
                type="text"
                value={formData.split_name}
                onChange={(e) => onChangeMeta({ split_name: e.target.value })}
                className="h-10 px-3 bg-[#0a0d14] rounded-lg border border-[#2b3548] text-xs text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-metric text-[10px] text-[#86948a] uppercase font-semibold">
                Duration (mins)
              </label>
              <input
                type="number"
                value={formData.duration_minutes}
                onChange={(e) => onChangeMeta({ duration_minutes: parseInt(e.target.value, 10) || 0 })}
                className="h-10 px-3 bg-[#0a0d14] rounded-lg border border-[#2b3548] text-xs text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h4 className="font-headline text-sm font-bold text-[#dfe2ef]">Exercises &amp; Sets</h4>
              <span className="font-metric text-[10px] text-[#86948a] uppercase">
                {formData.exercises.length} Movements
              </span>
            </div>

            {formData.exercises.map((ex, exIdx) => (
              <div
                key={`${ex.exercise_id}-${exIdx}`}
                className="bg-[#191f2e] border border-[#2b3548] rounded-xl p-3 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-headline text-[14px] font-bold text-[#dfe2ef]">
                      {ex.canonical_name}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[#4edea3]/10 text-[#4edea3] font-metric text-[9px] uppercase font-bold">
                      {ex.primary_muscle}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveExercise(exIdx)}
                    className="text-[#ff6e6e] hover:text-[#ff9999] text-xs flex items-center gap-1 font-headline font-semibold"
                    title="Remove Entire Exercise"
                  >
                    <span className="material-symbols-outlined text-[16px]">delete</span>
                    <span className="hidden sm:inline">Remove</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="grid grid-cols-12 gap-2 px-2 text-[10px] font-metric uppercase text-[#86948a]">
                    <span className="col-span-2">Set</span>
                    <span className="col-span-4">Weight (kg)</span>
                    <span className="col-span-3">Reps</span>
                    <span className="col-span-2">RPE</span>
                    <span className="col-span-1 text-right">Del</span>
                  </div>

                  {ex.sets.map((st, setIdx) => (
                    <div
                      key={st.id || `new-set-${setIdx}`}
                      className="grid grid-cols-12 gap-2 items-center bg-[#0a0d14] p-1.5 rounded-lg border border-[#232938]"
                    >
                      <span className="col-span-2 font-metric text-xs font-bold text-[#dfe2ef] pl-1">
                        #{st.set_number}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        value={st.weight_kg}
                        onChange={(e) =>
                          onSetChange(exIdx, setIdx, 'weight_kg', parseFloat(e.target.value) || 0)
                        }
                        className="col-span-4 h-8 px-2 bg-[#161a26] rounded border border-[#2b3548] text-xs font-metric text-[#4edea3] font-bold focus:outline-none focus:border-[#4edea3]"
                      />
                      <input
                        type="number"
                        value={st.reps}
                        onChange={(e) => onSetChange(exIdx, setIdx, 'reps', parseInt(e.target.value, 10) || 0)}
                        className="col-span-3 h-8 px-2 bg-[#161a26] rounded border border-[#2b3548] text-xs font-metric text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                      />
                      <input
                        type="number"
                        step="0.5"
                        value={st.rpe}
                        onChange={(e) => onSetChange(exIdx, setIdx, 'rpe', parseFloat(e.target.value) || 8.0)}
                        className="col-span-2 h-8 px-2 bg-[#161a26] rounded border border-[#2b3548] text-xs font-metric text-[#bbcabf] focus:outline-none focus:border-[#4edea3]"
                      />
                      <button
                        type="button"
                        onClick={() => onRemoveSet(exIdx, setIdx)}
                        className="col-span-1 text-[#86948a] hover:text-[#ff6e6e] flex justify-end"
                        title="Remove Set"
                      >
                        <span className="material-symbols-outlined text-[17px]">close</span>
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => onAddSet(exIdx)}
                  className="w-full py-1.5 rounded-lg bg-[#232938] hover:bg-[#2c3447] text-[#4edea3] font-headline text-[11px] font-bold uppercase transition-colors flex items-center justify-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">add</span>
                  <span>Add Set</span>
                </button>
              </div>
            ))}
          </div>

          <div className="bg-[#191f2e] p-3.5 rounded-xl border border-[#2b3548] flex flex-col gap-2">
            <span className="font-headline text-xs font-bold text-[#dfe2ef] flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[#4edea3] text-[16px]">add_circle</span>
              <span>Record Missed Exercise Retrospectively</span>
            </span>
            <div className="flex items-center gap-2">
              <select
                value={selectedAddExerciseId}
                onChange={(e) => onSelectAddExercise(e.target.value)}
                className="flex-1 h-10 px-3 bg-[#0a0d14] rounded-lg border border-[#2b3548] text-xs text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
              >
                {availableExercises.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.canonical_name} ({e.primary_muscle})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onAddMissedExercise}
                className="h-10 px-3.5 rounded-lg bg-[#262f3e] hover:bg-[#344054] text-[#4edea3] text-xs font-headline font-bold uppercase"
              >
                Add
              </button>
            </div>
          </div>
        </div>

        <div className="p-3 bg-[#121620] border-t border-[#242b3d] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="py-2.5 px-4 rounded-xl bg-[#242b3d] hover:bg-[#344054] text-xs font-headline font-bold text-[#dfe2ef]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving}
            className="flex-1 py-2.5 rounded-xl bg-[#4edea3] hover:bg-[#10b981] text-[#003824] text-xs font-headline font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-md disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <span className="animate-spin material-symbols-outlined text-[16px]">progress_activity</span>
                <span>Saving &amp; Recalculating...</span>
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[16px]">save</span>
                <span>Save Changes &amp; Recalculate</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
