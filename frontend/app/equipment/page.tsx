'use client';

import { useEffect, useRef, useState } from 'react';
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

  // Visual Machine Search Modal State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [disambiguateCandidates, setDisambiguateCandidates] = useState<MachineCandidate[]>([]);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Detail & Universal Catalog Modals
  const [selectedDetailItem, setSelectedDetailItem] = useState<UserEquipment | null>(null);
  const [showCatalogModal, setShowCatalogModal] = useState<boolean>(false);
  const [catalogFocusSearch, setCatalogFocusSearch] = useState<boolean>(false);

  // Manual Gear Add & Feedback State
  const [manualName, setManualName] = useState<string>('');
  const [manualCategory, setManualCategory] = useState<EquipmentCategory>('machines');
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const manualSectionRef = useRef<HTMLElement | null>(null);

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

  // Single clean API write with optimistic rollback and surfaced errors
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
        ? `Added ${changed.display_name} to My Gym`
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
      triggerToast(`Removed ${existing.display_name} from My Gym`);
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
      triggerToast(`Preset applied: ${preset.toUpperCase()}`);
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
    const query = (overrideQuery ?? searchQuery).trim();
    if (!query) return;

    if (overrideQuery) {
      setSearchQuery(query);
    }
    setIsSearching(true);
    setSearchError(null);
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
    setSearchQuery('');

    await persistSingleItem(
      newItem,
      previousList,
      `Added ${cand.display_name} to My Gym`
    );
  };

  const handleAddManual = async () => {
    if (!manualName.trim()) return;

    const previousList = equipmentList;
    const tag = manualName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    if (!tag) {
      setErrorBanner('Please enter at least one letter or number for equipment name.');
      return;
    }

    const newItem: UserEquipment = {
      equipment_tag: tag,
      category: manualCategory,
      display_name: manualName.trim(),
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

    await persistSingleItem(
      newItem,
      previousList,
      `Added ${newItem.display_name} to My Gym`
    );
  };

  const myGymItems = equipmentList.filter((i) => i.in_user_gym !== false);
  const universalCatalogItems = equipmentList.filter((i) => i.in_user_gym === false && !i.is_available);
  const communityPreviewItems = universalCatalogItems.slice(0, 3);

  const freeWeights = myGymItems.filter((i) => i.category === 'free_weights');
  const cablesAndMachines = myGymItems.filter((i) => i.category === 'cables' || i.category === 'machines');
  const accessories = myGymItems.filter((i) => i.category === 'accessories');

  const availableCount = myGymItems.filter((i) => i.is_available).length;
  const disabledCount = myGymItems.length - availableCount;

  const openCatalog = (focusSearch: boolean) => {
    setCatalogFocusSearch(focusSearch);
    setShowCatalogModal(true);
  };

  return (
    <>
      <HUDHeader title="Equipment" />

      <main className="flex flex-col relative w-full pt-hud pb-hud-sticky px-4 max-w-lg mx-auto">
        {authLoading || loadingInventory ? (
          <div className="py-20 flex flex-col items-center gap-3">
            <span className="animate-spin material-symbols-outlined text-[#4edea3] text-[32px]">
              progress_activity
            </span>
            <span className="font-metric text-xs text-[#86948a] uppercase">Loading Gym Equipment...</span>
          </div>
        ) : (
          <div className="flex flex-col w-full space-y-4">
            <div className="flex flex-col gap-1 pt-1">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[#4edea3] text-[20px]">tune</span>
                <span className="font-metric text-[10px] text-[#4edea3] tracking-wider uppercase font-semibold">
                  Gear Setup
                </span>
              </div>
              <h1 className="font-headline text-[26px] font-bold text-[#dfe2ef] tracking-tight">
                Gym Equipment
              </h1>
              <p className="font-body text-[13px] text-[#bbcabf] leading-snug">
                Workouts only pick exercises using equipment you enable below.
              </p>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {[
                { id: 'commercial', label: 'Commercial Gym', icon: 'domain' },
                { id: 'home', label: 'Home / Garage', icon: 'garage' },
                { id: 'hotel', label: 'Hotel / Travel', icon: 'luggage' },
              ].map((p) => {
                const isActive = activePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id as 'commercial' | 'home' | 'hotel')}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full font-metric text-xs uppercase transition-all shadow-md shrink-0 active:scale-95 ${
                      isActive
                        ? 'bg-[#4edea3] text-[#003824] font-bold'
                        : 'bg-[#181b25] text-[#86948a] hover:text-[#dfe2ef] border border-[#1F2937]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">{p.icon}</span>
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-[#1c1f29] rounded-xl p-3 flex flex-col justify-between border border-[#1F2937] shadow-sm">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-metric text-[10px] text-[#bbcabf] uppercase font-semibold">
                    In My Gym
                  </span>
                  <span className="material-symbols-outlined text-[#4edea3] text-[18px]">check_circle</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="font-metric text-[26px] text-[#4edea3] font-bold">{availableCount}</span>
                  <span className="font-body text-[12px] text-[#bbcabf]">ready</span>
                </div>
                <span className="font-body text-[11px] text-[#86948a] mt-0.5">Used in workouts</span>
              </div>

              <div className="bg-[#1c1f29] rounded-xl p-3 flex flex-col justify-between border border-[#1F2937] shadow-sm">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-metric text-[10px] text-[#ffb95f] uppercase font-semibold">
                    Not in My Gym
                  </span>
                  <span className="material-symbols-outlined text-[#ffb95f] text-[18px]">alt_route</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="font-metric text-[26px] text-[#ffb95f] font-bold">{disabledCount}</span>
                  <span className="font-body text-[12px] text-[#bbcabf]">turned off</span>
                </div>
                <span className="font-body text-[11px] text-[#ffb95f] font-medium mt-0.5">Auto-swapped</span>
              </div>
            </div>

            {/* Find Your Machine Search */}
            <section className="flex flex-col gap-2 p-4 bg-gradient-to-b from-[#181f2b] to-[#121620] rounded-2xl border border-[#2b3548] shadow-lg">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#4edea3]/20 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[#4edea3] text-[18px]">search</span>
                </div>
                <div>
                  <h3 className="font-headline text-[15px] text-[#dfe2ef] font-bold tracking-tight">
                    Find Your Machine
                  </h3>
                  <p className="font-body text-[11px] text-[#86948a]">
                    Search a machine name to pick the exact model in your gym with photos
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 mt-1">
                <div className="relative flex-1">
                  <input
                    type="text"
                    placeholder='e.g. "chest press", "hack squat", "lat row"...'
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearchDisambiguate()}
                    className="w-full h-11 pl-9 pr-3 bg-[#0a0d14] rounded-xl border border-[#2c3343] text-sm text-[#dfe2ef] placeholder-[#656f7d] focus:outline-none focus:border-[#4edea3]"
                  />
                  <span className="material-symbols-outlined absolute left-2.5 top-3 text-[#656f7d] text-[18px]">
                    search
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleSearchDisambiguate()}
                  disabled={isSearching || !searchQuery.trim()}
                  className="h-11 px-4 rounded-xl bg-[#4edea3] hover:bg-[#10b981] disabled:opacity-50 text-[#003824] font-headline text-xs font-bold uppercase transition-all flex items-center gap-1.5 shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                  <span>{isSearching ? 'Searching' : 'Find'}</span>
                </button>
              </div>
            </section>

            {errorBanner && (
              <div className="p-3 bg-[#ef4444]/15 border border-[#ef4444]/40 text-[#ffb4ab] rounded-xl text-xs font-body flex items-start justify-between gap-2 shadow-lg">
                <div className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                  <span>{errorBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  aria-label="Dismiss equipment error"
                  className="text-[#ffb4ab] hover:text-white shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
            )}

            {successToast && (
              <div className="p-3 bg-[#003824] border border-[#4edea3] text-[#4edea3] rounded-xl text-xs font-metric font-semibold flex items-center gap-2 shadow-lg">
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                <span>{successToast}</span>
              </div>
            )}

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

            {myGymItems.length === 0 && (
              <div className="p-5 rounded-xl bg-[#181b25] border border-[#2b3548] text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[#86948a] text-[30px]">fitness_center</span>
                <p className="font-body text-xs text-[#bbcabf]">
                  No equipment is currently in your gym list. Browse the catalog or add gear manually below.
                </p>
              </div>
            )}

            {/* Compact Community Catalog Preview (2-3 items) + Show All / Search Modal Triggers */}
            {communityPreviewItems.length > 0 ? (
              <EquipmentCategorySection
                title="More Gym Equipment"
                icon="public"
                badgeText="Added by Others"
                subtitle="Tap any item to inspect or + Add to your gym"
                actionStyle="add"
                headerActions={
                  <>
                    <button
                      type="button"
                      onClick={() => openCatalog(true)}
                      className="h-7 px-2.5 rounded-lg bg-[#262a34] hover:bg-[#31353f] text-[#bbcabf] hover:text-[#dfe2ef] font-metric text-[10px] font-bold uppercase flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[13px]">search</span>
                      <span>Search</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openCatalog(false)}
                      className="h-7 px-2.5 rounded-lg bg-[#4edea3]/15 hover:bg-[#4edea3] text-[#4edea3] hover:text-[#003824] border border-[#4edea3]/30 font-metric text-[10px] font-bold uppercase"
                    >
                      Show All ({universalCatalogItems.length})
                    </button>
                  </>
                }
                items={communityPreviewItems}
                onToggle={toggleItem}
                onInspect={(item) => setSelectedDetailItem(item)}
              />
            ) : (
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#181b25] border border-[#1F2937]">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#4edea3] text-[18px]">public</span>
                  <span className="font-headline text-sm font-semibold text-[#dfe2ef]">
                    All Gym Equipment ({equipmentList.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openCatalog(true)}
                  className="h-8 px-3 rounded-lg bg-[#262a34] hover:bg-[#31353f] text-[#4edea3] font-metric text-[10px] font-bold uppercase flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">search</span>
                  <span>Search Catalog</span>
                </button>
              </div>
            )}

            {/* Manual Gear Addition */}
            <section
              ref={manualSectionRef}
              className="flex flex-col gap-3 p-4 bg-[#181b25] rounded-xl border border-[#1F2937]"
            >
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#4edea3] text-[18px]">add_circle</span>
                <h3 className="font-headline text-[15px] text-[#dfe2ef] font-semibold">
                  Add Equipment Manually
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="e.g. Safety Squat Bar, Swiss Bar..."
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddManual()}
                  className="sm:col-span-2 h-11 px-3 bg-[#0f131c] rounded-xl border border-[#353943] text-sm text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
                />
                <select
                  value={manualCategory}
                  onChange={(e) => setManualCategory(e.target.value as EquipmentCategory)}
                  className="h-11 px-3 bg-[#0f131c] rounded-xl border border-[#353943] text-sm text-[#dfe2ef] focus:outline-none focus:border-[#4edea3]"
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
                className="w-full h-10 rounded-xl bg-[#262f3e] hover:bg-[#344054] disabled:opacity-50 text-[#dfe2ef] font-headline text-xs font-bold uppercase transition-all flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>Add to My Gym</span>
              </button>
            </section>
          </div>
        )}
      </main>

      <UniversalCatalogModal
        isOpen={showCatalogModal}
        items={equipmentList}
        initialFocusSearch={catalogFocusSearch}
        onToggleItem={toggleItem}
        onInspectItem={(item) => setSelectedDetailItem(item)}
        onAddMissingWithAI={(q) => handleSearchDisambiguate(q)}
        onAddMissingManually={(q) => {
          setManualName(q);
          manualSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }}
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
        searchQuery={searchQuery}
        isSearching={isSearching}
        searchError={searchError}
        candidates={disambiguateCandidates}
        onSelect={handleSelectCandidate}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
}
