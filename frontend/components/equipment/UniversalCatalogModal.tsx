'use client';

import { useMemo, useState } from 'react';
import type { EquipmentCategory, UserEquipment } from '@/types/workout';

interface UniversalCatalogModalProps {
  isOpen: boolean;
  items: UserEquipment[];
  initialQuery?: string;
  initialFocusSearch?: boolean;
  onToggleItem: (tag: string) => void;
  onInspectItem: (item: UserEquipment) => void;
  onOpenCustomAdd: (query: string) => void;
  onClose: () => void;
}

const CATEGORY_TABS: Array<{ id: 'all' | EquipmentCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'free_weights', label: 'Free Weights' },
  { id: 'cables', label: 'Cables' },
  { id: 'machines', label: 'Machines' },
  { id: 'accessories', label: 'Accessories' },
];

export default function UniversalCatalogModal({
  isOpen,
  items,
  initialQuery = '',
  initialFocusSearch = false,
  onToggleItem,
  onInspectItem,
  onOpenCustomAdd,
  onClose,
}: UniversalCatalogModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [categoryFilter, setCategoryFilter] = useState<'all' | EquipmentCategory>('all');

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.display_name.toLowerCase().includes(q) ||
        item.equipment_tag.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, query, categoryFilter]);

  if (!isOpen) return null;

  const trimmedQuery = query.trim();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="universal-catalog-title"
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-page-margin pt-safe pb-safe bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface-container border-t sm:border border-outline-variant rounded-t-xl sm:rounded-lg shadow-2xl flex flex-col max-h-[88dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-gutter-lg border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="material-symbols-outlined text-primary text-headline-md" aria-hidden="true">
              public
            </span>
            <div className="min-w-0">
              <h3 id="universal-catalog-title" className="font-headline text-headline-md text-on-surface">
                All gym equipment
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Search the full equipment database
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close equipment catalog"
            className="w-9 h-9 rounded-full bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-title-md">close</span>
          </button>
        </div>

        {/* Search & Category Filters */}
        <div className="p-gutter-md border-b border-outline-variant bg-surface-container flex flex-col gap-gutter-sm">
          <div className="relative">
            <input
              type="text"
              autoFocus={initialFocusSearch}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search machine name or type..."
              className="w-full min-h-[44px] pl-10 pr-9 rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary"
            />
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-title-md">
              search
            </span>
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear catalog search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-gutter-xs overflow-x-auto">
            {CATEGORY_TABS.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`min-h-[32px] px-gutter-md rounded-full font-label text-label-sm whitespace-nowrap border transition-colors ${
                    active
                      ? 'bg-secondary-container text-on-secondary-container border-primary'
                      : 'bg-surface-container-high text-on-surface-variant border-outline-variant hover:text-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Catalog List */}
        <div className="p-gutter-md overflow-y-auto flex flex-col gap-gutter-sm flex-1">
          {filteredItems.length > 0 ? (
            filteredItems.map((item) => {
              const inMyGym = item.in_user_gym !== false;
              return (
                <div
                  key={item.equipment_tag}
                  onClick={() => onInspectItem(item)}
                  className="flex items-center justify-between gap-gutter-sm p-gutter-md rounded-md bg-surface-container-low hover:bg-surface-container-high border border-outline-variant cursor-pointer transition-colors"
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
                      <div className="w-10 h-10 rounded-md bg-surface-container-high flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-on-surface-variant text-title-md">
                          fitness_center
                        </span>
                      </div>
                    )}
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="font-title text-title-md text-on-surface leading-snug line-clamp-2 break-words">
                        {item.display_name}
                      </span>
                      <span className="font-body text-body-sm text-on-surface-variant truncate">
                        {item.resistance_curve || item.common_gym_brands || 'Tap to view details'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleItem(item.equipment_tag);
                    }}
                    className={`shrink-0 min-h-[34px] px-gutter-md rounded-md font-label text-label-sm border transition-colors ${
                      inMyGym && item.is_available
                        ? 'bg-surface-container-high text-on-surface-variant border-outline-variant hover:text-tertiary'
                        : 'bg-secondary-container text-on-secondary-container border-primary/40 hover:opacity-90'
                    }`}
                  >
                    {inMyGym && item.is_available ? 'Turn off' : '+ Add'}
                  </button>
                </div>
              );
            })
          ) : (
            <div className="py-8 px-gutter-md bg-surface-container-low border border-outline-variant rounded-md text-center flex flex-col items-center gap-gutter-md">
              <span className="material-symbols-outlined text-on-surface-variant text-[32px]">
                search_off
              </span>
              <div>
                <h4 className="font-title text-title-md text-on-surface">No results found</h4>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Nothing matched &ldquo;{trimmedQuery || 'this filter'}&rdquo; in the database.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCustomAdd(trimmedQuery);
                }}
                className="w-full min-h-[44px] rounded-md bg-primary-container text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs"
              >
                <span className="material-symbols-outlined text-title-md">add</span>
                <span>Add custom equipment</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
