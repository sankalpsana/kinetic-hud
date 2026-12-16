'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import HUDHeader from '@/components/layout/HUDHeader';
import EquipmentCategorySection from '@/components/equipment/EquipmentCategorySection';
import EquipmentDetailModal from '@/components/equipment/EquipmentDetailModal';
import MachineDisambiguateModal from '@/components/equipment/MachineDisambiguateModal';
import UniversalCatalogModal from '@/components/equipment/UniversalCatalogModal';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import type { EquipmentCategory, MachineCandidate, UserEquipment } from '@/types/workout';

export default function EquipmentPage() {
  const { user, authLoading } = useSupabaseAuth(true);

  const [activePreset, setActivePreset] = useState<'commercial' | 'home' | 'hotel'>('commercial');
  const [equipmentList, setEquipmentList] = useState<UserEquipment[]>([]);
  const [loadingInventory, setLoadingInventory] = useState<boolean>(true);

  // Top Universal Database Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showCatalogModal, setShowCatalogModal] = useState<boolean>(false);
  const [catalogFocusSearch, setCatalogFocusSearch] = useState<boolean>(false);

  // Custom Equipment Drawer/Modal (Photo Match + Manual)
  const [showCustomModal, setShowCustomModal] = useState<boolean>(false);
  const [customTab, setCustomTab] = useState<'photo' | 'manual'>('photo');
  const [photoQuery, setPhotoQuery] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [disambiguateCandidates, setDisambiguateCandidates] = useState<MachineCandidate[]>([]);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [manualName, setManualName] = useState<string>('');
  const [manualCategory, setManualCategory] = useState<EquipmentCategory>('machines');

  const [selectedDetailItem, setSelectedDetailItem] = useState<UserEquipment | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const cacheKey = user ? `kinetic_hud_equipment_${user.id}` : 'kinetic_hud_equipment';

  useEffect(() => {
    if (authLoading || !user) return;
    let mounted = true;

    async function loadEquipment() {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached && mounted) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setEquipmentList(parsed);
            setLoadingInventory(false);
          }
        }
      } catch {
        // Ignore cache read error
      }

      try {
        const data = await api.getEquipment();
        if (!mounted) return;
        if (data.equipment) {
          setEquipmentList(data.equipment);
          localStorage.setItem(cacheKey, JSON.stringify(data.equipment));
        }
      } catch (err) {
        if (mounted) {
          setErrorBanner(
            err instanceof Error ? err.message : 'Unable to sync equipment list with server.'
          );
        }
      } finally {
        if (mounted) setLoadingInventory(false);
      }
    }

    loadEquipment();
    return () => {
      mounted = false;
    };
  }, [authLoading, user, cacheKey]);

  const triggerToast = (msg: string) => {
    setErrorBanner(null);
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const persistSingleItem = async (
    item: UserEquipment,
    previousList: UserEquipment[],
    onSuccessMessage?: string
  ): Promise<boolean> => {
    try {
      const res = await api.saveEquipmentItem(item);
      if (res.item) {
        setEquipmentList((prev) => {
          const exists = prev.some((e) => e.equipment_tag === res.item.equipment_tag);
          const merged = exists
            ? prev.map((e) =>
                e.equipment_tag === res.item.equipment_tag ? { ...res.item, in_user_gym: true } : e
              )
            : [{ ...res.item, in_user_gym: true }, ...prev];
          localStorage.setItem(cacheKey, JSON.stringify(merged));
          return merged;
        });
      }
      if (onSuccessMessage) {
        triggerToast(onSuccessMessage);
      } else {
        setErrorBanner(null);
      }
      return true;
    } catch (e) {
      setEquipmentList(previousList);
      localStorage.setItem(cacheKey, JSON.stringify(previousList));
      setSuccessToast(null);
      setErrorBanner(
        e instanceof Error
          ? `Failed to save ${item.display_name}: ${e.message}`
          : `Failed to save ${item.display_name}. Change reverted.`
      );
      return false;
    }
  };

  const toggleItem = async (tag: string) => {
    const previousList = equipmentList;
    const existing = equipmentList.find((i) => i.equipment_tag === tag);
    if (!existing) return;

    const nextAvailable = existing.in_user_gym === false ? true : !existing.is_available;
    const changed: UserEquipment = {
      ...existing,
      is_available: nextAvailable,
      in_user_gym: true,
    };
    const updated = equipmentList.map((item) =>
      item.equipment_tag === tag ? changed : item
    );

    setEquipmentList(updated);
    localStorage.setItem(cacheKey, JSON.stringify(updated));

    const successMsg =
      existing.in_user_gym === false && nextAvailable
        ? `Added ${changed.display_name} to my gym`
        : undefined;
    await persistSingleItem(changed, previousList, successMsg);
  };

  const removeItem = async (tag: string) => {
    const previousList = equipmentList;
    const existing = equipmentList.find((i) => i.equipment_tag === tag);
    if (!existing) return;

    const updated = equipmentList.map((item) =>
      item.equipment_tag === tag
        ? { ...item, in_user_gym: false, is_available: false }
        : item
    );
    setEquipmentList(updated);
    localStorage.setItem(cacheKey, JSON.stringify(updated));

    try {
      await api.removeEquipmentItem(tag);
      triggerToast(`Removed ${existing.display_name} from my gym`);
    } catch (e) {
      setEquipmentList(previousList);
      localStorage.setItem(cacheKey, JSON.stringify(previousList));
      setSuccessToast(null);
      setErrorBanner(
        e instanceof Error
          ? `Failed to remove ${existing.display_name}: ${e.message}`
          : `Failed to remove ${existing.display_name}. Change reverted.`
      );
    }
  };

  const applyPreset = async (preset: 'commercial' | 'home' | 'hotel') => {
    const previousList = equipmentList;
    const previousPreset = activePreset;
    setActivePreset(preset);
    setErrorBanner(null);

    const homeTags = ['barbell', 'dumbbells', 'squat_rack', 'adjustable_bench'];
    const hotelTags = ['dumbbells', 'adjustable_bench'];

    const updated = equipmentList.map((item) => {
      if (item.in_user_gym === false) {
        return item;
      }
      let isAvailable = item.is_available;
      if (preset === 'commercial') {
        isAvailable = item.equipment_tag !== 'preacher_bench' && item.equipment_tag !== 'hack_squat';
      } else if (preset === 'home') {
        isAvailable = homeTags.includes(item.equipment_tag);
      } else if (preset === 'hotel') {
        isAvailable = hotelTags.includes(item.equipment_tag);
      }
      return { ...item, is_available: isAvailable };
    });

    setEquipmentList(updated);
    localStorage.setItem(cacheKey, JSON.stringify(updated));

    const userGymRows = updated.filter((item) => item.in_user_gym !== false);
    try {
      await api.saveEquipmentBatch(userGymRows);
      triggerToast(`Applied ${preset === 'home' ? 'Home / Garage' : preset === 'hotel' ? 'Hotel / Travel' : 'Commercial'} preset`);
    } catch (e) {
      setActivePreset(previousPreset);
      setEquipmentList(previousList);
      localStorage.setItem(cacheKey, JSON.stringify(previousList));
      setSuccessToast(null);
      setErrorBanner(
        e instanceof Error
          ? `Failed to apply ${preset} preset: ${e.message}`
          : 'Failed to sync preset with server. Changes reverted.'
      );
    }
  };

  const handleSearchDisambiguate = async (overrideQuery?: string) => {
    const query = (overrideQuery ?? photoQuery).trim();
    if (!query) return;

    setPhotoQuery(query);
    setIsSearching(true);
    setSearchError(null);
    setShowCustomModal(false);
    setIsModalOpen(true);

    try {
      const data = await api.searchDisambiguateMachine(query);
      if (data.candidates && data.candidates.length > 0) {
        setDisambiguateCandidates(data.candidates);
      } else {
        setSearchError('No matching machines found. Try searching "chest press", "hack squat", or "lat row".');
        setDisambiguateCandidates([]);
      }
    } catch (err) {
      console.error('Machine search failed:', err);
      setSearchError(
        err instanceof Error
          ? err.message
          : 'Could not reach the machine finder right now. Please try again.'
      );
      setDisambiguateCandidates([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectCandidate = async (cand: MachineCandidate) => {
    const previousList = equipmentList;
    const newItem: UserEquipment = {
      equipment_tag: cand.id,
      category: cand.category || 'machines',
      display_name: cand.display_name,
      image_url: cand.image_url,
      is_available: true,
      in_user_gym: true,
      fallback_recommendation: cand.fallback_recommendation || 'Dumbbells / Cable Machine',
      resistance_curve: cand.resistance_curve,
      common_gym_brands: cand.common_gym_brands,
    };

    const updated = [newItem, ...equipmentList.filter((e) => e.equipment_tag !== cand.id)];
    setEquipmentList(updated);
    localStorage.setItem(cacheKey, JSON.stringify(updated));

    setIsModalOpen(false);
    setPhotoQuery('');
    setSearchQuery('');

    await persistSingleItem(
      newItem,
      previousList,
      `Added ${cand.display_name} to my gym`
    );
  };

  const handleAddManual = async () => {
    const trimmed = manualName.trim();
    if (!trimmed) return;

    const previousList = equipmentList;
    const tag = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    if (!tag) {
      setErrorBanner('Please enter at least one letter or number for equipment name.');
      return;
    }

    const newItem: UserEquipment = {
      equipment_tag: tag,
      category: manualCategory,
      display_name: trimmed,
      image_url:
        manualCategory === 'machines'
          ? 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0577.gif'
          : 'https://cdn.jsdelivr.net/gh/omercotkd/exercises-gifs@main/assets/0313.gif',
      is_available: true,
      in_user_gym: true,
      fallback_recommendation: 'Alternative Free Weight / Bodyweight exercise',
      resistance_curve: 'Feels like standard free weight or machine movement',
      common_gym_brands: 'Commercial / Home standard',
    };

    const updated = [...equipmentList.filter((e) => e.equipment_tag !== tag), newItem];
    setEquipmentList(updated);
    localStorage.setItem(cacheKey, JSON.stringify(updated));
    setManualName('');
    setSearchQuery('');
    setShowCustomModal(false);

    await persistSingleItem(
      newItem,
      previousList,
      `Added ${newItem.display_name} to my gym`
    );
  };

  const normalizedFilter = searchQuery.trim().toLowerCase();
  const matchesFilter = useCallback(
    (item: UserEquipment) => {
      if (!normalizedFilter) return true;
      return (
        item.display_name.toLowerCase().includes(normalizedFilter) ||
        item.equipment_tag.toLowerCase().includes(normalizedFilter) ||
        item.category.toLowerCase().includes(normalizedFilter)
      );
    },
    [normalizedFilter]
  );

  const myGymItems = useMemo(() => equipmentList.filter((i) => i.in_user_gym !== false), [equipmentList]);
  const universalCatalogItems = useMemo(
    () => equipmentList.filter((i) => i.in_user_gym === false && !i.is_available),
    [equipmentList]
  );

  const filteredMyGym = useMemo(() => myGymItems.filter(matchesFilter), [myGymItems, matchesFilter]);
  const filteredCommunity = useMemo(
    () => universalCatalogItems.filter(matchesFilter),
    [universalCatalogItems, matchesFilter]
  );
  const communityPreviewItems = normalizedFilter
    ? filteredCommunity
    : filteredCommunity.slice(0, 3);

  const freeWeights = filteredMyGym.filter((i) => i.category === 'free_weights');
  const cablesAndMachines = filteredMyGym.filter(
    (i) => i.category === 'cables' || i.category === 'machines'
  );
  const accessories = filteredMyGym.filter((i) => i.category === 'accessories');

  const availableCount = myGymItems.filter((i) => i.is_available).length;
  const disabledCount = myGymItems.length - availableCount;

  const openCustomAddModal = (prefill = '') => {
    const clean = prefill.trim();
    if (clean) {
      setPhotoQuery(clean);
      setManualName(clean);
    }
    setCustomTab('photo');
    setShowCustomModal(true);
  };

  const handleUniversalFind = () => {
    setCatalogFocusSearch(false);
    setShowCatalogModal(true);
  };

  return (
    <>
      <HUDHeader title="Gear" />

      <main className="flex-1 w-full max-w-md mx-auto pt-hud pb-hud-sticky px-page-margin flex flex-col gap-gutter-lg">
        {authLoading || loadingInventory ? (
          <div className="py-20 flex flex-col items-center gap-gutter-sm">
            <span className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
            <span className="font-label text-label-sm text-on-surface-variant">
              Loading gym equipment...
            </span>
          </div>
        ) : (
          <>
            {/* Page Intro */}
            <section className="flex flex-col gap-gutter-xs">
              <h1 className="font-display text-display-md-mobile text-on-surface">
                Your Gym Equipment
              </h1>
              <p className="font-body text-body-sm text-on-surface-variant">
                Workouts only pick exercises using gear you have turned on.
              </p>
            </section>

            {/* Gym Presets */}
            <div className="grid grid-cols-3 gap-gutter-xs" role="group" aria-label="Gym preset">
              {[
                { id: 'commercial', label: 'Commercial' },
                { id: 'home', label: 'Home / Garage' },
                { id: 'hotel', label: 'Hotel / Travel' },
              ].map((p) => {
                const active = activePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => applyPreset(p.id as 'commercial' | 'home' | 'hotel')}
                    className={`min-h-[40px] px-gutter-sm py-gutter-xs rounded-full border font-label text-label-sm transition-colors duration-state-change ${
                      active
                        ? 'bg-secondary-container text-on-secondary-container border-primary'
                        : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Summary Counters */}
            <div className="grid grid-cols-2 gap-gutter-md">
              <div className="rounded-lg bg-surface-container border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-primary uppercase">In my gym</span>
                <span className="font-mono text-mono-lg tabular-nums text-on-surface">
                  {availableCount} ready
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Used in workouts
                </span>
              </div>

              <div className="rounded-lg bg-surface-container border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-tertiary uppercase">Turned off</span>
                <span className="font-mono text-mono-lg tabular-nums text-on-surface">
                  {disabledCount} off
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">Auto-swapped</span>
              </div>
            </div>

            {/* Universal Search Bar + Find Button */}
            <div className="flex items-center gap-gutter-sm">
              <div className="relative flex-1 min-w-0">
                <span
                  className="material-symbols-outlined text-title-md text-on-surface-variant absolute left-gutter-md top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleUniversalFind()}
                  placeholder="Search entire equipment database..."
                  className="w-full min-h-[44px] pl-10 pr-gutter-md py-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-sm focus:border-primary focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleUniversalFind}
                className="min-h-[44px] px-gutter-lg rounded-md bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-lg hover:bg-surface-container-highest shrink-0"
              >
                Find
              </button>
            </div>

            {errorBanner && (
              <div className="p-gutter-md bg-error-container/40 border border-error/40 text-error rounded-md text-body-sm flex items-start justify-between gap-gutter-sm">
                <div className="flex items-start gap-gutter-sm">
                  <span className="material-symbols-outlined text-title-md shrink-0">error</span>
                  <span>{errorBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  aria-label="Dismiss error"
                  className="text-error hover:text-on-surface shrink-0"
                >
                  <span className="material-symbols-outlined text-title-md">close</span>
                </button>
              </div>
            )}

            {successToast && (
              <div className="p-gutter-md bg-secondary-container border border-primary/50 text-primary rounded-md text-body-sm flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-title-md shrink-0">check_circle</span>
                <span>{successToast}</span>
              </div>
            )}

            {/* Category Groups */}
            {freeWeights.length > 0 && (
              <EquipmentCategorySection
                title="Free Weights"
                icon="fitness_center"
                items={freeWeights}
                onToggle={toggleItem}
                onInspect={(item) => setSelectedDetailItem(item)}
              />
            )}

            {cablesAndMachines.length > 0 && (
              <EquipmentCategorySection
                title="Cables & Machines"
                icon="precision_manufacturing"
                items={cablesAndMachines}
                onToggle={toggleItem}
                onInspect={(item) => setSelectedDetailItem(item)}
              />
            )}

            {accessories.length > 0 && (
              <EquipmentCategorySection
                title="Accessories & Support Gear"
                icon="sports_gymnastics"
                items={accessories}
                onToggle={toggleItem}
                onInspect={(item) => setSelectedDetailItem(item)}
              />
            )}

            {/* Empty Search -> "No results found" */}
            {normalizedFilter && filteredMyGym.length === 0 && filteredCommunity.length === 0 && (
              <div className="p-gutter-xl rounded-lg bg-surface-container border border-outline-variant text-center flex flex-col items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-on-surface-variant text-[32px]">
                  search_off
                </span>
                <h3 className="font-title text-title-md text-on-surface">No results found</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Nothing in the database matched &ldquo;{searchQuery.trim()}&rdquo;. Add it below using photo search or manual entry.
                </p>
              </div>
            )}

            {!normalizedFilter && myGymItems.length === 0 && (
              <div className="p-gutter-xl rounded-lg bg-surface-container border border-outline-variant text-center flex flex-col items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-on-surface-variant text-[32px]">
                  fitness_center
                </span>
                <p className="font-body text-body-sm text-on-surface-variant">
                  No equipment is currently in your gym list. Browse More Gym Equipment or add custom equipment below.
                </p>
              </div>
            )}

            {/* Community Catalog Preview + Show All */}
            {communityPreviewItems.length > 0 && (
              <EquipmentCategorySection
                title="More Gym Equipment"
                icon="public"
                subtitle="Tap to view or + Add to your gym"
                actionStyle="add"
                headerActions={
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogFocusSearch(false);
                      setShowCatalogModal(true);
                    }}
                    className="min-h-[34px] px-gutter-md rounded-md bg-secondary-container text-on-secondary-container border border-primary/40 font-label text-label-sm whitespace-nowrap"
                  >
                    Show all ({universalCatalogItems.length})
                  </button>
                }
                items={communityPreviewItems}
                onToggle={toggleItem}
                onInspect={(item) => setSelectedDetailItem(item)}
              />
            )}

            {/* Add Custom Equipment Action (Opens Photo + Manual Drawer/Modal) */}
            <button
              type="button"
              onClick={() => openCustomAddModal(searchQuery)}
              className="w-full min-h-[48px] rounded-md bg-surface-container-low border border-outline-variant text-primary font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs hover:bg-surface-container transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add
              </span>
              <span>Add custom equipment</span>
            </button>
          </>
        )}
      </main>

      {/* Custom Equipment Modal (Photo/Image Search + Manual Entry) */}
      {showCustomModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-equip-title"
          className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-0 sm:p-page-margin pt-safe pb-safe bg-black/80 backdrop-blur-sm"
          onClick={() => setShowCustomModal(false)}
        >
          <div
            className="w-full max-w-md bg-surface-container border-t sm:border border-outline-variant rounded-t-xl sm:rounded-lg p-gutter-xl flex flex-col gap-gutter-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 id="custom-equip-title" className="font-headline text-headline-md text-on-surface">
                Add custom equipment
              </h2>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                aria-label="Close custom equipment dialog"
                className="w-9 h-9 rounded-full bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </div>

            {/* Method Switcher: Photo Search vs Manual */}
            <div className="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded-md bg-surface-container-low border border-outline-variant">
              <button
                type="button"
                onClick={() => setCustomTab('photo')}
                className={`min-h-[40px] rounded-sm font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs transition-colors ${
                  customTab === 'photo'
                    ? 'bg-secondary-container text-on-secondary-container'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-body-md">photo_library</span>
                <span>Find with photos</span>
              </button>
              <button
                type="button"
                onClick={() => setCustomTab('manual')}
                className={`min-h-[40px] rounded-sm font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs transition-colors ${
                  customTab === 'manual'
                    ? 'bg-secondary-container text-on-secondary-container'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-body-md">edit</span>
                <span>Add manually</span>
              </button>
            </div>

            {customTab === 'photo' ? (
              <div className="flex flex-col gap-gutter-md">
                <p className="font-body text-body-sm text-on-surface-variant">
                  Describe the machine (e.g., &ldquo;chest press&rdquo;, &ldquo;pendulum squat&rdquo;) to pick the right visual match.
                </p>
                <input
                  type="text"
                  value={photoQuery}
                  onChange={(e) => setPhotoQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearchDisambiguate()}
                  placeholder="e.g., Converging chest press"
                  className="w-full min-h-[48px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleSearchDisambiguate()}
                  disabled={isSearching || !photoQuery.trim()}
                  className="w-full min-h-[48px] rounded-md bg-primary-container hover:opacity-90 disabled:opacity-50 text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs"
                >
                  <span className="material-symbols-outlined text-title-md">auto_awesome</span>
                  <span>{isSearching ? 'Searching photos...' : 'Find matching machines'}</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="manual-gear-name" className="font-label text-label-sm text-on-surface-variant">
                    Equipment name
                  </label>
                  <input
                    id="manual-gear-name"
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddManual()}
                    placeholder="e.g., Belt Squat Machine"
                    className="w-full min-h-[48px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="manual-gear-cat" className="font-label text-label-sm text-on-surface-variant">
                    Category
                  </label>
                  <select
                    id="manual-gear-cat"
                    value={manualCategory}
                    onChange={(e) => setManualCategory(e.target.value as EquipmentCategory)}
                    className="w-full min-h-[48px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
                  >
                    <option value="machines">Cables &amp; Machines</option>
                    <option value="free_weights">Free Weights</option>
                    <option value="accessories">Accessories</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleAddManual}
                  disabled={!manualName.trim()}
                  className="w-full min-h-[48px] rounded-md bg-primary-container hover:opacity-90 disabled:opacity-50 text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs"
                >
                  <span className="material-symbols-outlined text-title-md">add_circle</span>
                  <span>Add to my gym</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <UniversalCatalogModal
        key={`${showCatalogModal}-${searchQuery}`}
        isOpen={showCatalogModal}
        items={equipmentList}
        initialQuery={searchQuery}
        initialFocusSearch={catalogFocusSearch}
        onToggleItem={toggleItem}
        onInspectItem={(item) => setSelectedDetailItem(item)}
        onOpenCustomAdd={(q) => openCustomAddModal(q)}
        onClose={() => setShowCatalogModal(false)}
      />

      <EquipmentDetailModal
        item={selectedDetailItem}
        isOpen={Boolean(selectedDetailItem)}
        onToggleAvailability={toggleItem}
        onRemoveFromGym={removeItem}
        onClose={() => setSelectedDetailItem(null)}
      />

      <MachineDisambiguateModal
        isOpen={isModalOpen}
        searchQuery={photoQuery}
        isSearching={isSearching}
        searchError={searchError}
        candidates={disambiguateCandidates}
        onSelect={handleSelectCandidate}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
}
