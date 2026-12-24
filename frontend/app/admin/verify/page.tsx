'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { stitchFramesToGifClient } from '@/lib/clientGif';
import { useSupabaseAuth } from '@/lib/auth';
import AddExerciseModal from '@/components/admin/AddExerciseModal';
import ExerciseReviewPanel, {
  type ExerciseMetadataDraft,
} from '@/components/admin/ExerciseReviewPanel';
import MergeDeleteModal from '@/components/admin/MergeDeleteModal';
import ReviewQueueList from '@/components/admin/ReviewQueueList';
import SplitPromptRulesModal from '@/components/admin/SplitPromptRulesModal';
import type {
  AdminQueueCounts,
  AdminQueuedExercise,
  CandidateGifOption,
  CanonicalExerciseOption,
} from '@/types/workout';

type StatusTabKey = 'needs_review' | 'flagged' | 'needs_custom_gif' | 'verified';

interface PendingFrameState {
  f1?: File;
  f2?: File;
  f1Url?: string;
  f2Url?: string;
}

const DEFAULT_COUNTS: AdminQueueCounts = {
  needs_review: 0,
  flagged: 0,
  needs_custom_gif: 0,
  verified: 0,
  with_user_flags: 0,
  total: 0,
};

function makeDraftFromExercise(ex: AdminQueuedExercise): ExerciseMetadataDraft {
  return {
    canonical_name: ex.canonical_name || '',
    primary_muscle: ex.primary_muscle || 'Chest',
    equipment_tag: ex.equipment_tag || 'machine',
    biomechanical_cue: ex.biomechanical_cue || '',
    tempo_recommendation: ex.tempo_recommendation || '',
    target_muscle_svg_tag: ex.target_muscle_svg_tag || '',
    resistance_profile: ex.resistance_profile || 'lengthened',
    stability_tier: ex.stability_tier || 'A',
  };
}

export default function AdminVerifyPage() {
  const { user, authLoading } = useSupabaseAuth(true);

  const [statusTab, setStatusTab] = useState<StatusTabKey>('needs_review');
  const [splitFilter, setSplitFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [queue, setQueue] = useState<AdminQueuedExercise[]>([]);
  const [counts, setCounts] = useState<AdminQueueCounts>(DEFAULT_COUNTS);
  const [allExercises, setAllExercises] = useState<CanonicalExerciseOption[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showMobileDetail, setShowMobileDetail] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'prompts' | 'upload' | 'pick'>('prompts');

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  // Modals
  const [showSplitRules, setShowSplitRules] = useState<boolean>(false);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [creatingEx, setCreatingEx] = useState<boolean>(false);
  const [showMergeModal, setShowMergeModal] = useState<boolean>(false);

  // Per-exercise working state
  const [selectedGifs, setSelectedGifs] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, ExerciseMetadataDraft>>({});
  const [reviewerNotes, setReviewerNotes] = useState<Record<string, string>>({});
  const [catalogSearch, setCatalogSearch] = useState<Record<string, string>>({});
  const [catalogResults, setCatalogResults] = useState<Record<string, CandidateGifOption[]>>({});
  const [pendingFrames, setPendingFrames] = useState<Record<string, PendingFrameState>>({});
  const [uploadMeta, setUploadMeta] = useState<
    Record<string, { top_bg_mse?: number | null; gif_size_kb?: number | null; isDraft?: boolean }>
  >({});
  const [queuedGenIds, setQueuedGenIds] = useState<Set<string>>(new Set());
  const [busyState, setBusyState] = useState<{ id: string; action: string } | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4200);
  }, []);

  const hydrateRows = useCallback((items: AdminQueuedExercise[]) => {
    setSelectedGifs((prev) => {
      const next = { ...prev };
      for (const item of items) {
        if (!next[item.id] || item.visual_source === 'custom_3d') {
          next[item.id] = item.gif_url || item.candidate_gifs?.[0]?.gif_url || '';
        }
      }
      return next;
    });
    setDrafts((prev) => {
      const next = { ...prev };
      for (const item of items) {
        if (!next[item.id]) {
          next[item.id] = makeDraftFromExercise(item);
        }
      }
      return next;
    });
  }, []);

  const loadQueue = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setRefreshing(true);
      const statusParam =
        statusTab === 'needs_review'
          ? 'auto_unverified,flagged'
          : statusTab === 'flagged'
          ? 'flagged'
          : statusTab === 'verified'
          ? 'verified'
          : 'all';
      const missingCustom = statusTab === 'needs_custom_gif';

      try {
        const queueRes = await api.getReviewQueue(statusParam, missingCustom);
        const items = queueRes.exercises || [];
        setQueue(items);
        setCounts(queueRes.counts || DEFAULT_COUNTS);
        setAccessDenied(false);
        hydrateRows(items);

        // Remove IDs from queuedGenIds once a custom 3D GIF lands
        setQueuedGenIds((prev) => {
          if (prev.size === 0) return prev;
          const next = new Set(prev);
          for (const item of items) {
            if (next.has(item.id) && item.visual_source === 'custom_3d') {
              next.delete(item.id);
            }
          }
          return next;
        });

        setSelectedId((cur) => {
          if (cur && items.some((x) => x.id === cur)) return cur;
          return items[0]?.id || null;
        });

        // Gate library list fetch strictly behind verified reviewer access
        try {
          const exRes = await api.listExercises();
          setAllExercises(exRes.exercises || []);
        } catch (err) {
          console.error('Failed to load exercise library for merge picker:', err);
        }
      } catch (err) {
        if (err instanceof ApiError && (err.status === 403 || err.status === 401)) {
          setAccessDenied(true);
        } else {
          showToast(
            err instanceof Error ? err.message : 'Failed to load verification queue.',
            true
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [statusTab, hydrateRows, showToast]
  );

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadQueue();
    });
    return () => {
      active = false;
    };
  }, [authLoading, user, loadQueue]);

  // Lightweight polling ONLY while background Gemini generation is queued
  useEffect(() => {
    if (queuedGenIds.size === 0 || accessDenied) return;
    const interval = setInterval(() => {
      void loadQueue({ silent: true });
    }, 8000);
    return () => clearInterval(interval);
  }, [queuedGenIds.size, accessDenied, loadQueue]);

  const filteredQueue = useMemo(() => {
    return queue.filter((ex) => {
      if (splitFilter !== 'ALL' && (ex.primary_split || '').toUpperCase() !== splitFilter) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return `${ex.canonical_name} ${ex.primary_muscle} ${ex.equipment_tag} ${ex.primary_split || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [queue, splitFilter, searchQuery]);

  const selectedExercise = useMemo(
    () =>
      filteredQueue.find((x) => x.id === selectedId) ||
      queue.find((x) => x.id === selectedId) ||
      filteredQueue[0] ||
      null,
    [filteredQueue, queue, selectedId]
  );

  const pickNextAfterRemoval = useCallback(
    (removedId: string) => {
      const idx = filteredQueue.findIndex((x) => x.id === removedId);
      const remaining = filteredQueue.filter((x) => x.id !== removedId);
      if (remaining.length === 0) {
        setSelectedId(null);
        setShowMobileDetail(false);
        return;
      }
      const nextItem = remaining[Math.min(Math.max(0, idx), remaining.length - 1)];
      setSelectedId(nextItem.id);
    },
    [filteredQueue]
  );

  const handleCopy = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(`Copied ${label}.`);
      } catch {
        showToast(`Could not copy ${label} — select and copy manually.`, true);
      }
    },
    [showToast]
  );

  const handleSetFrame = useCallback((exerciseId: string, slot: 'f1' | 'f2', file: File) => {
    setPendingFrames((prev) => {
      const cur = prev[exerciseId] || {};
      const oldUrl = slot === 'f1' ? cur.f1Url : cur.f2Url;
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      const nextUrl = URL.createObjectURL(file);
      return {
        ...prev,
        [exerciseId]: {
          ...cur,
          [slot]: file,
          [slot === 'f1' ? 'f1Url' : 'f2Url']: nextUrl,
        },
      };
    });
  }, []);

  const handleClearFrame = useCallback((exerciseId: string, slot: 'f1' | 'f2') => {
    setPendingFrames((prev) => {
      const cur = prev[exerciseId] || {};
      const oldUrl = slot === 'f1' ? cur.f1Url : cur.f2Url;
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      return {
        ...prev,
        [exerciseId]: {
          ...cur,
          [slot]: undefined,
          [slot === 'f1' ? 'f1Url' : 'f2Url']: undefined,
        },
      };
    });
  }, []);

  const handleDraftChange = useCallback(
    (ex: AdminQueuedExercise, patch: Partial<ExerciseMetadataDraft>) => {
      setDrafts((prev) => ({
        ...prev,
        [ex.id]: {
          ...(prev[ex.id] || makeDraftFromExercise(ex)),
          ...patch,
        },
      }));
    },
    []
  );

  const handleApprove = useCallback(
    async (ex: AdminQueuedExercise) => {
      const chosenGif = selectedGifs[ex.id] || ex.gif_url;
      if (!chosenGif) {
        showToast('Select, generate, or upload a GIF before approving.', true);
        return;
      }
      const draft = drafts[ex.id] || makeDraftFromExercise(ex);
      setBusyState({ id: ex.id, action: 'approve' });
      try {
        // Omit poster_image_url so backend preserves existing lightweight poster.jpg
        const res = await api.verifyExercise(ex.id, {
          gif_url: chosenGif,
          canonical_name: draft.canonical_name.trim() || undefined,
          primary_muscle: draft.primary_muscle,
          equipment_tag: draft.equipment_tag,
          biomechanical_cue: draft.biomechanical_cue,
          tempo_recommendation: draft.tempo_recommendation.trim() || undefined,
          target_muscle_svg_tag: draft.target_muscle_svg_tag.trim() || undefined,
          resistance_profile: draft.resistance_profile,
          stability_tier: draft.stability_tier,
        });
        setUploadMeta((prev) => ({
          ...prev,
          [ex.id]: { ...prev[ex.id], isDraft: false },
        }));

        if (statusTab === 'needs_review' || statusTab === 'flagged') {
          pickNextAfterRemoval(ex.id);
          setQueue((prev) => prev.filter((item) => item.id !== ex.id));
        } else {
          setQueue((prev) =>
            prev.map((item) =>
              item.id === ex.id ? { ...item, ...res.exercise, flag_count: 0, flag_reports: [] } : item
            )
          );
        }
        showToast(`Approved & verified "${draft.canonical_name || ex.canonical_name}".`);
        void loadQueue({ silent: true });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to verify exercise.', true);
      } finally {
        setBusyState(null);
      }
    },
    [selectedGifs, drafts, statusTab, pickNextAfterRemoval, showToast, loadQueue]
  );

  const handleUploadFramePair = async (ex: AdminQueuedExercise) => {
    const pair = pendingFrames[ex.id];
    if (!pair?.f1 || !pair?.f2) return;
    const draft = drafts[ex.id] || makeDraftFromExercise(ex);
    setBusyState({ id: ex.id, action: 'upload_pair' });
    try {
      // Stitch 960x540 GIF directly in the browser so the upload stays far under Vercel's 4.5 MB limit
      const stitched = await stitchFramesToGifClient(pair.f1, pair.f2);
      const fd = new FormData();
      fd.append('gif_file', stitched.gifFile);
      // Draft-first: never silently auto-verify before reviewer inspects the stitched loop
      fd.append('verify_now', 'false');
      if (draft.biomechanical_cue.trim()) {
        fd.append('biomechanical_cue', draft.biomechanical_cue.trim());
      }
      const res = await api.uploadExerciseVisual(ex.id, fd);
      const finalMse = res.top_bg_mse ?? stitched.topBgMse;
      setSelectedGifs((prev) => ({ ...prev, [ex.id]: res.gif_url }));
      setUploadMeta((prev) => ({
        ...prev,
        [ex.id]: {
          top_bg_mse: finalMse,
          gif_size_kb: res.gif_size_kb,
          isDraft: true,
        },
      }));
      setQueue((prev) =>
        prev.map((item) =>
          item.id === ex.id
            ? {
                ...item,
                ...res.exercise,
                visual_source: 'custom_3d',
              }
            : item
        )
      );
      showToast(
        `Draft GIF created (${res.gif_size_kb} KB${
          finalMse != null ? `, border MSE ${finalMse}` : ''
        }). Inspect the preview, then click Approve & Verify.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to stitch frames.', true);
    } finally {
      setBusyState(null);
    }
  };

  const handleUploadSingleGif = async (ex: AdminQueuedExercise, file: File) => {
    const draft = drafts[ex.id] || makeDraftFromExercise(ex);
    setBusyState({ id: ex.id, action: 'upload_gif' });
    try {
      const fd = new FormData();
      fd.append('gif_file', file);
      fd.append('verify_now', 'false');
      if (draft.biomechanical_cue.trim()) {
        fd.append('biomechanical_cue', draft.biomechanical_cue.trim());
      }
      const res = await api.uploadExerciseVisual(ex.id, fd);
      setSelectedGifs((prev) => ({ ...prev, [ex.id]: res.gif_url }));
      setUploadMeta((prev) => ({
        ...prev,
        [ex.id]: { gif_size_kb: res.gif_size_kb, isDraft: true },
      }));
      setQueue((prev) =>
        prev.map((item) =>
          item.id === ex.id ? { ...item, ...res.exercise, visual_source: 'custom_3d' } : item
        )
      );
      showToast(`Uploaded draft GIF (${res.gif_size_kb} KB). Review above, then Approve & Verify.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload GIF.', true);
    } finally {
      setBusyState(null);
    }
  };

  const handleRegenerateVisual = async (ex: AdminQueuedExercise) => {
    setBusyState({ id: ex.id, action: 'regen' });
    try {
      const res = await api.regenerateExerciseVisual(ex.id, reviewerNotes[ex.id] || '');
      if (res.gif_url) {
        setSelectedGifs((prev) => ({ ...prev, [ex.id]: res.gif_url as string }));
      }
      setUploadMeta((prev) => ({
        ...prev,
        [ex.id]: {
          top_bg_mse: res.top_bg_mse ?? null,
          gif_size_kb: res.gif_size_kb ?? null,
          isDraft: true,
        },
      }));
      setQueue((prev) =>
        prev.map((item) =>
          item.id === ex.id ? { ...item, ...res.exercise, visual_source: 'custom_3d' } : item
        )
      );
      showToast(
        `Regenerated 3D GIF for "${ex.canonical_name}" (${res.gif_size_kb ?? '?'} KB). Inspect before approving.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gemini visual regeneration failed.', true);
    } finally {
      setBusyState(null);
    }
  };

  const handleCatalogSearch = async (ex: AdminQueuedExercise) => {
    const q = (catalogSearch[ex.id] || ex.canonical_name).trim();
    try {
      const res = await api.searchGifCatalog(q, ex.primary_muscle, 12);
      setCatalogResults((prev) => ({ ...prev, [ex.id]: res.results || [] }));
      if ((res.results || []).length === 0) {
        showToast(`No catalog matches found for "${q}".`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Catalog search failed.', true);
    }
  };

  const handleDismissFlags = async (ex: AdminQueuedExercise) => {
    setBusyState({ id: ex.id, action: 'dismiss_flags' });
    try {
      const res = await api.dismissExerciseFlags(ex.id);
      setQueue((prev) =>
        prev.map((item) =>
          item.id === ex.id
            ? { ...item, ...res.exercise, flag_count: 0, flag_reports: [] }
            : item
        )
      );
      showToast(`Dismissed athlete flag reports for "${ex.canonical_name}".`);
      void loadQueue({ silent: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to dismiss flags.', true);
    } finally {
      setBusyState(null);
    }
  };

  const handleDeleteAlias = async (ex: AdminQueuedExercise, aliasId: string) => {
    setBusyState({ id: ex.id, action: 'delete_alias' });
    try {
      await api.deleteExerciseAlias(aliasId);
      setQueue((prev) =>
        prev.map((item) =>
          item.id === ex.id
            ? { ...item, aliases: (item.aliases || []).filter((a) => a.id !== aliasId) }
            : item
        )
      );
      showToast('Removed alias mapping.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove alias.', true);
    } finally {
      setBusyState(null);
    }
  };

  const handleCreateExercise = async (payload: {
    canonical_name: string;
    primary_muscle: string;
    movement_pattern: string;
    equipment_tag: string;
    primary_split: string;
    split_rotation: string;
    biomechanical_cue: string;
    auto_generate_gif: boolean;
  }) => {
    setCreatingEx(true);
    try {
      const res = await api.createAdminExercise(payload);
      setShowAddModal(false);
      setStatusTab('needs_review');
      setSelectedId(res.exercise.id);
      setShowMobileDetail(true);

      if (res.gif_generation_status === 'queued') {
        setQueuedGenIds((prev) => new Set(prev).add(res.exercise.id));
        setActiveTab('prompts');
        showToast(
          `Added "${res.exercise.canonical_name}" — background 3D GIF generation queued.`
        );
      } else if (res.gif_generation_status === 'skipped_no_key') {
        setActiveTab('upload');
        showToast(
          `Added "${res.exercise.canonical_name}" — no Gemini key configured; copy prompts & upload 2 frames.`
        );
      } else {
        setActiveTab('upload');
        showToast(`Added "${res.exercise.canonical_name}" — ready for 2-frame upload.`);
      }
      await loadQueue({ silent: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create exercise.', true);
    } finally {
      setCreatingEx(false);
    }
  };

  const handleConfirmMergeOrDelete = async (removedId: string, mergeIntoId?: string) => {
    setBusyState({ id: removedId, action: 'merge_delete' });
    try {
      const res = await api.deleteOrMergeExercise(removedId, mergeIntoId);
      setShowMergeModal(false);
      pickNextAfterRemoval(removedId);
      setQueue((prev) => prev.filter((item) => item.id !== removedId));
      setAllExercises((prev) => prev.filter((item) => item.id !== removedId));
      if (mergeIntoId) {
        setSelectedId(mergeIntoId);
        showToast(
          `Merged cleanly — moved ${res.moved_set_logs ?? 0} set log(s) & ${
            res.merged_weight_records ?? 0
          } weight record(s)${res.alias_added ? `, alias "${res.alias_added}" saved` : ''}.`
        );
      } else {
        showToast('Exercise permanently deleted.');
      }
      void loadQueue({ silent: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to merge/delete exercise.', true);
    } finally {
      setBusyState(null);
    }
  };

  // Desktop keyboard shortcuts (disabled when typing in form controls or modal open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSplitRules(false);
        setShowAddModal(false);
        setShowMergeModal(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        showSplitRules ||
        showAddModal ||
        showMergeModal ||
        accessDenied
      ) {
        return;
      }
      if (e.key === '1') setActiveTab('prompts');
      else if (e.key === '2') setActiveTab('upload');
      else if (e.key === '3') setActiveTab('pick');
      else if (e.key.toLowerCase() === 'j' && filteredQueue.length > 0) {
        const idx = filteredQueue.findIndex((x) => x.id === selectedExercise?.id);
        const next = filteredQueue[(idx + 1) % filteredQueue.length];
        if (next) setSelectedId(next.id);
      } else if (e.key.toLowerCase() === 'k' && filteredQueue.length > 0) {
        const idx = filteredQueue.findIndex((x) => x.id === selectedExercise?.id);
        const prev = filteredQueue[(idx - 1 + filteredQueue.length) % filteredQueue.length];
        if (prev) setSelectedId(prev.id);
      } else if (
        e.key.toLowerCase() === 'a' &&
        selectedExercise &&
        !busyState &&
        (selectedGifs[selectedExercise.id] || selectedExercise.gif_url)
      ) {
        void handleApprove(selectedExercise);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    filteredQueue,
    selectedExercise,
    selectedGifs,
    busyState,
    showSplitRules,
    showAddModal,
    showMergeModal,
    accessDenied,
    handleApprove,
  ]);

  const statusTiles: Array<{
    key: StatusTabKey;
    label: string;
    sub: string;
    count: number;
    accent: string;
  }> = [
    {
      key: 'needs_review',
      label: 'Needs Review',
      sub: 'AI-added & flagged',
      count: counts.needs_review,
      accent: 'text-tertiary',
    },
    {
      key: 'flagged',
      label: 'Flagged by Users',
      sub: `${counts.with_user_flags} with athlete notes`,
      count: counts.flagged,
      accent: 'text-error',
    },
    {
      key: 'needs_custom_gif',
      label: 'Needs 3D GIF',
      sub: 'Missing custom visual',
      count: counts.needs_custom_gif,
      accent: 'text-primary',
    },
    {
      key: 'verified',
      label: 'Verified',
      sub: `Live • ${counts.total} total`,
      count: counts.verified,
      accent: 'text-primary',
    },
  ];

  return (
    <div className="min-h-screen w-full bg-surface text-on-surface">
      {/* Full-width Sticky Desktop Header */}
      <header className="sticky top-0 z-40 w-full bg-surface/95 backdrop-blur-xl border-b border-outline-variant">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg overflow-hidden border border-outline-variant bg-surface-container-lowest shrink-0">
              <Image
                src="/logo.png"
                alt="LyftAI Logo"
                width={36}
                height={36}
                className="w-full h-full object-cover"
                priority
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-headline text-headline-md text-on-surface truncate">
                  Reviewer Portal
                </h1>
                <span className="hidden md:inline-block px-2 py-0.5 rounded-full bg-secondary-container text-primary font-label text-[10px]">
                  LyftAI
                </span>
              </div>
              <p className="hidden lg:block font-body text-[12px] text-on-surface-variant truncate">
                Inspect split prompts, upload 2 frames to stitch 3D GIFs, and merge duplicates safely.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!accessDenied && (
              <>
                <button
                  type="button"
                  onClick={() => void loadQueue()}
                  disabled={refreshing}
                  className="hidden sm:inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg bg-surface-container border border-outline-variant hover:border-primary text-[12px] font-label text-on-surface-variant hover:text-on-surface disabled:opacity-50"
                  title="Refresh queue"
                >
                  <span
                    className={`material-symbols-outlined text-[17px] ${refreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  >
                    refresh
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSplitRules(true)}
                  className="min-h-[36px] px-3 rounded-lg bg-surface-container border border-outline-variant hover:border-primary text-[12px] font-label text-on-surface whitespace-nowrap"
                >
                  Split Rules
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="min-h-[36px] px-3.5 rounded-lg bg-primary-container text-on-primary-container text-[12px] font-label font-semibold hover:opacity-90 whitespace-nowrap"
                >
                  + Add Exercise
                </button>
              </>
            )}
            <Link
              href="/readiness"
              className="hidden md:inline-flex min-h-[36px] px-3 rounded-lg items-center text-[12px] font-label text-on-surface-variant hover:text-on-surface border border-transparent hover:border-outline-variant whitespace-nowrap"
            >
              Athlete View
            </Link>
            <Link
              href="/profile"
              className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant hover:border-primary inline-flex items-center justify-center text-on-surface"
              aria-label="Open profile"
            >
              <span className="material-symbols-outlined text-[19px]">person</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-16">
        {authLoading || loading ? (
          <div className="py-24 flex flex-col items-center gap-3">
            <span className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
            <span className="font-label text-label-sm text-on-surface-variant">
              Loading verification queue...
            </span>
          </div>
        ) : accessDenied ? (
          <div className="max-w-md mx-auto mt-10 bg-surface-container border border-error/40 rounded-2xl p-6 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-error text-[40px]">gpp_maybe</span>
            <h2 className="font-headline text-headline-md text-on-surface">
              403 • Reviewer access required
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              This portal is restricted to reviewer accounts.
            </p>
            <Link
              href="/readiness"
              className="mt-1 min-h-[42px] px-5 rounded-lg bg-primary-container text-on-primary-container font-label text-label-lg inline-flex items-center"
            >
              Back to Train
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* 4 Interactive Summary Filter Tiles */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {statusTiles.map((tile) => {
                const active = statusTab === tile.key;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    onClick={() => {
                      setStatusTab(tile.key);
                      setShowMobileDetail(false);
                    }}
                    className={`text-left p-3.5 rounded-xl bg-surface-container border transition-all ${
                      active
                        ? 'border-primary ring-1 ring-primary/30'
                        : 'border-outline-variant hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        {tile.label}
                      </span>
                      <span className={`font-headline text-xl font-bold tabular-nums ${tile.accent}`}>
                        {tile.count}
                      </span>
                    </div>
                    <p className="font-body text-[11px] text-on-surface-variant/80 mt-0.5">
                      {tile.sub}
                    </p>
                  </button>
                );
              })}
            </section>

            {/* Desktop Master-Detail Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className={showMobileDetail ? 'hidden lg:contents' : 'contents'}>
                <ReviewQueueList
                  items={filteredQueue}
                  selectedId={selectedExercise?.id || null}
                  searchQuery={searchQuery}
                  splitFilter={splitFilter}
                  queuedGenIds={queuedGenIds}
                  onSearchChange={setSearchQuery}
                  onSplitFilterChange={setSplitFilter}
                  onSelect={(id) => {
                    setSelectedId(id);
                    setShowMobileDetail(true);
                  }}
                />
              </div>

              <div className={showMobileDetail ? 'contents' : 'hidden lg:contents'}>
                {selectedExercise ? (
                  <ExerciseReviewPanel
                    exercise={selectedExercise}
                    activeTab={activeTab}
                    selectedGif={selectedGifs[selectedExercise.id] || ''}
                    draft={drafts[selectedExercise.id] || makeDraftFromExercise(selectedExercise)}
                    reviewerNotes={reviewerNotes[selectedExercise.id] || ''}
                    frames={pendingFrames[selectedExercise.id] || {}}
                    catalogQuery={catalogSearch[selectedExercise.id] || ''}
                    catalogResults={catalogResults[selectedExercise.id] || []}
                    lastUploadMeta={uploadMeta[selectedExercise.id]}
                    busyAction={
                      busyState?.id === selectedExercise.id ? busyState.action : null
                    }
                    isQueuedGen={queuedGenIds.has(selectedExercise.id)}
                    onBackMobile={() => setShowMobileDetail(false)}
                    onTabChange={setActiveTab}
                    onSelectGif={(url) =>
                      setSelectedGifs((prev) => ({ ...prev, [selectedExercise.id]: url }))
                    }
                    onDraftChange={(patch) => handleDraftChange(selectedExercise, patch)}
                    onReviewerNotesChange={(notes) =>
                      setReviewerNotes((prev) => ({ ...prev, [selectedExercise.id]: notes }))
                    }
                    onSetFrame={(slot, file) => handleSetFrame(selectedExercise.id, slot, file)}
                    onClearFrame={(slot) => handleClearFrame(selectedExercise.id, slot)}
                    onStitchAndUpload={() => void handleUploadFramePair(selectedExercise)}
                    onUploadSingleGif={(file) => void handleUploadSingleGif(selectedExercise, file)}
                    onRegenerate={() => void handleRegenerateVisual(selectedExercise)}
                    onCatalogQueryChange={(q) =>
                      setCatalogSearch((prev) => ({ ...prev, [selectedExercise.id]: q }))
                    }
                    onCatalogSearch={() => void handleCatalogSearch(selectedExercise)}
                    onDismissFlags={() => void handleDismissFlags(selectedExercise)}
                    onDeleteAlias={(aliasId) => void handleDeleteAlias(selectedExercise, aliasId)}
                    onApprove={() => void handleApprove(selectedExercise)}
                    onOpenMergeDelete={() => setShowMergeModal(true)}
                    onCopy={(text, label) => void handleCopy(text, label)}
                  />
                ) : (
                  <section className="lg:col-span-8 xl:col-span-9 bg-surface-container border border-outline-variant rounded-xl p-12 text-center flex flex-col items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-[40px]">task_alt</span>
                    <h2 className="font-headline text-headline-md text-on-surface">
                      All clear in this view
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-variant max-w-sm">
                      No exercises match the selected filter. Switch summary tiles above or add a new exercise.
                    </p>
                    {statusTab === 'needs_review' && counts.needs_custom_gif > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusTab('needs_custom_gif');
                          setShowMobileDetail(false);
                        }}
                        className="mt-2 min-h-[38px] px-4 rounded-lg bg-primary-container text-on-primary-container font-label text-label-sm hover:opacity-90"
                      >
                        View {counts.needs_custom_gif} Needs 3D GIF →
                      </button>
                    )}
                  </section>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Modals */}
      <SplitPromptRulesModal
        isOpen={showSplitRules}
        onClose={() => setShowSplitRules(false)}
        onCopy={(text, label) => void handleCopy(text, label)}
      />

      <AddExerciseModal
        isOpen={showAddModal}
        isCreating={creatingEx}
        onCreate={handleCreateExercise}
        onClose={() => setShowAddModal(false)}
      />

      {selectedExercise && (
        <MergeDeleteModal
          key={`${selectedExercise.id}-${showMergeModal ? 'open' : 'closed'}`}
          isOpen={showMergeModal}
          exercise={selectedExercise}
          allExercises={allExercises}
          isBusy={busyState?.action === 'merge_delete'}
          onConfirm={(removedId, mergeIntoId) =>
            void handleConfirmMergeOrDelete(removedId, mergeIntoId)
          }
          onClose={() => setShowMergeModal(false)}
        />
      )}

      {/* Fixed Bottom-Center Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[80] max-w-md w-[calc(100%-2rem)] px-4 py-2.5 rounded-xl bg-surface-container-high border shadow-2xl text-body-sm text-center ${
            toast.isError
              ? 'border-error text-error'
              : 'border-primary text-on-surface'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
