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
    <section className="bg-[#181b25] border border-[#2b3548] rounded-2xl p-4 flex flex-col gap-3.5 shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#4edea3]/10 border border-[#4edea3]/30 flex items-center justify-center shrink-0 mt-0.5">
            <span className="material-symbols-outlined text-[#4edea3] text-[18px]">psychology</span>
          </div>
          <div className="min-w-0">
            <h2 className="font-headline text-sm font-bold text-[#dfe2ef]">Coach Memory</h2>
            <p className="font-body text-[11px] text-[#86948a] leading-snug">
              Soreness alerts, exercise swaps &amp; session notes your coach keeps in mind.
            </p>
          </div>
        </div>
        {hasAny && (
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onClear('all', '')}
            className="shrink-0 font-metric text-[10px] font-bold uppercase tracking-wider px-2.5 py-1.5 rounded-lg bg-[#262a34] hover:bg-[#ef4444]/15 text-[#bbcabf] hover:text-[#ffb4ab] border border-[#353943] disabled:opacity-50 transition-colors"
          >
            Clear All
          </button>
        )}
      </div>

      {!hasAny ? (
        <div className="rounded-xl bg-[#111520] border border-[#252c3d] px-3.5 py-3 text-xs text-[#86948a] leading-relaxed">
          No saved soreness alerts, swaps, or session notes yet. As you swap exercises or log notes
          during a workout, your coach will remember them automatically.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {triggers.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="font-metric text-[10px] font-bold uppercase tracking-wider text-[#f59e0b]">
                Soreness Watch
              </span>
              <div className="flex flex-wrap gap-1.5">
                {triggers.map((item) => {
                  const key = item.tag || item.note;
                  const until = formatShortDate(item.expires_at);
                  return (
                    <span
                      key={key}
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-[#f59e0b]/10 border border-[#f59e0b]/30 text-[11px] text-[#fde68a]"
                    >
                      <span className="leading-snug">
                        {item.note || item.tag}
                        {until ? (
                          <span className="text-[10px] text-[#f59e0b]/80 ml-1">· until {until}</span>
                        ) : null}
                      </span>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => onClear('soreness', key)}
                        aria-label={`Dismiss soreness ${key}`}
                        className="w-4 h-4 rounded flex items-center justify-center text-[#fde68a]/80 hover:text-white hover:bg-[#f59e0b]/30 disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[13px]">close</span>
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {swaps.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="font-metric text-[10px] font-bold uppercase tracking-wider text-[#4edea3]">
                Preferred Swaps
              </span>
              <div className="flex flex-col gap-1.5">
                {swaps.map((sw) => {
                  const key = `${sw.avoided}->${sw.preferred}`;
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#111520] border border-[#252c3d] text-xs"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        <span className="text-[#86948a] line-through break-words">{sw.avoided}</span>
                        <span className="material-symbols-outlined text-[#4edea3] text-[14px] shrink-0">
                          arrow_forward
                        </span>
                        <span className="text-[#dfe2ef] font-medium break-words">
                          {sw.preferred}
                        </span>
                        {sw.count > 1 && (
                          <span className="font-metric text-[10px] px-1.5 py-0.5 rounded bg-[#262a34] text-[#4edea3]">
                            ×{sw.count}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => onClear('swap', key)}
                        aria-label={`Dismiss swap ${sw.avoided} to ${sw.preferred}`}
                        className="shrink-0 w-6 h-6 rounded flex items-center justify-center text-[#86948a] hover:text-[#ffb4ab] hover:bg-[#262a34] disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[15px]">close</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {notes.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="font-metric text-[10px] font-bold uppercase tracking-wider text-[#bbcabf]">
                Recent Notes
              </span>
              <div className="flex flex-col gap-1.5">
                {notes.map((n, idx) => {
                  const key = n.logged_at || n.note;
                  const dt = formatShortDate(n.logged_at);
                  return (
                    <div
                      key={`${key}-${idx}`}
                      className="flex items-start justify-between gap-2 px-3 py-2 rounded-lg bg-[#111520] border border-[#252c3d] text-xs"
                    >
                      <div className="min-w-0">
                        <p className="text-[#dfe2ef] leading-snug break-words">{n.note}</p>
                        {(dt || n.split_type) && (
                          <span className="font-metric text-[10px] text-[#86948a]">
                            {[n.split_type?.replace(/_/g, ' '), dt].filter(Boolean).join(' • ')}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => onClear('note', key)}
                        aria-label="Dismiss note"
                        className="shrink-0 w-6 h-6 rounded flex items-center justify-center text-[#86948a] hover:text-[#ffb4ab] hover:bg-[#262a34] disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[15px]">close</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
