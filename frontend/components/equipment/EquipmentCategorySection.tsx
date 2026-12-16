'use client';

import type { ReactNode } from 'react';
import type { UserEquipment } from '@/types/workout';

interface EquipmentCategorySectionProps {
  title: string;
  icon: string;
  subtitle?: string;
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
  actionStyle = 'toggle',
  headerActions,
  items,
  onToggle,
  onInspect,
}: EquipmentCategorySectionProps) {
  return (
    <section className="flex flex-col gap-gutter-sm">
      <div className="flex items-center justify-between gap-gutter-sm px-1">
        <div className="flex flex-col min-w-0 flex-1">
          <h2 className="font-title text-title-md text-on-surface leading-snug">{title}</h2>
          {subtitle && (
            <span className="font-body text-body-sm text-on-surface-variant mt-0.5">
              {subtitle}
            </span>
          )}
        </div>
        {headerActions ? (
          <div className="flex items-center gap-gutter-xs shrink-0">{headerActions}</div>
        ) : (
          <span className="font-label text-label-sm text-on-surface-variant shrink-0 whitespace-nowrap tabular-nums">
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </span>
        )}
      </div>

      <div className="rounded-lg bg-surface-container border border-outline-variant divide-y divide-outline-variant overflow-hidden">
        {items.map((item) => {
          const isCommunityItem = actionStyle === 'add';
          const statusLine = !isCommunityItem && !item.is_available && item.fallback_recommendation
            ? `Auto-swap: ${item.fallback_recommendation}`
            : item.is_available
            ? 'In my gym'
            : isCommunityItem
            ? item.resistance_curve || item.common_gym_brands || 'Tap to view details'
            : 'Turned off';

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
              className="p-gutter-md flex items-center justify-between gap-gutter-md cursor-pointer hover:bg-surface-container-high/50 transition-colors duration-state-change"
            >
              <div className="flex items-center gap-gutter-md min-w-0 flex-1">
                {item.image_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={item.image_url}
                    alt={item.display_name}
                    className="w-10 h-10 rounded-md object-cover bg-surface-container-lowest border border-outline-variant shrink-0"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <span
                    className={`w-10 h-10 rounded-md inline-flex items-center justify-center shrink-0 ${
                      item.is_available
                        ? 'bg-surface-container-high text-primary'
                        : 'bg-surface-container-low text-on-surface-variant'
                    }`}
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      {!isCommunityItem && !item.is_available ? 'swap_calls' : icon}
                    </span>
                  </span>
                )}

                <div className="flex flex-col min-w-0 flex-1">
                  <span className="font-title text-title-md text-on-surface leading-snug line-clamp-2 break-words">
                    {item.display_name}
                  </span>
                  <span
                    className={`font-body text-body-sm truncate ${
                      !isCommunityItem && !item.is_available && item.fallback_recommendation
                        ? 'text-tertiary'
                        : 'text-on-surface-variant'
                    }`}
                  >
                    {statusLine}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-gutter-xs shrink-0">
                {isCommunityItem ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggle(item.equipment_tag);
                    }}
                    className="min-h-[34px] px-gutter-md rounded-md bg-secondary-container hover:opacity-90 text-on-secondary-container border border-primary/40 font-label text-label-sm whitespace-nowrap transition-opacity duration-state-change"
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
                    className={`w-12 h-7 rounded-full p-1 flex items-center transition-colors duration-state-change shrink-0 ${
                      item.is_available
                        ? 'bg-primary-container justify-end'
                        : 'bg-surface-container-highest justify-start'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full transition-colors ${
                        item.is_available ? 'bg-on-primary-container' : 'bg-on-surface-variant'
                      }`}
                    />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
