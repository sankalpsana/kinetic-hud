'use client';

import type { AdminQueuedExercise } from '@/types/workout';
import { formatEquipmentLabel, getPlainStatusLabel } from './constants';

interface ReviewQueueListProps {
  items: AdminQueuedExercise[];
  selectedId: string | null;
  searchQuery: string;
  splitFilter: string;
  queuedGenIds: Set<string>;
  onSearchChange: (val: string) => void;
  onSplitFilterChange: (split: string) => void;
  onSelect: (exerciseId: string) => void;
}

export default function ReviewQueueList({
  items,
  selectedId,
  searchQuery,
  splitFilter,
  queuedGenIds,
  onSearchChange,
  onSplitFilterChange,
  onSelect,
}: ReviewQueueListProps) {
  return (
    <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-20 bg-surface-container border border-outline-variant rounded-xl p-3.5 flex flex-col gap-3 min-w-0">
      <div className="relative">
        <span
          className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        >
          search
        </span>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search exercise, muscle, or gear..."
          className="w-full min-h-[38px] pl-9 pr-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-primary"
        />
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 overflow-x-auto">
          {['ALL', 'PUSH', 'PULL', 'LEGS'].map((split) => {
            const active = splitFilter === split;
            return (
              <button
                key={split}
                type="button"
                onClick={() => onSplitFilterChange(split)}
                className={`min-h-[28px] px-2.5 rounded-full font-label text-label-sm whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-primary-container text-on-primary-container border-primary'
                    : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                }`}
              >
                {split === 'ALL' ? 'All' : split}
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[11px] text-on-surface-variant tabular-nums shrink-0">
          {items.length} shown
        </span>
      </div>

      <div className="flex flex-col gap-2 lg:max-h-[calc(100vh-19.5rem)] overflow-y-auto pr-0.5">
        {items.length === 0 ? (
          <div className="p-6 rounded-xl bg-surface-container-low border border-outline-variant text-center flex flex-col items-center gap-1.5">
            <span className="material-symbols-outlined text-primary text-[28px]">task_alt</span>
            <p className="font-title text-title-sm text-on-surface">Nothing matches</p>
            <p className="font-body text-[12px] text-on-surface-variant">
              Try another filter or clear your search.
            </p>
          </div>
        ) : (
          items.map((ex) => {
            const active = ex.id === selectedId;
            const flagCount = ex.flag_count || 0;
            const statusLabel = getPlainStatusLabel(ex.verification_status, flagCount);
            const isFlagged = statusLabel === 'Flagged';
            const isVerified = statusLabel === 'Verified';
            const isGenerating = queuedGenIds.has(ex.id);
            const thumbUrl = ex.poster_image_url || ex.gif_url;

            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => onSelect(ex.id)}
                className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center gap-3 ${
                  active
                    ? 'bg-secondary-container/60 border-primary shadow-sm'
                    : 'bg-surface-container-low border-outline-variant hover:border-primary/50'
                }`}
              >
                <div className="w-14 h-10 rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden flex items-center justify-center shrink-0">
                  {thumbUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={thumbUrl}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-mono text-[10px] font-bold text-on-surface-variant">
                      {ex.primary_split || 'EX'}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1 flex flex-col gap-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="font-title text-[13px] font-semibold text-on-surface leading-snug line-clamp-2 break-words">
                      {ex.canonical_name}
                    </span>
                    <span
                      className="material-symbols-outlined text-[16px] text-on-surface-variant shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      chevron_right
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-on-surface-variant">
                    <span
                      className={`px-1.5 py-0.5 rounded-full font-label text-[10px] font-semibold ${
                        isFlagged
                          ? 'bg-error-container/40 text-error'
                          : isVerified
                          ? 'bg-secondary-container text-primary'
                          : 'bg-tertiary-container/25 text-tertiary'
                      }`}
                    >
                      {statusLabel}
                      {flagCount > 0 ? ` (${flagCount})` : ''}
                    </span>
                    <span className="truncate">{ex.primary_muscle}</span>
                    <span>•</span>
                    <span className="truncate">{formatEquipmentLabel(ex.equipment_tag)}</span>
                    {isGenerating && (
                      <span className="inline-flex items-center gap-1 text-primary font-medium">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                        Generating
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
