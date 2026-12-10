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
  onQueryChange,
  onSearch,
  onApply,
  onClose,
}: SwapExerciseModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60] flex items-center justify-center p-4 pt-safe pb-safe">
      <div className="bg-[#1c1f29] rounded-2xl border border-[#353943] p-5 w-full max-w-md flex flex-col gap-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[#4edea3]">swap_horiz</span>
            <h3 className="font-headline text-[18px] text-[#dfe2ef] font-semibold">Swap Movement</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center text-[#bbcabf] hover:text-[#dfe2ef]"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <p className="font-body text-[13px] text-[#86948a]">
          Type any gym movement or machine name. Match-or-Create resolves canonical exercises or synthesizes a verified visual entry.
        </p>

        <div className="flex gap-2">
          <input
            type="text"
            placeholder="e.g. pendulum squat, seal row, bayesian curl..."
            value={swapQuery}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
            className="flex-1 h-11 bg-[#181b25] border border-[#353943] rounded-lg px-3 font-body text-sm text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
          />
          <button
            type="button"
            onClick={onSearch}
            disabled={isMatching || !swapQuery.trim()}
            className="h-11 px-4 rounded-lg bg-[#4edea3] text-[#003824] font-headline text-xs font-bold disabled:opacity-50"
          >
            {isMatching ? 'Resolving...' : 'Match'}
          </button>
        </div>

        {matchResult && (
          <div className="flex flex-col gap-2 p-3 bg-[#181b25] rounded-xl border border-[#4edea3]/30">
            <div className="flex items-center justify-between gap-2">
              <span className="font-headline text-[15px] font-bold text-[#4edea3]">
                {matchResult.canonical_name}
              </span>
              <span className="font-metric text-[10px] text-[#bbcabf] bg-[#262a34] px-2 py-0.5 rounded shrink-0">
                {matchResult.source} ({matchResult.latency_ms}ms)
              </span>
            </div>
            {matchResult.source === 'ai_synthesized' && (
              <span className="font-metric text-[10px] text-[#ffb95f]">
                New movement synthesized with Vision-matched GIF (queued for reviewer audit)
              </span>
            )}
            <button
              type="button"
              onClick={onApply}
              className="w-full h-10 mt-1 rounded-lg bg-[#4edea3] text-[#003824] font-headline text-xs font-bold"
            >
              Apply Movement Swap
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
