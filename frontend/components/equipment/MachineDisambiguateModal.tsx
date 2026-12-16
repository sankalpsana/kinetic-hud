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
    <div className="fixed inset-0 z-[70] flex items-start sm:items-center justify-center p-page-margin pt-safe pb-safe bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        className="relative my-auto w-full max-w-md bg-surface-container border border-outline-variant rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-2rem)]"
      >
        <div className="p-gutter-lg border-b border-outline-variant flex items-center justify-between bg-surface-container-low">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="material-symbols-outlined text-primary text-headline-md" aria-hidden="true">
              photo_library
            </span>
            <div className="min-w-0">
              <h3 className="font-headline text-headline-md text-on-surface">
                Select your machine
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant truncate">
                Photo matches for &ldquo;<span className="text-primary font-semibold">{searchQuery}</span>&rdquo;
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close machine selector"
            className="w-9 h-9 rounded-full bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-title-md">close</span>
          </button>
        </div>

        <div className="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-md flex-1">
          {isSearching && (
            <div className="py-12 flex flex-col items-center justify-center gap-gutter-sm text-center">
              <span className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
              <p className="font-title text-title-md text-on-surface">
                Finding matching gym machines...
              </p>
              <p className="font-body text-body-sm text-on-surface-variant max-w-xs">
                Looking up photos and resistance styles.
              </p>
            </div>
          )}

          {searchError && !isSearching && (
            <div className="p-gutter-lg bg-error-container/30 border border-error/40 rounded-md text-center flex flex-col items-center gap-gutter-md">
              <p className="font-body text-body-sm text-error">{searchError}</p>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-gutter-lg rounded-md bg-surface-container-high border border-outline-variant font-label text-label-sm text-on-surface"
              >
                Close &amp; refine search
              </button>
            </div>
          )}

          {!isSearching &&
            candidates.map((cand) => (
              <div
                key={cand.id}
                onClick={() => onSelect(cand)}
                className="group bg-surface-container-low hover:bg-surface-container-high border border-outline-variant hover:border-primary rounded-lg p-gutter-md transition-colors duration-state-change cursor-pointer flex flex-col gap-gutter-sm"
              >
                <div className="flex items-start gap-gutter-md">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cand.image_url}
                    alt={cand.display_name}
                    className="w-20 h-20 rounded-md object-contain bg-surface-container-lowest border border-outline-variant shrink-0"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="flex flex-col flex-1 min-w-0 gap-gutter-xs">
                    <span className="self-start px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                      {cand.category.replace('_', ' ')}
                    </span>
                    <h4 className="font-title text-title-md text-on-surface group-hover:text-primary transition-colors leading-snug">
                      {cand.display_name}
                    </h4>
                    <p className="font-body text-body-sm text-on-surface-variant line-clamp-1">
                      {cand.common_gym_brands}
                    </p>
                  </div>
                </div>

                <div className="bg-surface-container rounded-md p-gutter-sm border border-outline-variant flex flex-col gap-gutter-xs text-body-sm">
                  <div className="flex items-start gap-gutter-xs text-primary">
                    <span className="material-symbols-outlined text-body-md mt-0.5">show_chart</span>
                    <span className="text-on-surface">{cand.resistance_curve}</span>
                  </div>
                  {cand.fallback_recommendation && (
                    <div className="flex items-start gap-gutter-xs text-tertiary">
                      <span className="material-symbols-outlined text-body-md mt-0.5">swap_horiz</span>
                      <span className="text-on-surface-variant">
                        Auto-swap: {cand.fallback_recommendation}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="w-full min-h-[44px] rounded-md bg-primary-container hover:opacity-90 text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs"
                >
                  <span className="material-symbols-outlined text-title-md">add_circle</span>
                  <span>Select machine</span>
                </button>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
