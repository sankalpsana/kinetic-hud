'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import HUDHeader from '@/components/layout/HUDHeader';
import { api, ApiError } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import type {
  AdminQueuedExercise,
  CandidateGifOption,
  CanonicalExerciseOption,
} from '@/types/workout';

export default function AdminVerifyPage() {
  const { user, authLoading } = useSupabaseAuth(true);

  const [statusFilter, setStatusFilter] = useState<string>('auto_unverified,flagged');
  const [queue, setQueue] = useState<AdminQueuedExercise[]>([]);
  const [allExercises, setAllExercises] = useState<CanonicalExerciseOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  // Per-card editing state
  const [selectedGifs, setSelectedGifs] = useState<Record<string, string>>({});
  const [editedCues, setEditedCues] = useState<Record<string, string>>({});
  const [catalogSearch, setCatalogSearch] = useState<Record<string, string>>({});
  const [catalogResults, setCatalogResults] = useState<Record<string, CandidateGifOption[]>>({});
  const [mergeTargets, setMergeTargets] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadQueue = useCallback(async () => {
    try {
      const [queueRes, exRes] = await Promise.all([
        api.getReviewQueue(statusFilter),
        api.listExercises(),
      ]);
      const items = queueRes.exercises || [];
      setQueue(items);
      setAllExercises(exRes.exercises || []);
      setAccessDenied(false);

      const initialGifs: Record<string, string> = {};
      const initialCues: Record<string, string> = {};
      for (const item of items) {
        initialGifs[item.id] = item.gif_url || item.candidate_gifs?.[0]?.gif_url || '';
        initialCues[item.id] = item.biomechanical_cue || '';
      }
      setSelectedGifs(initialGifs);
      setEditedCues(initialCues);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 401)) {
        setAccessDenied(true);
      } else {
        console.error('Failed to load reviewer queue:', err);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        loadQueue();
      }
    });
    return () => {
      active = false;
    };
  }, [authLoading, user, loadQueue]);

  const handleCatalogSearch = async (ex: AdminQueuedExercise) => {
    const q = (catalogSearch[ex.id] || ex.canonical_name).trim();
    try {
      const res = await api.searchGifCatalog(q, ex.primary_muscle, 8);
      setCatalogResults((prev) => ({ ...prev, [ex.id]: res.results || [] }));
    } catch (err) {
      console.error('Catalog search failed:', err);
    }
  };

  const handleApprove = async (ex: AdminQueuedExercise) => {
    const chosenGif = selectedGifs[ex.id] || ex.gif_url;
    if (!chosenGif) return;
    setBusyId(ex.id);
    try {
      await api.verifyExercise(ex.id, {
        gif_url: chosenGif,
        poster_image_url: chosenGif,
        biomechanical_cue: editedCues[ex.id],
      });
      setQueue((prev) => prev.filter((item) => item.id !== ex.id));
      showToast(`Verified "${ex.canonical_name}" cleanly.`);
    } catch (err) {
      console.error('Verify failed:', err);
      showToast('Failed to verify exercise.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOrMerge = async (ex: AdminQueuedExercise) => {
    const mergeId = mergeTargets[ex.id] || undefined;
    setBusyId(ex.id);
    try {
      await api.deleteOrMergeExercise(ex.id, mergeId);
      setQueue((prev) => prev.filter((item) => item.id !== ex.id));
      showToast(mergeId ? `Merged "${ex.canonical_name}" into canonical alias.` : `Deleted "${ex.canonical_name}".`);
    } catch (err) {
      console.error('Delete/merge failed:', err);
      showToast('Failed to delete/merge exercise.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <HUDHeader title="Reviewer Portal" />

      <main className="flex flex-col relative w-full pt-hud pb-hud-sticky px-4 max-w-lg mx-auto">
        {authLoading || loading ? (
          <div className="py-20 flex flex-col items-center gap-3">
            <span className="animate-spin material-symbols-outlined text-[#4edea3] text-[32px]">
              progress_activity
            </span>
            <span className="font-metric text-xs text-[#86948a] uppercase">Loading Verification Queue...</span>
          </div>
        ) : accessDenied ? (
          <div className="mt-8 bg-[#181b25] border border-[#ef4444]/40 rounded-2xl p-6 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[#ffb4ab] text-[42px]">gpp_maybe</span>
            <h1 className="font-headline text-xl font-bold text-[#dfe2ef]">403 • Reviewer Access Required</h1>
            <p className="font-body text-xs text-[#bbcabf]">
              This verification portal is restricted to users with <code className="text-[#4edea3]">role = &apos;reviewer&apos;</code>.
            </p>
            <Link
              href="/readiness"
              className="mt-2 px-5 py-2.5 rounded-xl bg-[#4edea3] text-[#003824] font-headline text-xs font-bold uppercase"
            >
              Return to Athlete Cockpit
            </Link>
          </div>
        ) : (
          <div className="flex flex-col space-y-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-metric text-[10px] text-[#4edea3] uppercase tracking-widest font-bold">
                  Visual Audit Pipeline
                </span>
                <span className="font-metric text-xs text-[#bbcabf]">{queue.length} QUEUED</span>
              </div>
              <h1 className="font-headline text-2xl font-bold text-[#dfe2ef]">Exercise GIF Review</h1>
              <p className="font-body text-xs text-[#86948a]">
                Inspect AI-synthesized and athlete-flagged exercises. Pick the accurate ExerciseDB loop or merge duplicates.
              </p>
            </div>

            {/* Filter Pills */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {[
                { key: 'auto_unverified,flagged', label: 'Pending + Flagged' },
                { key: 'auto_unverified', label: 'AI Unverified' },
                { key: 'flagged', label: 'Athlete Flagged' },
                { key: 'verified', label: 'Verified' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-full font-metric text-[11px] uppercase font-bold whitespace-nowrap transition-all ${
                    statusFilter === tab.key
                      ? 'bg-[#4edea3] text-[#003824]'
                      : 'bg-[#181b25] text-[#86948a] border border-[#2b3548]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {toast && (
              <div className="p-3 rounded-xl bg-[#003824] border border-[#4edea3] text-xs font-metric text-[#4edea3]">
                {toast}
              </div>
            )}

            {queue.length === 0 ? (
              <div className="p-8 bg-[#181b25] border border-[#2b3548] rounded-2xl text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[#4edea3] text-[40px]">task_alt</span>
                <h2 className="font-headline text-base font-bold text-[#dfe2ef]">Review Queue Clear</h2>
                <p className="font-body text-xs text-[#86948a]">
                  No exercises matching filter &ldquo;{statusFilter}&rdquo;.
                </p>
              </div>
            ) : (
              queue.map((ex) => {
                const activeGif = selectedGifs[ex.id] || ex.gif_url;
                const candidates = [
                  ...(ex.candidate_gifs || []),
                  ...(catalogResults[ex.id] || []),
                ];
                // Deduplicate candidates by gif_url
                const seenUrls = new Set<string>();
                const uniqueCandidates = candidates.filter((c) => {
                  if (!c.gif_url || seenUrls.has(c.gif_url)) return false;
                  seenUrls.add(c.gif_url);
                  return true;
                });

                return (
                  <div
                    key={ex.id}
                    className="bg-[#1c1f29] border border-[#2b3548] rounded-2xl p-4 flex flex-col gap-3 shadow-lg"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded font-metric text-[10px] font-bold uppercase ${
                              ex.verification_status === 'flagged'
                                ? 'bg-[#ef4444]/20 text-[#ffb4ab]'
                                : ex.verification_status === 'verified'
                                ? 'bg-[#4edea3]/20 text-[#4edea3]'
                                : 'bg-[#ffb95f]/20 text-[#ffb95f]'
                            }`}
                          >
                            {ex.verification_status}
                          </span>
                          <span className="font-metric text-[10px] text-[#86948a] uppercase">
                            {ex.primary_muscle} • {ex.equipment_tag}
                          </span>
                        </div>
                        <h3 className="font-headline text-lg font-bold text-[#dfe2ef] mt-1">
                          {ex.canonical_name}
                        </h3>
                      </div>
                    </div>

                    {/* Active Preview */}
                    <div className="w-full h-44 rounded-xl bg-white border border-[#2b3548] overflow-hidden flex items-center justify-center">
                      {activeGif ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={activeGif} alt={ex.canonical_name} className="w-full h-full object-contain" />
                      ) : (
                        <span className="font-metric text-xs text-slate-500">No GIF URL selected</span>
                      )}
                    </div>

                    {/* Candidate GIF Grid */}
                    {uniqueCandidates.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        <span className="font-metric text-[10px] text-[#86948a] uppercase font-bold">
                          Candidate GIFs (Tap to Preview &amp; Select)
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          {uniqueCandidates.slice(0, 8).map((cand) => {
                            const isSelected = activeGif === cand.gif_url;
                            return (
                              <button
                                key={`${ex.id}-${cand.gif_url}`}
                                type="button"
                                onClick={() => setSelectedGifs((p) => ({ ...p, [ex.id]: cand.gif_url }))}
                                className={`p-2 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                                  isSelected
                                    ? 'bg-[#003824]/50 border-[#4edea3]'
                                    : 'bg-[#141824] border-[#2b3548] hover:border-[#4edea3]/50'
                                }`}
                              >
                                <div className="w-full h-24 rounded-lg bg-white overflow-hidden">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={cand.gif_url}
                                    alt={cand.name}
                                    className="w-full h-full object-contain"
                                  />
                                </div>
                                <span className="font-body text-[11px] font-semibold text-[#dfe2ef] line-clamp-1">
                                  {cand.name}
                                </span>
                                {cand.vision_score !== undefined && (
                                  <span className="font-metric text-[9px] text-[#4edea3]">
                                    Vision Score: {(cand.vision_score * 100).toFixed(0)}%
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Search Grounded Catalog or Custom URL */}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={catalogSearch[ex.id] ?? ''}
                        onChange={(e) => setCatalogSearch((p) => ({ ...p, [ex.id]: e.target.value }))}
                        placeholder="Search ExerciseDB catalog (e.g. pendulum squat)..."
                        className="flex-1 h-9 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-xs text-[#dfe2ef]"
                      />
                      <button
                        type="button"
                        onClick={() => handleCatalogSearch(ex)}
                        className="h-9 px-3 rounded-lg bg-[#262a34] text-[#4edea3] font-metric text-xs font-bold uppercase"
                      >
                        Search
                      </button>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="font-metric text-[10px] text-[#86948a] uppercase">
                        Selected GIF URL
                      </label>
                      <input
                        type="text"
                        value={activeGif}
                        onChange={(e) => setSelectedGifs((p) => ({ ...p, [ex.id]: e.target.value }))}
                        className="h-9 px-3 rounded-lg bg-[#0f131c] border border-[#2b3548] text-[11px] font-metric text-[#dfe2ef]"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="font-metric text-[10px] text-[#86948a] uppercase">
                        Biomechanical Cue
                      </label>
                      <textarea
                        rows={2}
                        value={editedCues[ex.id] ?? ''}
                        onChange={(e) => setEditedCues((p) => ({ ...p, [ex.id]: e.target.value }))}
                        className="p-2 rounded-lg bg-[#0f131c] border border-[#2b3548] text-xs text-[#dfe2ef] resize-none"
                      />
                    </div>

                    {/* Approve vs Merge/Delete */}
                    <div className="flex flex-col gap-2 pt-2 border-t border-[#2b3548]">
                      <button
                        type="button"
                        disabled={busyId === ex.id || !activeGif}
                        onClick={() => handleApprove(ex)}
                        className="w-full h-10 rounded-xl bg-[#4edea3] hover:bg-[#10b981] text-[#003824] font-headline text-xs font-bold uppercase flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[16px]">verified</span>
                        <span>{busyId === ex.id ? 'Updating...' : 'Approve & Mark Verified'}</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <select
                          value={mergeTargets[ex.id] || ''}
                          onChange={(e) => setMergeTargets((p) => ({ ...p, [ex.id]: e.target.value }))}
                          className="flex-1 h-9 px-2 rounded-lg bg-[#0f131c] border border-[#2b3548] text-[11px] text-[#dfe2ef]"
                        >
                          <option value="">Delete without merge (or pick canonical to merge alias)</option>
                          {allExercises
                            .filter((opt) => opt.id !== ex.id)
                            .map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                Merge into: {opt.canonical_name}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          disabled={busyId === ex.id}
                          onClick={() => handleDeleteOrMerge(ex)}
                          className="h-9 px-3 rounded-lg bg-[#3d1f24] hover:bg-[#ef4444] text-[#ffb4ab] hover:text-white font-metric text-[11px] font-bold uppercase shrink-0"
                        >
                          {mergeTargets[ex.id] ? 'Merge' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>
    </>
  );
}
