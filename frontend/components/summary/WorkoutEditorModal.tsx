'use client';

import type { CanonicalExerciseOption, PastSession, SessionExercise } from '@/types/workout';

export interface EditFormState {
  split_name: string;
  duration_minutes: number;
  energy_score: number;
  exercises: SessionExercise[];
  deleted_set_ids?: string[];
  deleted_exercise_ids?: string[];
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
    <div className="fixed inset-0 z-[60] flex items-start sm:items-center justify-center p-gutter-md pt-safe pb-safe bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        className="my-auto w-full max-w-lg bg-surface-container border border-outline-variant rounded-lg shadow-2xl flex flex-col max-h-[calc(100dvh-2rem)] overflow-hidden"
      >
        <div className="p-gutter-lg bg-surface-container-low border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-9 h-9 rounded-md bg-secondary-container flex items-center justify-center text-primary shrink-0">
              <span className="material-symbols-outlined text-title-md">edit_note</span>
            </div>
            <div className="min-w-0">
              <h3 className="font-headline text-headline-md text-on-surface">Edit workout</h3>
              <span className="font-body text-body-sm text-on-surface-variant truncate block">
                {formatDate(session.created_at)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workout editor"
            className="w-9 h-9 rounded-full bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-title-md">close</span>
          </button>
        </div>

        <div className="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-lg flex-1">
          <div className="bg-surface-container-low p-gutter-md rounded-md border border-outline-variant grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
            <div className="sm:col-span-2 flex flex-col gap-gutter-xs">
              <label className="font-label text-label-sm text-on-surface-variant">
                Workout name
              </label>
              <input
                type="text"
                value={formData.split_name}
                onChange={(e) => onChangeMeta({ split_name: e.target.value })}
                className="min-h-[42px] px-gutter-md bg-surface-container rounded-md border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
              />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label className="font-label text-label-sm text-on-surface-variant">
                Duration (min)
              </label>
              <input
                type="number"
                value={formData.duration_minutes}
                onChange={(e) =>
                  onChangeMeta({ duration_minutes: parseInt(e.target.value, 10) || 0 })
                }
                className="min-h-[42px] px-gutter-md bg-surface-container rounded-md border border-outline-variant font-mono text-mono-md text-on-surface focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h4 className="font-title text-title-md text-on-surface">Exercises &amp; sets</h4>
              <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                {formData.exercises.length} exercises
              </span>
            </div>

            {formData.exercises.map((ex, exIdx) => (
              <div
                key={`${ex.exercise_id}-${exIdx}`}
                className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <span className="font-title text-title-md text-on-surface truncate">
                      {ex.canonical_name}
                    </span>
                    <span className="px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm shrink-0">
                      {ex.primary_muscle}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveExercise(exIdx)}
                    className="text-error hover:opacity-80 text-label-sm font-label inline-flex items-center gap-1 shrink-0"
                    title="Remove entire exercise"
                  >
                    <span className="material-symbols-outlined text-body-md">delete_outline</span>
                    <span className="hidden sm:inline">Remove</span>
                  </button>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <div className="grid grid-cols-12 gap-gutter-xs px-1 font-label text-label-sm text-on-surface-variant">
                    <span className="col-span-2">Set</span>
                    <span className="col-span-4">Weight (kg)</span>
                    <span className="col-span-3">Reps</span>
                    <span className="col-span-2">Effort</span>
                    <span className="col-span-1 text-right">Del</span>
                  </div>

                  {ex.sets.map((st, setIdx) => (
                    <div
                      key={st.id || `new-set-${setIdx}`}
                      className="grid grid-cols-12 gap-gutter-xs items-center bg-surface-container p-gutter-xs rounded-md border border-outline-variant"
                    >
                      <span className="col-span-2 font-mono text-body-sm font-bold text-on-surface pl-1 tabular-nums">
                        #{st.set_number}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        value={st.weight_kg}
                        onChange={(e) =>
                          onSetChange(exIdx, setIdx, 'weight_kg', parseFloat(e.target.value) || 0)
                        }
                        className="col-span-4 min-h-[36px] px-2 bg-surface-container-low rounded-sm border border-outline-variant text-body-sm font-mono text-primary font-bold focus:outline-none focus:border-primary"
                      />
                      <input
                        type="number"
                        value={st.reps}
                        onChange={(e) =>
                          onSetChange(exIdx, setIdx, 'reps', parseInt(e.target.value, 10) || 0)
                        }
                        className="col-span-3 min-h-[36px] px-2 bg-surface-container-low rounded-sm border border-outline-variant text-body-sm font-mono text-on-surface focus:outline-none focus:border-primary"
                      />
                      <input
                        type="number"
                        step="0.5"
                        value={st.rpe}
                        onChange={(e) =>
                          onSetChange(exIdx, setIdx, 'rpe', parseFloat(e.target.value) || 8.0)
                        }
                        className="col-span-2 min-h-[36px] px-2 bg-surface-container-low rounded-sm border border-outline-variant text-body-sm font-mono text-on-surface-variant focus:outline-none focus:border-primary"
                      />
                      <button
                        type="button"
                        onClick={() => onRemoveSet(exIdx, setIdx)}
                        className="col-span-1 text-on-surface-variant hover:text-error flex justify-end"
                        aria-label={`Remove set ${st.set_number}`}
                      >
                        <span className="material-symbols-outlined text-title-md">close</span>
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => onAddSet(exIdx)}
                  className="w-full min-h-[36px] rounded-md bg-surface-container-high hover:bg-surface-container-highest text-primary font-label text-label-sm inline-flex items-center justify-center gap-1 border border-outline-variant"
                >
                  <span className="material-symbols-outlined text-body-md">add</span>
                  <span>Add set</span>
                </button>
              </div>
            ))}
          </div>

          <div className="bg-surface-container-low p-gutter-md rounded-md border border-outline-variant flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-on-surface inline-flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-title-md">add_circle</span>
              <span>Add a missed exercise</span>
            </span>
            <div className="flex items-center gap-gutter-sm">
              <select
                value={selectedAddExerciseId}
                onChange={(e) => onSelectAddExercise(e.target.value)}
                className="flex-1 min-h-[42px] px-gutter-md bg-surface-container rounded-md border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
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
                className="min-h-[42px] px-gutter-lg rounded-md bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-primary font-label text-label-sm"
              >
                Add
              </button>
            </div>
          </div>
        </div>

        <div className="p-gutter-md bg-surface-container-low border-t border-outline-variant flex items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="min-h-[44px] px-gutter-lg rounded-md bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant font-label text-label-lg text-on-surface"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving}
            className="flex-1 min-h-[44px] rounded-md bg-primary-container hover:opacity-90 text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <span className="w-4 h-4 border-2 border-on-primary-container border-t-transparent rounded-full animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-title-md">save</span>
                <span>Save changes</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
