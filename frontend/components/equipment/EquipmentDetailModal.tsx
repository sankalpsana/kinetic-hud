'use client';

import type { UserEquipment } from '@/types/workout';

const CATEGORY_LABELS: Record<string, string> = {
  free_weights: 'Free Weights',
  cables: 'Cables',
  machines: 'Machines',
  accessories: 'Accessories',
};

interface EquipmentDetailModalProps {
  item: UserEquipment | null;
  isOpen: boolean;
  onToggleAvailability: (tag: string) => void;
  onRemoveFromGym: (tag: string) => void;
  onClose: () => void;
}

export default function EquipmentDetailModal({
  item,
  isOpen,
  onToggleAvailability,
  onRemoveFromGym,
  onClose,
}: EquipmentDetailModalProps) {
  if (!isOpen || !item) return null;

  const inUserGym = item.in_user_gym !== false;
  const categoryLabel = CATEGORY_LABELS[item.category] || 'Machines';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="equipment-detail-title"
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-page-margin pt-safe pb-safe bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <section
        className="w-full max-w-md rounded-t-xl sm:rounded-lg bg-surface-container border-t border-x sm:border border-outline-variant p-gutter-xl max-h-[88dvh] overflow-y-auto flex flex-col gap-gutter-lg shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle */}
        <div className="w-10 h-1 rounded-full bg-outline-variant mx-auto sm:hidden" />

        {/* Header */}
        <header className="flex items-start justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs min-w-0">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="px-gutter-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                {categoryLabel}
              </span>
              <span
                className={`px-gutter-sm py-0.5 rounded-full bg-surface-container-high font-label text-label-sm ${
                  !inUserGym
                    ? 'text-secondary'
                    : item.is_available
                    ? 'text-primary'
                    : 'text-tertiary'
                }`}
              >
                {!inUserGym ? 'In catalog' : item.is_available ? 'In my gym' : 'Turned off'}
              </span>
            </div>
            <h1
              id="equipment-detail-title"
              className="font-display text-display-md-mobile text-on-surface break-words"
            >
              {item.display_name}
            </h1>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close equipment details"
            className="w-10 h-10 rounded-full bg-surface-container-high border border-outline-variant text-on-surface inline-flex items-center justify-center shrink-0 hover:bg-surface-container-highest"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Equipment Visual */}
        <div className="relative w-full h-44 rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden flex items-center justify-center">
          {item.image_url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={item.image_url}
              alt={item.display_name}
              className="w-full h-full object-contain bg-surface-container-lowest"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <div className="flex flex-col items-center gap-gutter-xs text-on-surface-variant">
              <span className="material-symbols-outlined text-[36px]">fitness_center</span>
              <span className="font-label text-label-sm">No photo available</span>
            </div>
          )}
        </div>

        {/* Plain-Language Details Card */}
        <div className="rounded-lg bg-surface-container-low border border-outline-variant divide-y divide-outline-variant">
          <div className="p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-primary uppercase">Best for</span>
            <p className="font-body text-body-md text-on-surface">
              {item.resistance_curve || 'Loaded smoothly through the full range of motion.'}
            </p>
          </div>

          {item.common_gym_brands && (
            <div className="p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">
                Common gym brands
              </span>
              <p className="font-body text-body-sm text-on-surface">{item.common_gym_brands}</p>
            </div>
          )}

          {item.fallback_recommendation && (
            <div className="p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-tertiary uppercase">
                Auto-swap if turned off
              </span>
              <p className="font-body text-body-sm text-on-surface">
                {item.fallback_recommendation}
              </p>
            </div>
          )}
        </div>

        {/* Switch & Destructive Remove */}
        {inUserGym ? (
          <div className="flex flex-col gap-gutter-md">
            <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col">
                <span className="font-title text-title-md text-on-surface">
                  Available in my gym
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Turn off temporarily if the station is taken
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={item.is_available}
                aria-label="Available in my gym"
                onClick={() => {
                  onToggleAvailability(item.equipment_tag);
                  onClose();
                }}
                className={`w-12 h-7 rounded-full p-1 flex items-center transition-colors duration-state-change shrink-0 ${
                  item.is_available
                    ? 'bg-primary-container justify-end'
                    : 'bg-surface-container-highest justify-start'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full ${
                    item.is_available ? 'bg-on-primary-container' : 'bg-on-surface-variant'
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onRemoveFromGym(item.equipment_tag);
                onClose();
              }}
              className="w-full min-h-[44px] rounded-md text-error font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs hover:bg-surface-container-high transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                delete_outline
              </span>
              <span>Remove from my gym list</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              onToggleAvailability(item.equipment_tag);
              onClose();
            }}
            className="w-full min-h-[48px] rounded-md bg-primary-container hover:opacity-90 text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add_circle
            </span>
            <span>Add to my gym</span>
          </button>
        )}
      </section>
    </div>
  );
}
