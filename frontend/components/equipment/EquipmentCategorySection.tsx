'use client';

import type { UserEquipment } from '@/types/workout';

interface EquipmentCategorySectionProps {
  title: string;
  icon: string;
  items: UserEquipment[];
  onToggle: (equipmentTag: string) => void;
}

export default function EquipmentCategorySection({
  title,
  icon,
  items,
  onToggle,
}: EquipmentCategorySectionProps) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[#4edea3] text-[18px]">{icon}</span>
          <h2 className="font-headline text-[16px] text-[#dfe2ef] font-semibold tracking-tight">
            {title}
          </h2>
        </div>
        <span className="font-metric text-[10px] text-[#86948a] uppercase font-semibold">
          {items.length} ITEMS
        </span>
      </div>

      <div className="bg-[#1c1f29] rounded-xl overflow-hidden border border-[#1F2937] divide-y divide-[#1F2937]">
        {items.map((item) => (
          <div
            key={item.equipment_tag}
            onClick={() => onToggle(item.equipment_tag)}
            className={`flex items-center justify-between p-3.5 cursor-pointer transition-colors ${
              item.is_available ? 'bg-[#1c1f29] hover:bg-[#262a34]' : 'bg-[#181b25] hover:bg-[#1c1f29]'
            }`}
          >
            <div className="flex items-center gap-3 pr-2 flex-1 min-w-0">
              {item.image_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={item.image_url}
                  alt={item.display_name}
                  className="w-12 h-12 rounded-lg object-cover bg-[#0a0d14] border border-[#2b3548] shrink-0"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-[#252a36] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[#86948a] text-[20px]">{icon}</span>
                </div>
              )}
              <div className="flex flex-col min-w-0">
                <span
                  className={`font-body text-[14px] font-semibold leading-snug truncate ${
                    item.is_available ? 'text-[#dfe2ef]' : 'text-[#86948a]'
                  }`}
                >
                  {item.display_name}
                </span>
                <span className="font-body text-[11px] text-[#86948a] truncate">
                  {item.resistance_curve || item.common_gym_brands || 'Configured equipment item'}
                </span>
                {!item.is_available && item.fallback_recommendation && (
                  <div className="flex items-center gap-1 mt-1 text-[#ffb95f] font-body text-[11px] font-medium truncate">
                    <span className="material-symbols-outlined text-[13px] shrink-0">turn_right</span>
                    <span>Auto-swap: {item.fallback_recommendation}</span>
                  </div>
                )}
              </div>
            </div>

            <div
              className={`w-12 h-7 rounded-full p-1 transition-colors relative flex items-center shrink-0 ${
                item.is_available ? 'bg-[#10b981]' : 'bg-[#31353f]'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full transition-transform duration-200 shadow-md ${
                  item.is_available ? 'translate-x-5 bg-[#003824]' : 'translate-x-0 bg-[#86948a]'
                }`}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
