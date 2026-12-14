'use client';

import { useMemo, useState } from 'react';
import type { EquipmentCategory, UserEquipment } from '@/types/workout';

interface UniversalCatalogModalProps {
  isOpen: boolean;
  items: UserEquipment[];
  initialFocusSearch?: boolean;
  onToggleItem: (tag: string) => void;
  onInspectItem: (item: UserEquipment) => void;
  onAddMissingWithAI: (query: string) => void;
  onAddMissingManually: (query: string) => void;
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
  initialFocusSearch = false,
  onToggleItem,
  onInspectItem,
  onAddMissingWithAI,
  onAddMissingManually,
  onClose,
}: UniversalCatalogModalProps) {
  const [query, setQuery] = useState('');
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
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 pt-safe pb-safe bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#141824] border-t sm:border border-[#2b3548] rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[88dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-[#242b3d] bg-[#191f2e] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[#4edea3] text-[22px]">public</span>
            <div className="min-w-0">
              <h3 id="universal-catalog-title" className="font-headline text-base font-bold text-[#dfe2ef]">
                All Gym Equipment
              </h3>
              <p className="font-body text-[11px] text-[#86948a]">
                Browse or search community equipment and add to your gym
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close equipment catalog"
            className="w-8 h-8 rounded-full bg-[#242b3d] text-[#bbcabf] hover:text-white flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Search & Category Filters */}
        <div className="p-3.5 border-b border-[#242b3d] bg-[#161a26] space-y-2.5">
          <div className="relative">
            <input
              type="text"
              autoFocus={initialFocusSearch}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search machine name or type..."
              className="w-full h-10 pl-9 pr-8 rounded-xl bg-[#0a0d14] border border-[#2b3548] text-sm text-[#dfe2ef] placeholder-[#656f7d] focus:outline-none focus:border-[#4edea3]"
            />
            <span className="material-symbols-outlined absolute left-2.5 top-2.5 text-[#656f7d] text-[18px]">
              search
            </span>
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear catalog search"
                className="absolute right-2.5 top-2.5 text-[#86948a] hover:text-white"
              >
                <span className="material-symbols-outlined text-[17px]">close</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {CATEGORY_TABS.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-full font-metric text-[10px] font-bold uppercase whitespace-nowrap transition-all ${
                    active
                      ? 'bg-[#4edea3] text-[#003824]'
                      : 'bg-[#1c1f29] text-[#86948a] hover:text-[#dfe2ef] border border-[#262a34]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Catalog List or Empty Search -> Add Flow */}
        <div className="p-3.5 overflow-y-auto space-y-2 flex-1">
          {filteredItems.length > 0 ? (
            filteredItems.map((item) => {
              const inMyGym = item.in_user_gym !== false;
              return (
                <div
                  key={item.equipment_tag}
                  onClick={() => onInspectItem(item)}
                  className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-[#181b25] hover:bg-[#1f2433] border border-[#262a34] cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {item.image_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={item.image_url}
                        alt={item.display_name}
                        className="w-11 h-11 rounded-lg object-cover bg-[#0a0d14] border border-[#2b3548] shrink-0"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-[#252a36] flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[#86948a] text-[18px]">
                          fitness_center
                        </span>
                      </div>
                    )}
                    <div className="flex flex-col min-w-0">
                      <span className="font-body text-sm font-semibold text-[#dfe2ef] truncate">
                        {item.display_name}
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="font-metric text-[9px] uppercase text-[#86948a]">
                          {item.category.replace('_', ' ')}
                        </span>
                        {inMyGym && (
                          <span
                            className={`font-metric text-[9px] uppercase font-bold px-1.5 py-0.5 rounded ${
                              item.is_available
                                ? 'bg-[#4edea3]/10 text-[#4edea3]'
                                : 'bg-[#262a34] text-[#ffb95f]'
                            }`}
                          >
                            {item.is_available ? 'In My Gym' : 'Disabled'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleItem(item.equipment_tag);
                    }}
                    className={`shrink-0 h-8 px-3 rounded-lg font-metric text-[10px] font-bold uppercase transition-colors ${
                      inMyGym && item.is_available
                        ? 'bg-[#262a34] text-[#bbcabf] border border-[#353943] hover:text-[#ffb95f]'
                        : 'bg-[#4edea3]/15 hover:bg-[#4edea3] text-[#4edea3] hover:text-[#003824] border border-[#4edea3]/35'
                    }`}
                  >
                    {inMyGym && item.is_available ? 'Disable' : '+ Add'}
                  </button>
                </div>
              );
            })
          ) : (
            <div className="py-8 px-4 bg-[#181b25] border border-[#2b3548] rounded-xl text-center flex flex-col items-center gap-3">
              <span className="material-symbols-outlined text-[#86948a] text-[34px]">search_off</span>
              <div>
                <h4 className="font-headline text-sm font-bold text-[#dfe2ef]">
                  No equipment matched &ldquo;{trimmedQuery || 'this filter'}&rdquo;
                </h4>
                <p className="font-body text-xs text-[#86948a] mt-1">
                  Add it so you can enable it in your gym and share it in the catalog.
                </p>
              </div>
              {trimmedQuery && (
                <div className="flex flex-col sm:flex-row gap-2 w-full">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onAddMissingWithAI(trimmedQuery);
                    }}
                    className="flex-1 h-10 px-4 rounded-xl bg-[#4edea3] hover:bg-[#10b981] text-[#003824] font-headline text-xs font-bold uppercase flex items-center justify-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                    <span>Not found? Add &ldquo;{trimmedQuery}&rdquo;</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onAddMissingManually(trimmedQuery);
                    }}
                    className="h-10 px-3.5 rounded-xl bg-[#262f3e] hover:bg-[#344054] text-[#dfe2ef] font-headline text-xs font-bold uppercase"
                  >
                    Add Manually
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
