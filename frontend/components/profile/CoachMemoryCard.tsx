'use client';

import type { CoachMemory } from '@/types/workout';

interface CoachMemoryCardProps {
  memory?: CoachMemory | null;
  isUpdating?: boolean;
  onClear: (kind: 'soreness' | 'swap' | 'note' | 'all', key?: string) => void;
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function CoachMemoryCard({
  memory,
  isUpdating = false,
  onClear,
}: CoachMemoryCardProps) {
  const triggers = memory?.active_soreness_triggers || [];
  const swaps = memory?.preferred_swaps || [];
  const notes = memory?.recent_notes || [];
  const hasAny = triggers.length > 0 || swaps.length > 0 || notes.length > 0;

  return (
    <article className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
      <header className="flex items-start justify-between gap-gutter-sm">
        <div className="flex items-start gap-gutter-sm min-w-0">
          <span className="w-9 h-9 rounded-md bg-secondary-container text-primary inline-flex items-center justify-center shrink-0 mt-0.5">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              psychology
            </span>
          </span>
          <div className="min-w-0">
            <h2 className="font-title text-title-md text-on-surface">Coach Memory</h2>
            <p className="font-body text-body-sm text-on-surface-variant leading-snug">
              Soreness alerts, preferred swaps &amp; notes your coach keeps in mind.
            </p>
          </div>
        </div>
        {hasAny && (
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onClear('all', '')}
            className="shrink-0 min-h-[34px] px-gutter-md rounded-md bg-surface-container-high hover:bg-error-container/40 text-on-surface-variant hover:text-error border border-outline-variant font-label text-label-sm disabled:opacity-50 transition-colors duration-state-change"
          >
            Clear all
          </button>
        )}
      </header>

      {!hasAny ? (
        <div className="rounded-md bg-surface-container-low border border-outline-variant px-gutter-md py-gutter-md font-body text-body-sm text-on-surface-variant leading-relaxed">
          No saved soreness alerts, swaps, or session notes yet. As you swap exercises or log notes
          during a workout, your coach will remember them automatically.
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {triggers.length > 0 && (
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-tertiary uppercase">
                Soreness watch
              </span>
              <div className="flex flex-wrap gap-gutter-xs">
                {triggers.map((item) => {
                  const key = item.tag || item.note;
                  const until = formatShortDate(item.expires_at);
                  return (
                    <span
                      key={key}
                      className="inline-flex items-center gap-gutter-xs pl-gutter-md pr-gutter-xs py-1 rounded-full bg-surface-container-low border border-outline-variant text-body-sm text-tertiary"
                    >
                      <span className="leading-snug">
                        {item.note || item.tag}
                        {until ? (
                          <span className="text-on-surface-variant ml-1">· until {until}</span>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => onClear('soreness', key)}
                        aria-label={`Dismiss soreness ${key}`}
                        className="w-5 h-5 rounded-full inline-flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[14px]">close</span>
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {swaps.length > 0 && (
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-primary uppercase">
                Preferred swaps
              </span>
              <div className="flex flex-col gap-gutter-xs">
                {swaps.map((sw) => {
                  const key = `${sw.avoided}->${sw.preferred}`;
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm"
                    >
                      <div className="flex items-center gap-gutter-xs min-w-0 flex-wrap">
                        <span className="text-on-surface-variant line-through break-words">
                          {sw.avoided}
                        </span>
                        <span className="material-symbols-outlined text-primary text-body-md shrink-0">
                          arrow_forward
                        </span>
                        <span className="text-on-surface font-medium break-words">
                          {sw.preferred}
                        </span>
                        {sw.count > 1 && (
                          <span className="font-mono text-label-sm px-gutter-xs rounded-sm bg-secondary-container text-on-secondary-container tabular-nums">
                            ×{sw.count}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => onClear('swap', key)}
                        aria-label={`Dismiss swap ${sw.avoided} to ${sw.preferred}`}
                        className="shrink-0 w-7 h-7 rounded-sm inline-flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-surface-container-high disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-body-md">close</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {notes.length > 0 && (
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">
                Recent notes
              </span>
              <div className="flex flex-col gap-gutter-xs">
                {notes.map((n, idx) => {
                  const key = n.logged_at || n.note;
                  const dt = formatShortDate(n.logged_at);
                  return (
                    <div
                      key={`${key}-${idx}`}
                      className="flex items-start justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm"
                    >
                      <div className="min-w-0">
                        <p className="text-on-surface leading-snug break-words">{n.note}</p>
                        {(dt || n.split_type) && (
                          <span className="font-body text-[11px] text-on-surface-variant">
                            {[n.split_type?.replace(/_/g, ' '), dt].filter(Boolean).join(' • ')}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => onClear('note', key)}
                        aria-label="Dismiss note"
                        className="shrink-0 w-7 h-7 rounded-sm inline-flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-surface-container-high disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-body-md">close</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
