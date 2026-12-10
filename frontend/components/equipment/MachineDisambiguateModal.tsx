'use client';

import type { MachineCandidate } from '@/types/workout';

interface MachineDisambiguateModalProps {
  isOpen: boolean;
  searchQuery: string;
  isSearching: boolean;
  searchError: string | null;
  candidates: MachineCandidate[];
  onSelect: (candidate: MachineCandidate) => void;
  onClose: () => void;
}

export default function MachineDisambiguateModal({
  isOpen,
  searchQuery,
  isSearching,
  searchError,
  candidates,
  onSelect,
  onClose,
}: MachineDisambiguateModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-start sm:items-center justify-center p-4 pt-safe pb-safe bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative my-auto w-full max-w-lg bg-[#141824] border border-[#2b3548] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-2rem)]">
        <div className="p-4 border-b border-[#242b3d] flex items-center justify-between bg-[#191f2e]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[#4edea3] text-[22px]">auto_awesome</span>
            <div>
              <h3 className="font-headline text-[16px] text-[#dfe2ef] font-bold">Select Your Machine</h3>
              <p className="font-body text-[11px] text-[#86948a]">
                Disambiguated options for &ldquo;<span className="text-[#4edea3] font-semibold">{searchQuery}</span>&rdquo;
              </p>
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

        <div className="p-4 overflow-y-auto space-y-3.5 flex-1">
          {isSearching && (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
              <span className="animate-spin material-symbols-outlined text-[#4edea3] text-[36px]">
                progress_activity
              </span>
              <p className="font-headline text-sm font-semibold text-[#dfe2ef]">
                Biomechanics Agent analyzing machine geometry...
              </p>
              <p className="font-body text-xs text-[#86948a] max-w-xs">
                Matching resistance profile, converging tracks, and standard gym brand specs.
              </p>
            </div>
          )}

          {searchError && !isSearching && (
            <div className="p-4 bg-[#2f1b1b] border border-[#ff6e6e]/40 rounded-xl text-center">
              <p className="font-body text-sm text-[#ff9999]">{searchError}</p>
              <button
                type="button"
                onClick={onClose}
                className="mt-3 px-4 py-1.5 rounded-lg bg-[#3d2424] text-xs font-semibold text-[#dfe2ef]"
              >
                Close &amp; Refine Query
              </button>
            </div>
          )}

          {!isSearching &&
            candidates.map((cand) => (
              <div
                key={cand.id}
                onClick={() => onSelect(cand)}
                className="group bg-[#191f2e] hover:bg-[#20273a] border border-[#2b3548] hover:border-[#4edea3] rounded-xl p-3.5 transition-all cursor-pointer shadow-md flex flex-col gap-2.5"
              >
                <div className="flex items-start gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cand.image_url}
                    alt={cand.display_name}
                    className="w-20 h-20 rounded-lg object-cover bg-[#0a0d14] border border-[#343e54] shrink-0 group-hover:scale-105 transition-transform"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="flex flex-col flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#4edea3]/10 text-[#4edea3] font-metric text-[9px] uppercase font-bold tracking-wider">
                        {cand.category}
                      </span>
                      <span className="font-metric text-[9px] text-[#86948a] uppercase truncate">
                        TAG: {cand.id}
                      </span>
                    </div>
                    <h4 className="font-headline text-[15px] font-bold text-[#dfe2ef] group-hover:text-[#4edea3] transition-colors leading-snug mt-1">
                      {cand.display_name}
                    </h4>
                    <p className="font-body text-[11px] text-[#a0afbe] mt-0.5 line-clamp-1">
                      {cand.common_gym_brands}
                    </p>
                  </div>
                </div>

                <div className="bg-[#121620] rounded-lg p-2.5 border border-[#232938] flex flex-col gap-1 text-[11px]">
                  <div className="flex items-center gap-1.5 text-[#4edea3]">
                    <span className="material-symbols-outlined text-[15px]">show_chart</span>
                    <span className="font-headline font-semibold">Resistance Curve:</span>
                    <span className="text-[#dfe2ef]">{cand.resistance_curve}</span>
                  </div>
                  {cand.fallback_recommendation && (
                    <div className="flex items-center gap-1.5 text-[#ffb95f] mt-0.5">
                      <span className="material-symbols-outlined text-[14px]">swap_horiz</span>
                      <span className="font-semibold">Auto-Swap:</span>
                      <span className="text-[#bbcabf] truncate">{cand.fallback_recommendation}</span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="w-full py-2 rounded-lg bg-[#4edea3] hover:bg-[#10b981] text-[#003824] font-headline text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-md"
                >
                  <span className="material-symbols-outlined text-[16px]">add_circle</span>
                  <span>Select This Machine</span>
                </button>
              </div>
            ))}
        </div>

        <div className="p-3 bg-[#121620] border-t border-[#242b3d] flex items-center justify-between text-xs text-[#86948a]">
          <span>Tapping a card saves it immediately to Cables &amp; Machines.</span>
          <button type="button" onClick={onClose} className="font-semibold text-[#dfe2ef] hover:underline">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
