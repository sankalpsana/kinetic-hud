'use client';

interface SwapMatchResult {
  canonical_name: string;
  latency_ms: number;
  source: string;
  exercise: Record<string, unknown>;
}

interface SwapExerciseModalProps {
  isOpen: boolean;
  swapQuery: string;
  isMatching: boolean;
  matchResult: SwapMatchResult | null;
  duplicateWarning?: string | null;
  onQueryChange: (val: string) => void;
  onSearch: () => void;
  onApply: () => void;
  onClose: () => void;
}

export default function SwapExerciseModal({
  isOpen,
  swapQuery,
  isMatching,
  matchResult,
  duplicateWarning = null,
  onQueryChange,
  onSearch,
  onApply,
  onClose,
}: SwapExerciseModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60] flex items-center justify-center p-page-margin pt-safe pb-safe">
      <div
        role="dialog"
        aria-modal="true"
        className="bg-surface-container rounded-lg border border-outline-variant p-gutter-xl w-full max-w-md flex flex-col gap-gutter-lg shadow-2xl"
      >
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-primary text-title-md" aria-hidden="true">
              swap_horiz
            </span>
            <h3 className="font-headline text-headline-md text-on-surface">Swap movement</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close swap dialog"
            className="w-9 h-9 rounded-full bg-surface-container-high border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <p className="font-body text-body-sm text-on-surface-variant">
          Search any exercise or machine to swap it in with form demos and saved weights.
        </p>

        <div className="flex gap-gutter-sm">
          <input
            type="text"
            placeholder="e.g. pendulum squat, seal row, bayesian curl"
            value={swapQuery}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
            className="flex-1 min-h-[44px] bg-surface-container-low border border-outline-variant rounded-md px-gutter-md font-body text-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={onSearch}
            disabled={isMatching || !swapQuery.trim()}
            className="min-h-[44px] px-gutter-lg rounded-md bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-lg hover:bg-surface-container-highest disabled:opacity-50"
          >
            {isMatching ? 'Finding...' : 'Match'}
          </button>
        </div>

        {matchResult && (
          <div className="flex flex-col gap-gutter-sm p-gutter-md bg-surface-container-low rounded-md border border-primary/40">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-title text-title-md text-primary">
                {matchResult.canonical_name}
              </span>
              <span className="font-label text-label-sm text-on-secondary-container bg-secondary-container px-gutter-sm py-0.5 rounded-full shrink-0">
                Ready
              </span>
            </div>
            {duplicateWarning && (
              <div className="flex items-start gap-2 rounded-md border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-2.5 py-2 text-[11px] text-[#fde68a] leading-snug">
                <span className="material-symbols-outlined text-[15px] text-[#f59e0b] shrink-0 mt-0.5" aria-hidden="true">
                  warning
                </span>
                <span>{duplicateWarning}</span>
              </div>
            )}
            {matchResult.source === 'ai_synthesized' && (
              <span className="font-body text-body-sm text-tertiary">
                Added new exercise with a matched form demo
              </span>
            )}
            <button
              type="button"
              onClick={onApply}
              className="w-full min-h-[44px] mt-1 rounded-md bg-primary-container text-on-primary-container font-label text-label-lg hover:opacity-90"
            >
              Apply swap
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
