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
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 pt-safe pb-safe bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#141824] border-t sm:border border-[#2b3548] rounded-t-2xl sm:rounded-2xl p-5 max-h-[88dvh] overflow-y-auto flex flex-col gap-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with full untruncated name */}
        <div className="flex items-start justify-between gap-3 border-b border-[#242b3d] pb-3">
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded bg-[#4edea3]/10 text-[#4edea3] border border-[#4edea3]/25 font-metric text-[10px] font-bold uppercase">
                {categoryLabel}
              </span>
              <span
                className={`px-2 py-0.5 rounded font-metric text-[10px] font-bold uppercase border ${
                  !inUserGym
                    ? 'bg-[#93c5fd]/10 text-[#93c5fd] border-[#93c5fd]/25'
                    : item.is_available
                    ? 'bg-[#10b981]/15 text-[#4edea3] border-[#10b981]/35'
                    : 'bg-[#262a34] text-[#ffb95f] border-[#ffb95f]/35'
                }`}
              >
                {!inUserGym ? 'In Community Catalog' : item.is_available ? 'Enabled in My Gym' : 'Disabled in My Gym'}
              </span>
            </div>
            <h2
              id="equipment-detail-title"
              className="font-headline text-xl font-bold text-[#dfe2ef] leading-snug break-words"
            >
              {item.display_name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close equipment details"
            className="w-8 h-8 rounded-full bg-[#242b3d] text-[#bbcabf] hover:text-white flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Visual Demo */}
        <div className="w-full h-44 rounded-xl bg-[#0a0d14] border border-[#2b3548] overflow-hidden flex items-center justify-center">
          {item.image_url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={item.image_url}
              alt={item.display_name}
              className="w-full h-full object-contain bg-white"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-[#86948a]">
              <span className="material-symbols-outlined text-[36px]">fitness_center</span>
              <span className="font-metric text-[10px] uppercase">No Photo Available</span>
            </div>
          )}
        </div>

        {/* Full Descriptions */}
        <div className="bg-[#181b25] border border-[#262a34] rounded-xl p-3.5 flex flex-col gap-3 text-xs">
          <div className="flex flex-col gap-0.5">
            <span className="font-metric text-[10px] text-[#4edea3] uppercase font-bold tracking-wider">
              How it feels
            </span>
            <p className="font-body text-[#dfe2ef] leading-relaxed">
              {item.resistance_curve || 'Loaded through the full movement range.'}
            </p>
          </div>

          {item.common_gym_brands && (
            <div className="flex flex-col gap-0.5 pt-2 border-t border-[#262a34]">
              <span className="font-metric text-[10px] text-[#86948a] uppercase font-semibold tracking-wider">
                Common gym brands
              </span>
              <p className="font-body text-[#bbcabf] leading-relaxed">{item.common_gym_brands}</p>
            </div>
          )}

          {item.fallback_recommendation && (
            <div className="flex flex-col gap-0.5 pt-2 border-t border-[#262a34]">
              <span className="font-metric text-[10px] text-[#ffb95f] uppercase font-semibold tracking-wider">
                Auto-swap if missing
              </span>
              <p className="font-body text-[#bbcabf] leading-relaxed">{item.fallback_recommendation}</p>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-[#262a34] text-[10px] font-metric text-[#86948a]">
            <span>ID Tag</span>
            <span className="text-[#bbcabf]">{item.equipment_tag}</span>
          </div>
        </div>

        {/* Direct Actions */}
        <div className="flex flex-col sm:flex-row gap-2">
          {inUserGym ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onToggleAvailability(item.equipment_tag);
                  onClose();
                }}
                className={`flex-1 h-11 rounded-xl font-headline text-xs font-bold uppercase flex items-center justify-center gap-1.5 transition-all ${
                  item.is_available
                    ? 'bg-[#262f3e] hover:bg-[#344054] text-[#ffb95f] border border-[#ffb95f]/30'
                    : 'bg-[#4edea3] hover:bg-[#10b981] text-[#003824]'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]">
                  {item.is_available ? 'pause_circle' : 'check_circle'}
                </span>
                <span>{item.is_available ? 'Disable for Now' : 'Enable in My Gym'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onRemoveFromGym(item.equipment_tag);
                  onClose();
                }}
                className="sm:w-auto h-11 px-4 rounded-xl bg-[#ef4444]/15 hover:bg-[#ef4444]/25 text-[#ffb4ab] border border-[#ef4444]/40 font-headline text-xs font-bold uppercase flex items-center justify-center gap-1.5 transition-all"
              >
                <span className="material-symbols-outlined text-[17px]">delete</span>
                <span>Remove from My Gym</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                onToggleAvailability(item.equipment_tag);
                onClose();
              }}
              className="flex-1 h-11 rounded-xl bg-[#4edea3] hover:bg-[#10b981] text-[#003824] font-headline text-xs font-bold uppercase flex items-center justify-center gap-1.5 shadow-md"
            >
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
              <span>Add to My Gym</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
