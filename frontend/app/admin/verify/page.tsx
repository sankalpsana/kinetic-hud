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
  const [missingCustomOnly, setMissingCustomOnly] = useState<boolean>(false);
  const [queue, setQueue] = useState<AdminQueuedExercise[]>([]);
  const [allExercises, setAllExercises] = useState<CanonicalExerciseOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  // New exercise drawer state
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [creatingEx, setCreatingEx] = useState<boolean>(false);
  const [newEx, setNewEx] = useState({
    canonical_name: '',
    primary_muscle: 'Chest',
    movement_pattern: 'Horizontal Press',
    equipment_tag: 'machine',
    primary_split: 'PUSH',
    split_rotation: 'A',
    biomechanical_cue: 'Control 3-second eccentric and pause briefly in the deep lengthened stretch.',
    auto_generate_gif: true,
  });

  // Per-card editing & upload state
  const [selectedGifs, setSelectedGifs] = useState<Record<string, string>>({});
  const [editedCues, setEditedCues] = useState<Record<string, string>>({});
  const [catalogSearch, setCatalogSearch] = useState<Record<string, string>>({});
  const [catalogResults, setCatalogResults] = useState<Record<string, CandidateGifOption[]>>({});
  const [mergeTargets, setMergeTargets] = useState<Record<string, string>>({});
  const [regenNotes, setRegenNotes] = useState<Record<string, string>>({});
  const [pendingFrames, setPendingFrames] = useState<Record<string, { f1?: File; f2?: File }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadQueue = useCallback(async () => {
    try {
      const [queueRes, exRes] = await Promise.all([
        api.getReviewQueue(statusFilter, missingCustomOnly),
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
  }, [statusFilter, missingCustomOnly]);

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

  const handleUploadSingleGif = async (ex: AdminQueuedExercise, file: File | undefined) => {
    if (!file) return;
    setBusyId(ex.id);
    try {
      const fd = new FormData();
      fd.append('gif_file', file);
      fd.append('verify_now', 'true');
      if (editedCues[ex.id]?.trim()) fd.append('biomechanical_cue', editedCues[ex.id].trim());
      const res = await api.uploadExerciseVisual(ex.id, fd);
      setSelectedGifs((p) => ({ ...p, [ex.id]: res.gif_url }));
      if (missingCustomOnly || statusFilter === 'auto_unverified,flagged') {
        setQueue((prev) => prev.filter((item) => item.id !== ex.id));
      } else {
        setQueue((prev) => prev.map((item) => (item.id === ex.id ? res.exercise : item)));
      }
      showToast(`Uploaded "${ex.canonical_name}" (${res.gif_size_kb} KB) to Supabase Storage.`);
    } catch (err) {
      console.error('GIF upload failed:', err);
      showToast(err instanceof Error ? err.message : 'Failed to upload GIF.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadFramePair = async (ex: AdminQueuedExercise) => {
    const pair = pendingFrames[ex.id];
    if (!pair?.f1 || !pair?.f2) return;
    setBusyId(ex.id);
    try {
      const fd = new FormData();
      fd.append('frame_1', pair.f1);
      fd.append('frame_2', pair.f2);
      fd.append('verify_now', 'true');
      if (editedCues[ex.id]?.trim()) fd.append('biomechanical_cue', editedCues[ex.id].trim());
      const res = await api.uploadExerciseVisual(ex.id, fd);
      setSelectedGifs((p) => ({ ...p, [ex.id]: res.gif_url }));
      setPendingFrames((p) => ({ ...p, [ex.id]: {} }));
      if (missingCustomOnly || statusFilter === 'auto_unverified,flagged') {
        setQueue((prev) => prev.filter((item) => item.id !== ex.id));
      } else {
        setQueue((prev) => prev.map((item) => (item.id === ex.id ? res.exercise : item)));
      }
      showToast(`Stitched & uploaded "${ex.canonical_name}" (${res.gif_size_kb} KB) to Supabase.`);
    } catch (err) {
      console.error('Frame pair stitch/upload failed:', err);
      showToast(err instanceof Error ? err.message : 'Failed to stitch frames.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRegenerateVisual = async (ex: AdminQueuedExercise) => {
    setBusyId(ex.id);
    try {
      const res = await api.regenerateExerciseVisual(ex.id, regenNotes[ex.id] || '');
      if (res.gif_url) {
        setSelectedGifs((p) => ({ ...p, [ex.id]: res.gif_url as string }));
      }
      setQueue((prev) => prev.map((item) => (item.id === ex.id ? res.exercise : item)));
      showToast(`Regenerated 3D GIF for "${ex.canonical_name}" (${res.gif_size_kb ?? '?'} KB).`);
    } catch (err) {
      console.error('Regenerate visual failed:', err);
      showToast(err instanceof Error ? err.message : 'Gemini visual regeneration failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEx.canonical_name.trim() || creatingEx) return;
    setCreatingEx(true);
    try {
      const res = await api.createAdminExercise(newEx);
      setShowAddForm(false);
      setNewEx((prev) => ({ ...prev, canonical_name: '' }));
      showToast(
        newEx.auto_generate_gif
          ? `Added "${res.exercise.canonical_name}" — Gemini 3D GIF generating in background.`
          : `Added "${res.exercise.canonical_name}" — upload its GIF below.`
      );
      await loadQueue();
    } catch (err) {
      console.error('Create exercise failed:', err);
      showToast(err instanceof Error ? err.message : 'Failed to add exercise.');
    } finally {
      setCreatingEx(false);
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
      <HUDHeader title="Reviewer Portal" backHref="/profile" />

      <main className="flex-1 w-full pt-hud pb-hud-sticky px-page-margin max-w-md mx-auto">
        {authLoading || loading ? (
          <div className="py-20 flex flex-col items-center gap-gutter-sm">
            <span className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
            <span className="font-label text-label-sm text-on-surface-variant">
              Loading verification queue...
            </span>
          </div>
        ) : accessDenied ? (
          <div className="mt-8 bg-surface-container border border-error/40 rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-error text-[40px]">gpp_maybe</span>
            <h1 className="font-headline text-headline-md text-on-surface">
              403 • Reviewer access required
            </h1>
            <p className="font-body text-body-sm text-on-surface-variant">
              This portal is restricted to reviewer accounts.
            </p>
            <Link
              href="/readiness"
              className="mt-1 min-h-[44px] px-gutter-xl rounded-md bg-primary-container text-on-primary-container font-label text-label-lg inline-flex items-center"
            >
              Back to Train
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-primary uppercase">
                  Visual audit queue
                </span>
                <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                  {queue.length} queued
                </span>
              </div>
              <h1 className="font-display text-display-md-mobile text-on-surface">
                Exercise Demo Review
              </h1>
              <p className="font-body text-body-sm text-on-surface-variant">
                Inspect AI-added and flagged exercises, choose the right animation, or merge duplicates.
              </p>
            </div>

            {/* Filter Pills + Add Exercise Toggle */}
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex gap-gutter-xs overflow-x-auto pb-1">
                {[
                  { key: 'auto_unverified,flagged', missing: false, label: 'Pending + Flagged' },
                  { key: 'all', missing: true, label: 'Needs Custom GIF' },
                  { key: 'verified', missing: false, label: 'Verified' },
                  { key: 'all', missing: false, label: 'All' },
                ].map((tab) => {
                  const active = statusFilter === tab.key && missingCustomOnly === tab.missing;
                  return (
                    <button
                      key={`${tab.key}-${tab.missing}`}
                      type="button"
                      onClick={() => {
                        setLoading(true);
                        setStatusFilter(tab.key);
                        setMissingCustomOnly(tab.missing);
                      }}
                      className={`min-h-[34px] px-gutter-md rounded-full font-label text-label-sm whitespace-nowrap border transition-colors ${
                        active
                          ? 'bg-secondary-container text-on-secondary-container border-primary'
                          : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="self-start min-h-[36px] px-gutter-md rounded-md bg-surface-container-high border border-outline-variant text-primary font-label text-label-sm inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {showAddForm ? 'close' : 'add'}
                </span>
                <span>{showAddForm ? 'Cancel' : 'Add New Exercise'}</span>
              </button>

              {showAddForm && (
                <form
                  onSubmit={handleCreateExercise}
                  className="bg-surface-container border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm"
                >
                  <input
                    type="text"
                    required
                    placeholder="Exercise name (e.g., Pendulum Squat)"
                    value={newEx.canonical_name}
                    onChange={(e) => setNewEx((p) => ({ ...p, canonical_name: e.target.value }))}
                    className="min-h-[40px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
                  />
                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <select
                      value={newEx.primary_split}
                      onChange={(e) => setNewEx((p) => ({ ...p, primary_split: e.target.value }))}
                      className="min-h-[38px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
                    >
                      <option value="PUSH">PUSH</option>
                      <option value="PULL">PULL</option>
                      <option value="LEGS">LEGS</option>
                    </select>
                    <select
                      value={newEx.primary_muscle}
                      onChange={(e) => setNewEx((p) => ({ ...p, primary_muscle: e.target.value }))}
                      className="min-h-[38px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
                    >
                      {[
                        'Chest',
                        'Upper Chest',
                        'Lats',
                        'Upper Back',
                        'Traps',
                        'Shoulders',
                        'Rear Delts',
                        'Biceps',
                        'Triceps',
                        'Quadriceps',
                        'Hamstrings',
                        'Glutes',
                        'Adductors',
                        'Calves',
                        'Abs',
                      ].map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <input
                      type="text"
                      placeholder="equipment_tag (machine)"
                      value={newEx.equipment_tag}
                      onChange={(e) => setNewEx((p) => ({ ...p, equipment_tag: e.target.value }))}
                      className="min-h-[38px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
                    />
                    <input
                      type="text"
                      placeholder="Pattern (Squat, Hinge...)"
                      value={newEx.movement_pattern}
                      onChange={(e) => setNewEx((p) => ({ ...p, movement_pattern: e.target.value }))}
                      className="min-h-[38px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={newEx.biomechanical_cue}
                    onChange={(e) => setNewEx((p) => ({ ...p, biomechanical_cue: e.target.value }))}
                    className="p-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface resize-none"
                  />
                  <label className="flex items-center gap-2 text-body-sm text-on-surface-variant">
                    <input
                      type="checkbox"
                      checked={newEx.auto_generate_gif}
                      onChange={(e) => setNewEx((p) => ({ ...p, auto_generate_gif: e.target.checked }))}
                    />
                    <span>Auto-generate 3D GIF with Gemini in background</span>
                  </label>
                  <button
                    type="submit"
                    disabled={creatingEx}
                    className="min-h-[42px] rounded-md bg-primary-container text-on-primary-container font-label text-label-md disabled:opacity-50"
                  >
                    {creatingEx ? 'Saving...' : 'Create Exercise'}
                  </button>
                </form>
              )}
            </div>

            {toast && (
              <div className="p-gutter-md rounded-md bg-secondary-container border border-primary/50 text-body-sm text-primary">
                {toast}
              </div>
            )}

            {queue.length === 0 ? (
              <div className="p-gutter-xl bg-surface-container border border-outline-variant rounded-lg text-center flex flex-col items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-primary text-[36px]">task_alt</span>
                <h2 className="font-title text-title-md text-on-surface">Review queue clear</h2>
                <p className="font-body text-body-sm text-on-surface-variant">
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
                    className="bg-surface-container border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
                  >
                    <div className="flex items-start justify-between gap-gutter-sm">
                      <div>
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <span
                            className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                              ex.verification_status === 'flagged'
                                ? 'bg-error-container/40 text-error'
                                : ex.verification_status === 'verified'
                                ? 'bg-secondary-container text-primary'
                                : 'bg-tertiary-container/20 text-tertiary'
                            }`}
                          >
                            {ex.verification_status}
                          </span>
                          <span className="font-body text-body-sm text-on-surface-variant">
                            {ex.primary_muscle} • {ex.equipment_tag}
                          </span>
                        </div>
                        <h3 className="font-headline text-headline-md text-on-surface mt-1">
                          {ex.canonical_name}
                        </h3>
                      </div>
                    </div>

                    {/* Active Preview */}
                    <div className="w-full h-44 rounded-md bg-surface-container-lowest border border-outline-variant overflow-hidden flex items-center justify-center">
                      {activeGif ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={activeGif} alt={ex.canonical_name} className="w-full h-full object-contain" />
                      ) : (
                        <span className="font-body text-body-sm text-on-surface-variant">No GIF URL selected</span>
                      )}
                    </div>

                    {/* Candidate GIF Grid */}
                    {uniqueCandidates.length > 0 && (
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm text-on-surface-variant uppercase">
                          Candidate demos
                        </span>
                        <div className="grid grid-cols-2 gap-gutter-sm">
                          {uniqueCandidates.slice(0, 8).map((cand) => {
                            const isSelected = activeGif === cand.gif_url;
                            return (
                              <button
                                key={`${ex.id}-${cand.gif_url}`}
                                type="button"
                                onClick={() => setSelectedGifs((p) => ({ ...p, [ex.id]: cand.gif_url }))}
                                className={`p-gutter-sm rounded-md border text-left transition-colors flex flex-col gap-gutter-xs ${
                                  isSelected
                                    ? 'bg-secondary-container/50 border-primary'
                                    : 'bg-surface-container-low border-outline-variant hover:border-primary/50'
                                }`}
                              >
                                <div className="w-full h-24 rounded-sm bg-surface-container-lowest overflow-hidden">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={cand.gif_url}
                                    alt={cand.name}
                                    className="w-full h-full object-contain"
                                  />
                                </div>
                                <span className="font-body text-body-sm text-on-surface line-clamp-1">
                                  {cand.name}
                                </span>
                                {cand.vision_score !== undefined && (
                                  <span className="font-mono text-[11px] text-primary">
                                    Match {(cand.vision_score * 100).toFixed(0)}%
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Custom Supabase Storage Upload & Gemini 3D Regeneration */}
                    <div className="p-gutter-md rounded-md bg-surface-container-low border border-outline-variant flex flex-col gap-gutter-sm">
                      <span className="font-label text-label-sm text-primary uppercase">
                        Upload to Supabase Storage
                      </span>

                      {/* Option A: Direct GIF upload */}
                      <label className="flex items-center justify-between gap-2 min-h-[38px] px-gutter-md rounded-md bg-surface-container border border-outline-variant text-body-sm text-on-surface cursor-pointer hover:border-primary/60">
                        <span>Upload finished .gif</span>
                        <span className="font-label text-label-sm text-primary">Choose GIF</span>
                        <input
                          type="file"
                          accept="image/gif"
                          disabled={busyId === ex.id}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            void handleUploadSingleGif(ex, f);
                          }}
                          className="hidden"
                        />
                      </label>

                      {/* Option B: 2-frame stitch upload */}
                      <div className="flex flex-col gap-gutter-xs pt-1 border-t border-outline-variant/60">
                        <span className="font-body text-[12px] text-on-surface-variant">
                          Or upload Start + Peak frames (auto-stitches 960×540 GIF):
                        </span>
                        <div className="grid grid-cols-2 gap-gutter-xs">
                          <label className="min-h-[36px] px-2 rounded-md bg-surface-container border border-outline-variant text-[12px] text-on-surface-variant flex items-center justify-center cursor-pointer truncate">
                            {pendingFrames[ex.id]?.f1 ? pendingFrames[ex.id]?.f1?.name : '1. Start frame'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) setPendingFrames((p) => ({ ...p, [ex.id]: { ...p[ex.id], f1: f } }));
                              }}
                              className="hidden"
                            />
                          </label>
                          <label className="min-h-[36px] px-2 rounded-md bg-surface-container border border-outline-variant text-[12px] text-on-surface-variant flex items-center justify-center cursor-pointer truncate">
                            {pendingFrames[ex.id]?.f2 ? pendingFrames[ex.id]?.f2?.name : '2. Peak frame'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) setPendingFrames((p) => ({ ...p, [ex.id]: { ...p[ex.id], f2: f } }));
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>
                        {pendingFrames[ex.id]?.f1 && pendingFrames[ex.id]?.f2 && (
                          <button
                            type="button"
                            disabled={busyId === ex.id}
                            onClick={() => handleUploadFramePair(ex)}
                            className="min-h-[38px] rounded-md bg-secondary-container text-on-secondary-container font-label text-label-sm"
                          >
                            {busyId === ex.id ? 'Stitching & Uploading...' : 'Stitch & Upload Pair'}
                          </button>
                        )}
                      </div>

                      {/* Option C: Regenerate with Gemini */}
                      <div className="flex gap-gutter-xs pt-1 border-t border-outline-variant/60">
                        <input
                          type="text"
                          value={regenNotes[ex.id] ?? ''}
                          onChange={(e) => setRegenNotes((p) => ({ ...p, [ex.id]: e.target.value }))}
                          placeholder="Optional camera/cue note..."
                          className="flex-1 min-h-[38px] px-gutter-sm rounded-md bg-surface-container border border-outline-variant text-[12px] text-on-surface"
                        />
                        <button
                          type="button"
                          disabled={busyId === ex.id}
                          onClick={() => handleRegenerateVisual(ex)}
                          className="min-h-[38px] px-gutter-md rounded-md bg-surface-container-high border border-outline-variant text-primary font-label text-label-sm whitespace-nowrap disabled:opacity-50"
                        >
                          {busyId === ex.id ? 'Working...' : 'Regen 3D GIF'}
                        </button>
                      </div>
                    </div>

                    {/* Search Grounded Catalog or Custom URL */}
                    <div className="flex gap-gutter-sm">
                      <input
                        type="text"
                        value={catalogSearch[ex.id] ?? ''}
                        onChange={(e) => setCatalogSearch((p) => ({ ...p, [ex.id]: e.target.value }))}
                        placeholder="Search ExerciseDB catalog..."
                        className="flex-1 min-h-[40px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
                      />
                      <button
                        type="button"
                        onClick={() => handleCatalogSearch(ex)}
                        className="min-h-[40px] px-gutter-md rounded-md bg-surface-container-high border border-outline-variant text-primary font-label text-label-sm"
                      >
                        Search
                      </button>
                    </div>

                    <div className="flex flex-col gap-gutter-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Selected GIF URL
                      </label>
                      <input
                        type="text"
                        value={activeGif}
                        onChange={(e) => setSelectedGifs((p) => ({ ...p, [ex.id]: e.target.value }))}
                        className="min-h-[40px] px-gutter-md rounded-md bg-surface-container-low border border-outline-variant text-body-sm font-mono text-on-surface"
                      />
                    </div>

                    <div className="flex flex-col gap-gutter-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Form cue
                      </label>
                      <textarea
                        rows={2}
                        value={editedCues[ex.id] ?? ''}
                        onChange={(e) => setEditedCues((p) => ({ ...p, [ex.id]: e.target.value }))}
                        className="p-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface resize-none"
                      />
                    </div>

                    {/* Approve vs Merge/Delete */}
                    <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                      <button
                        type="button"
                        disabled={busyId === ex.id || !activeGif}
                        onClick={() => handleApprove(ex)}
                        className="w-full min-h-[44px] rounded-md bg-primary-container hover:opacity-90 text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-title-md">verified</span>
                        <span>{busyId === ex.id ? 'Updating...' : 'Approve & verify'}</span>
                      </button>

                      <div className="flex items-center gap-gutter-sm">
                        <select
                          value={mergeTargets[ex.id] || ''}
                          onChange={(e) => setMergeTargets((p) => ({ ...p, [ex.id]: e.target.value }))}
                          className="flex-1 min-h-[40px] px-gutter-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
                        >
                          <option value="">Delete without merge (or pick target)</option>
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
                          className="min-h-[40px] px-gutter-md rounded-md bg-error-container hover:opacity-90 text-on-error-container font-label text-label-sm shrink-0"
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
