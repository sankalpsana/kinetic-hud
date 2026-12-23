'use client';

import { useMemo, useState } from 'react';
import type { AdminQueuedExercise, CanonicalExerciseOption } from '@/types/workout';
import { formatEquipmentLabel } from './constants';

interface MergeDeleteModalProps {
  isOpen: boolean;
  exercise: AdminQueuedExercise;
  allExercises: CanonicalExerciseOption[];
  isBusy: boolean;
  onConfirm: (removedId: string, mergeIntoId?: string) => void;
  onClose: () => void;
}

function tokenizeName(name: string): Set<string> {
  const stop = new Set(['the', 'and', 'with', 'for', 'machine', 'cable', 'dumbbell', 'barbell']);
  return new Set(
    name
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !stop.has(t))
  );
}

export default function MergeDeleteModal({
  isOpen,
  exercise,
  allExercises,
  isBusy,
  onConfirm,
  onClose,
}: MergeDeleteModalProps) {
  const others = useMemo(
    () => allExercises.filter((opt) => opt.id !== exercise.id),
    [allExercises, exercise.id]
  );

  // Rank likely duplicates using same muscle + overlapping name tokens
  const possibleDuplicates = useMemo(() => {
    const baseTokens = tokenizeName(exercise.canonical_name);
    const baseMuscle = (exercise.primary_muscle || '').toLowerCase();
    return others
      .map((opt) => {
        let score = 0;
        if ((opt.primary_muscle || '').toLowerCase() === baseMuscle) score += 2;
        const t = tokenizeName(opt.canonical_name);
        for (const tok of baseTokens) {
          if (t.has(tok)) score += 3;
        }
        return { opt, score };
      })
      .filter((x) => x.score >= 3)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((x) => x.opt);
  }, [exercise.canonical_name, exercise.primary_muscle, others]);

  const initialOtherId = possibleDuplicates[0]?.id || others[0]?.id || '';
  const [mode, setMode] = useState<'merge' | 'delete'>(initialOtherId ? 'merge' : 'delete');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [otherId, setOtherId] = useState<string>(initialOtherId);
  const [keepId, setKeepId] = useState<string>(initialOtherId || exercise.id);

  if (!isOpen) return null;

  const filteredOthers = others.filter((opt) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return `${opt.canonical_name} ${opt.primary_muscle} ${opt.equipment_tag || ''}`
      .toLowerCase()
      .includes(q);
  });

  const resolvedOtherId = filteredOthers.some((o) => o.id === otherId)
    ? otherId
    : filteredOthers[0]?.id || '';
  const otherItem = others.find((o) => o.id === resolvedOtherId) || null;
  const keptIsCurrent = keepId === exercise.id || !otherItem;

  const keptName = keptIsCurrent ? exercise.canonical_name : otherItem.canonical_name;
  const keptId = keptIsCurrent ? exercise.id : otherItem.id;
  const removedName = keptIsCurrent ? otherItem?.canonical_name || '' : exercise.canonical_name;
  const removedId = keptIsCurrent ? otherItem?.id || '' : exercise.id;

  const handleSelectOther = (nextId: string) => {
    const wasKeepingOther = keepId === otherId;
    setOtherId(nextId);
    if (wasKeepingOther) setKeepId(nextId);
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-surface-container border border-outline-variant rounded-2xl p-5 flex flex-col gap-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Merge Duplicate or Delete Exercise
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Compare &ldquo;{exercise.canonical_name}&rdquo; with another movement and pick which one stays.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center"
            aria-label="Close modal"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex gap-2 border-b border-outline-variant pb-3">
          <button
            type="button"
            onClick={() => setMode('merge')}
            className={`min-h-[36px] px-3.5 rounded-lg font-label text-label-sm border transition-colors ${
              mode === 'merge'
                ? 'bg-primary-container text-on-primary-container border-primary'
                : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
            }`}
          >
            Merge Duplicate (Recommended)
          </button>
          <button
            type="button"
            onClick={() => setMode('delete')}
            className={`min-h-[36px] px-3.5 rounded-lg font-label text-label-sm border transition-colors ${
              mode === 'delete'
                ? 'bg-error-container text-on-error-container border-error/50'
                : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
            }`}
          >
            Delete Without Merge
          </button>
        </div>

        {mode === 'merge' ? (
          <div className="flex flex-col gap-3.5">
            {possibleDuplicates.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[11px] text-primary uppercase">
                  Possible duplicates
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {possibleDuplicates.map((dup) => (
                    <button
                      key={dup.id}
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        handleSelectOther(dup.id);
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-label border transition-colors ${
                        resolvedOtherId === dup.id
                          ? 'bg-secondary-container text-primary border-primary'
                          : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:border-primary/60'
                      }`}
                    >
                      {dup.canonical_name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label className="font-label text-[11px] text-on-surface-variant">
                1. Search counterpart exercise
              </label>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by name, muscle, or gear..."
                className="w-full min-h-[38px] px-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
              />
              <select
                value={resolvedOtherId}
                onChange={(e) => handleSelectOther(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
              >
                {filteredOthers.length === 0 ? (
                  <option value="">No matching exercise</option>
                ) : (
                  filteredOthers.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.canonical_name} ({opt.primary_muscle} • {formatEquipmentLabel(opt.equipment_tag)})
                    </option>
                  ))
                )}
              </select>
            </div>

            {otherItem && (
              <>
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-[11px] text-on-surface-variant">
                      2. Click the exercise you want to KEEP (persist)
                    </span>
                    <button
                      type="button"
                      onClick={() => setKeepId(keptIsCurrent ? otherItem.id : exercise.id)}
                      className="min-h-[30px] px-2.5 rounded-md bg-surface-container-low border border-outline-variant hover:border-primary text-primary font-label text-[11px]"
                    >
                      ⇄ Swap Keep / Remove
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        id: exercise.id,
                        name: exercise.canonical_name,
                        muscle: exercise.primary_muscle,
                        equipment: exercise.equipment_tag,
                        status: exercise.verification_status,
                        meta: `${exercise.log_count ?? 0} logged sets • ${
                          exercise.visual_source === 'custom_3d'
                            ? 'Custom 3D GIF'
                            : exercise.visual_source === 'external'
                            ? 'External GIF'
                            : 'No GIF'
                        }`,
                      },
                      {
                        id: otherItem.id,
                        name: otherItem.canonical_name,
                        muscle: otherItem.primary_muscle,
                        equipment: otherItem.equipment_tag || 'machine',
                        status: otherItem.verification_status || 'verified',
                        meta: `Library status: ${otherItem.verification_status || 'verified'}`,
                      },
                    ].map((card) => {
                      const isKept = card.id === keptId;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setKeepId(card.id)}
                          className={`text-left p-3.5 rounded-xl border-2 transition-all flex flex-col gap-1.5 ${
                            isKept
                              ? 'border-primary bg-secondary-container/40'
                              : 'border-error/40 bg-surface-container-low opacity-85 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full font-label text-[10px] font-bold uppercase ${
                                isKept
                                  ? 'bg-primary-container text-on-primary-container'
                                  : 'bg-error-container/40 text-error'
                              }`}
                            >
                              {isKept ? 'Keep (Persist)' : 'Remove (Delete)'}
                            </span>
                          </div>
                          <span className="font-title text-title-sm text-on-surface leading-snug">
                            {card.name}
                          </span>
                          <span className="font-body text-[12px] text-on-surface-variant">
                            {card.muscle} • {formatEquipmentLabel(card.equipment)}
                          </span>
                          <span className="font-mono text-[11px] text-on-surface-variant pt-1 border-t border-outline-variant/60">
                            {card.meta}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl p-3 bg-secondary-container/30 border border-primary/40 text-[12px] text-on-surface flex flex-col gap-1">
                  <span className="font-label text-label-sm text-primary">What will happen:</span>
                  <span>
                    • Rewires all logged sets (<code>set_logs</code>) from <strong>{removedName}</strong> →{' '}
                    <strong>{keptName}</strong>
                  </span>
                  <span>
                    • Merges tracked PRs &amp; latest session weights (<code>user_exercise_weights</code>)
                  </span>
                  <span>
                    • Saves alias <code>{removedName.toLowerCase()}</code> → <strong>{keptName}</strong> for future AI plans
                  </span>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="rounded-xl p-4 bg-error-container/25 border border-error/40 text-body-sm text-on-surface flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-error uppercase">
              Permanent Delete Warning
            </span>
            <p>
              Removing <strong>{exercise.canonical_name}</strong> without merging deletes it permanently
              from the exercise library.
            </p>
            <p className="text-on-surface-variant">
              {(exercise.log_count ?? 0) > 0
                ? `${exercise.log_count} historical set log(s) across ${exercise.user_count ?? 0} athlete(s) will lose their exercise link (exercise_id = NULL). Switch to Merge Duplicate above to keep history intact.`
                : 'No workout logs currently reference this exercise.'}
            </p>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-outline-variant">
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-label text-label-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isBusy || (mode === 'merge' && !otherItem)}
            onClick={() => {
              if (mode === 'merge' && otherItem) {
                onConfirm(removedId, keptId);
              } else {
                onConfirm(exercise.id, undefined);
              }
            }}
            className={`min-h-[40px] px-4 rounded-lg font-label text-label-sm disabled:opacity-40 ${
              mode === 'merge'
                ? 'bg-primary-container text-on-primary-container'
                : 'bg-error-container text-on-error-container'
            }`}
          >
            {isBusy
              ? 'Working...'
              : mode === 'merge' && otherItem
              ? `Keep "${keptName}" & Merge`
              : 'Delete Permanently'}
          </button>
        </div>
      </div>
    </div>
  );
}
