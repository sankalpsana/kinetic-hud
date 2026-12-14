'use client';

import type { ReactNode } from 'react';
import type { UserEquipment } from '@/types/workout';

interface EquipmentCategorySectionProps {
  title: string;
  icon: string;
  subtitle?: string;
  badgeText?: string;
  actionStyle?: 'toggle' | 'add';
  headerActions?: ReactNode;
  items: UserEquipment[];
  onToggle: (equipmentTag: string) => void;
  onInspect: (item: UserEquipment) => void;
}

export default function EquipmentCategorySection({
  title,
  icon,
  subtitle,
  badgeText,
  actionStyle = 'toggle',
  headerActions,
  items,
  onToggle,
  onInspect,
}: EquipmentCategorySectionProps) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-1 gap-2">
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[#4edea3] text-[18px]">{icon}</span>
            <h2 className="font-headline text-[16px] text-[#dfe2ef] font-semibold tracking-tight truncate">
              {title}
            </h2>
            {badgeText && (
              <span className="font-metric text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-[#93c5fd]/15 text-[#93c5fd] border border-[#93c5fd]/30 whitespace-nowrap">
                {badgeText}
              </span>
            )}
          </div>
          {subtitle && (
            <span className="font-body text-[11px] text-[#86948a]">{subtitle}</span>
          )}
        </div>
        {headerActions ? (
          <div className="flex items-center gap-1.5 shrink-0">{headerActions}</div>
        ) : (
          <span className="font-metric text-[10px] text-[#86948a] uppercase font-semibold shrink-0">
            {items.length} ITEMS
          </span>
        )}
      </div>

      <div className="bg-[#1c1f29] rounded-xl overflow-hidden border border-[#1F2937] divide-y divide-[#1F2937]">
        {items.map((item) => {
          const isCommunityItem = actionStyle === 'add';
          return (
            <div
              key={item.equipment_tag}
              role="button"
              tabIndex={0}
              onClick={() => onInspect(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onInspect(item);
                }
              }}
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
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`font-body text-[14px] font-semibold leading-snug truncate ${
                        item.is_available ? 'text-[#dfe2ef]' : 'text-[#bbcabf]'
                      }`}
                    >
                      {item.display_name}
                    </span>
                    <span
                      className={`font-metric text-[9px] uppercase font-bold px-1.5 py-0.5 rounded shrink-0 ${
                        isCommunityItem
                          ? 'bg-[#93c5fd]/10 text-[#93c5fd] border border-[#93c5fd]/25'
                          : item.is_available
                          ? 'bg-[#4edea3]/10 text-[#4edea3] border border-[#4edea3]/25'
                          : 'bg-[#262a34] text-[#86948a] border border-[#353943]'
                      }`}
                    >
                      {isCommunityItem ? item.category.replace('_', ' ') : item.is_available ? 'In My Gym' : 'Off'}
                    </span>
                  </div>
                  <span className="font-body text-[11px] text-[#86948a] truncate">
                    {item.resistance_curve || item.common_gym_brands || 'Tap to view details'}
                  </span>
                  {!isCommunityItem && !item.is_available && item.fallback_recommendation && (
                    <div className="flex items-center gap-1 mt-1 text-[#ffb95f] font-body text-[11px] font-medium truncate">
                      <span className="material-symbols-outlined text-[13px] shrink-0">turn_right</span>
                      <span>Auto-swap: {item.fallback_recommendation}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isCommunityItem ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggle(item.equipment_tag);
                    }}
                    className="h-8 px-2.5 rounded-lg bg-[#4edea3]/15 hover:bg-[#4edea3] text-[#4edea3] hover:text-[#003824] border border-[#4edea3]/35 font-metric text-[10px] font-bold uppercase whitespace-nowrap transition-colors"
                  >
                    + Add
                  </button>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.is_available}
                    aria-label={`Toggle ${item.display_name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggle(item.equipment_tag);
                    }}
                    className={`w-12 h-7 rounded-full p-1 transition-colors relative flex items-center shrink-0 ${
                      item.is_available ? 'bg-[#10b981]' : 'bg-[#31353f]'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full transition-transform duration-200 shadow-md ${
                        item.is_available ? 'translate-x-5 bg-[#003824]' : 'translate-x-0 bg-[#86948a]'
                      }`}
                    />
                  </button>
                )}
                <span className="material-symbols-outlined text-[#656f7d] text-[18px]">chevron_right</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
