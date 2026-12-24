'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import HUDHeader from '@/components/layout/HUDHeader';
import { useToast } from '@/components/layout/ToastProvider';
import RecapView from '@/components/summary/RecapView';
import HistoryTimeline from '@/components/summary/HistoryTimeline';
import WorkoutEditorModal, { type EditFormState } from '@/components/summary/WorkoutEditorModal';
import DeleteSessionDialog from '@/components/summary/DeleteSessionDialog';
import confetti from 'canvas-confetti';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import {
  clearSummaryCache,
  getCachedSessions,
  getCachedSummary,
  setCachedSessions,
  setCachedSummary,
} from '@/lib/summaryCache';
import {
  invalidateCachedReadiness,
  setCachedReadinessFromLatestSession,
} from '@/lib/readinessCache';
import type {
  CanonicalExerciseOption,
  PastSession,
  SessionExercise,
  SummaryData,
} from '@/types/workout';

const SESSIONS_PAGE_SIZE = 10;

function SummaryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading } = useSupabaseAuth(true);
  const { showToast: pushGlobalToast } = useToast();

  const isCompletedLaunch = searchParams.get('completed') === '1';

  const [activeTab, setActiveTab] = useState<'recap' | 'history'>(
    isCompletedLaunch ? 'recap' : 'history'
  );
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [pastSessions, setPastSessions] = useState<PastSession[]>([]);
  const [hasMoreSessions, setHasMoreSessions] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(true);

  const [availableExercises, setAvailableExercises] = useState<CanonicalExerciseOption[]>([]);
  const [selectedAddExerciseId, setSelectedAddExerciseId] = useState<string>('');

  const [sessionToDelete, setSessionToDelete] = useState<PastSession | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const [editingSession, setEditingSession] = useState<PastSession | null>(null);
  const [editFormData, setEditFormData] = useState<EditFormState | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);

  const showToast = useCallback(
    (msg: string) => {
      pushGlobalToast({
        message: msg,
        variant: msg.toLowerCase().includes('could not') || msg.toLowerCase().includes('failed')
          ? 'error'
          : 'success',
      });
    },
    [pushGlobalToast]
  );

  // Sync tab when URL query changes between /summary?completed=1 and /summary
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setActiveTab(isCompletedLaunch ? 'recap' : 'history');
    });
    return () => cancelAnimationFrame(raf);
  }, [isCompletedLaunch]);

  const userId = user?.id;

  const fetchSessions = useCallback(
    async (options?: { silent?: boolean; includeRecap?: boolean }) => {
      if (!options?.silent) {
        setIsLoadingHistory(true);
      }
      try {
        const data = await api.getSessions(
          SESSIONS_PAGE_SIZE,
          0,
          options?.includeRecap ?? true
        );
        const sessions = data.sessions || [];
        const hasMore = Boolean(data.has_more);
        setPastSessions(sessions);
        setHasMoreSessions(hasMore);
        if (userId) {
          setCachedSessions(userId, { sessions, hasMore });
        }
        if (data.latest_recap) {
          setSummary(data.latest_recap);
          if (userId) {
            setCachedSummary(userId, data.latest_recap);
          }
        }
      } catch (err) {
        console.warn('Failed to load sessions:', err);
      } finally {
        setIsLoadingHistory(false);
      }
    },
    [userId]
  );

  const handleLoadMoreSessions = useCallback(async () => {
    if (isLoadingMore || !hasMoreSessions) return;
    setIsLoadingMore(true);
    try {
      const data = await api.getSessions(SESSIONS_PAGE_SIZE, pastSessions.length, false);
      const nextRows = data.sessions || [];
      setPastSessions((prev) => {
        const seen = new Set(prev.map((s) => s.id));
        return [...prev, ...nextRows.filter((s) => !seen.has(s.id))];
      });
      setHasMoreSessions(Boolean(data.has_more));
    } catch (err) {
      console.warn('Failed to load older sessions:', err);
      showToast('Could not load older workouts.');
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasMoreSessions, isLoadingMore, pastSessions.length, showToast]);

  useEffect(() => {
    if (authLoading || !user) return;
    let mounted = true;
    const activeUserId = user.id;

    async function initSummary() {
      if (isCompletedLaunch) {
        try {
          confetti({
            particleCount: 40,
            spread: 55,
            origin: { y: 0.6 },
            colors: ['#78FFBD', '#2EE59D', '#98D3B1'],
            disableForReducedMotion: true,
          });
        } catch {
          // Ignore
        }
      }

      // Hydrate synchronously from user-scoped client cache for 0 ms perceived navigation
      const cachedSummary = getCachedSummary(activeUserId);
      if (cachedSummary && mounted) {
        setSummary(cachedSummary);
      }
      const cachedPage = getCachedSessions(activeUserId);
      if (cachedPage && cachedPage.sessions.length > 0 && mounted) {
        setPastSessions(cachedPage.sessions);
        setHasMoreSessions(cachedPage.hasMore);
        setIsLoadingHistory(false);
      }

      await fetchSessions({
        silent: Boolean(cachedPage && cachedPage.sessions.length > 0),
        includeRecap: !isCompletedLaunch || !cachedSummary,
      });
    }

    initSummary();
    return () => {
      mounted = false;
    };
  }, [authLoading, user, isCompletedLaunch, fetchSessions]);

  const handleConfirmDelete = async () => {
    if (!sessionToDelete) return;
    setIsDeleting(true);
    try {
      await api.deleteSession(sessionToDelete.id);
      const remaining = pastSessions.filter((s) => s.id !== sessionToDelete.id);
      setPastSessions(remaining);
      if (user?.id) {
        setCachedSessions(user.id, { sessions: remaining, hasMore: hasMoreSessions });
        if (remaining[0]) {
          setCachedReadinessFromLatestSession(user.id, remaining[0]);
        } else {
          invalidateCachedReadiness(user.id);
        }
      }
      showToast(`Session "${sessionToDelete.split_name}" and linked sets removed`);
      if (summary?.session_id === sessionToDelete.id) {
        setSummary(null);
        if (user?.id) {
          clearSummaryCache(user.id);
          setCachedSessions(user.id, { sessions: remaining, hasMore: hasMoreSessions });
        }
      }
    } catch (err) {
      console.error('Error deleting session:', err);
      showToast('Error deleting session.');
    } finally {
      setIsDeleting(false);
      setSessionToDelete(null);
    }
  };

  const handleOpenEdit = (session: PastSession) => {
    setEditingSession(session);
    setEditFormData({
      split_name: session.split_name,
      duration_minutes: session.duration_minutes,
      energy_score: session.energy_score || 4,
      exercises: JSON.parse(JSON.stringify(session.exercises)),
      deleted_set_ids: [],
      deleted_exercise_ids: [],
    });

    if (availableExercises.length === 0) {
      api
        .listExercises()
        .then((res) => {
          if (res.exercises?.length) {
            setAvailableExercises(res.exercises);
            setSelectedAddExerciseId(res.exercises[0].id);
          }
        })
        .catch(() => {});
    }
  };

  const handleSetChange = (exIdx: number, setIdx: number, field: 'weight_kg' | 'reps' | 'rpe', value: number) => {
    if (!editFormData) return;
    const nextExercises = [...editFormData.exercises];
    nextExercises[exIdx].sets[setIdx] = {
      ...nextExercises[exIdx].sets[setIdx],
      [field]: value,
    };
    setEditFormData({ ...editFormData, exercises: nextExercises });
  };

  const handleRemoveSet = (exIdx: number, setIdx: number) => {
    if (!editFormData) return;
    const targetSet = editFormData.exercises[exIdx].sets[setIdx];
    const nextDeletedSetIds = [...(editFormData.deleted_set_ids || [])];
    if (targetSet.id && !targetSet.is_new && !nextDeletedSetIds.includes(targetSet.id)) {
      nextDeletedSetIds.push(targetSet.id);
    }
    const nextExercises = [...editFormData.exercises];
    nextExercises[exIdx] = {
      ...nextExercises[exIdx],
      sets: nextExercises[exIdx].sets
        .filter((_, idx) => idx !== setIdx)
        .map((s, i) => ({ ...s, set_number: i + 1 })),
    };
    setEditFormData({
      ...editFormData,
      exercises: nextExercises,
      deleted_set_ids: nextDeletedSetIds,
    });
  };

  const handleAddSetToExercise = (exIdx: number) => {
    if (!editFormData) return;
    const nextExercises = [...editFormData.exercises];
    const prevSets = nextExercises[exIdx].sets;
    const lastWeight = prevSets.length > 0 ? prevSets[prevSets.length - 1].weight_kg : 20;
    nextExercises[exIdx].sets.push({
      set_number: prevSets.length + 1,
      weight_kg: lastWeight,
      reps: 10,
      rpe: 8.0,
      is_new: true,
    });
    setEditFormData({ ...editFormData, exercises: nextExercises });
  };

  const handleRemoveExercise = (exIdx: number) => {
    if (!editFormData) return;
    const targetExercise = editFormData.exercises[exIdx];
    const nextDeletedExIds = [...(editFormData.deleted_exercise_ids || [])];
    if (
      targetExercise.exercise_id &&
      !nextDeletedExIds.includes(targetExercise.exercise_id)
    ) {
      nextDeletedExIds.push(targetExercise.exercise_id);
    }
    const nextExercises = editFormData.exercises.filter((_, idx) => idx !== exIdx);
    setEditFormData({
      ...editFormData,
      exercises: nextExercises,
      deleted_exercise_ids: nextDeletedExIds,
    });
  };

  const handleAddMissedExercise = () => {
    if (!editFormData || !selectedAddExerciseId) return;
    const exMeta = availableExercises.find((e) => e.id === selectedAddExerciseId);
    if (!exMeta) return;
    if (editFormData.exercises.some((e) => e.exercise_id === exMeta.id)) {
      showToast(`${exMeta.canonical_name} already in this session`);
      return;
    }
    const newExercise: SessionExercise = {
      exercise_id: exMeta.id,
      canonical_name: exMeta.canonical_name,
      primary_muscle: exMeta.primary_muscle,
      sets: [{ set_number: 1, weight_kg: 20, reps: 10, rpe: 8.0, is_new: true }],
    };
    setEditFormData({ ...editFormData, exercises: [...editFormData.exercises, newExercise] });
    showToast(`Added ${exMeta.canonical_name}`);
  };

  const handleSaveEditChanges = async () => {
    if (!editingSession || !editFormData) return;
    setIsSavingEdit(true);
    try {
      const sessionId = editingSession.id;
      const flatSets = editFormData.exercises.flatMap((ex) =>
        ex.sets.map((st) => ({
          id: st.is_new ? undefined : st.id,
          exercise_id: ex.exercise_id,
          set_number: st.set_number,
          weight_kg: st.weight_kg,
          reps: st.reps,
          rpe: st.rpe,
        }))
      );

      const recalcData = await api.updateSessionFull(sessionId, {
        split_name: editFormData.split_name,
        duration_minutes: editFormData.duration_minutes,
        energy_score: editFormData.energy_score,
        sets: flatSets,
        deleted_set_ids: editFormData.deleted_set_ids || [],
        deleted_exercise_ids: editFormData.deleted_exercise_ids || [],
      });

      if (summary?.session_id === sessionId || pastSessions[0]?.id === sessionId) {
        setSummary(recalcData);
        if (user?.id) {
          setCachedSummary(user.id, recalcData);
        }
      }
      if (user?.id && pastSessions[0]?.id === sessionId) {
        setCachedReadinessFromLatestSession(user.id, {
          id: sessionId,
          split_type: recalcData.split_type || pastSessions[0].split_type,
          split_name: recalcData.split_name || editFormData.split_name,
        });
      }

      showToast('Workout changes saved and progression recalculated!');
      setEditingSession(null);
      setEditFormData(null);
      void fetchSessions({ silent: true, includeRecap: false });
    } catch (err) {
      console.error('Failed to save workout updates:', err);
      showToast('Error saving changes. Please retry.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const formatDate = (isoString: string) => {
    try {
      return new Date(isoString).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <>
      <HUDHeader title="Logbook" />

      <main className="flex-1 w-full max-w-md mx-auto pt-hud pb-hud-sticky px-page-margin flex flex-col gap-gutter-lg">
        {authLoading ? (
          <div className="py-20 flex flex-col items-center gap-gutter-sm">
            <span className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="flex flex-col w-full gap-gutter-lg">
            {/* Sub-navigation Tabs */}
            <div
              className="relative grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded-md bg-surface-container-low border border-outline-variant"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'recap'}
                onClick={() => setActiveTab('recap')}
                className={`relative z-10 min-h-[40px] rounded-sm font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs transition-colors duration-state-change ${
                  activeTab === 'recap'
                    ? 'text-on-secondary-container'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {activeTab === 'recap' && (
                  <motion.span
                    layoutId="summary-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 -z-10 rounded-sm bg-secondary-container"
                  />
                )}
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  trending_up
                </span>
                <span>Today&apos;s recap</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'history'}
                onClick={() => setActiveTab('history')}
                className={`relative z-10 min-h-[40px] rounded-sm font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs transition-colors duration-state-change ${
                  activeTab === 'history'
                    ? 'text-on-secondary-container'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {activeTab === 'history' && (
                  <motion.span
                    layoutId="summary-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 -z-10 rounded-sm bg-secondary-container"
                  />
                )}
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  history
                </span>
                <span className="tabular-nums">History ({pastSessions.length})</span>
              </button>
            </div>

            <div key={activeTab} className="anim-fade-in flex flex-col gap-gutter-lg">
            {activeTab === 'recap' ? (
              summary ? (
                <>
                  <RecapView
                    summary={summary}
                    onEditCurrent={() => {
                      const match = pastSessions.find((s) => s.id === summary.session_id);
                      if (match) handleOpenEdit(match);
                      else setActiveTab('history');
                    }}
                  />

                  <button
                    type="button"
                    onClick={() => router.push('/readiness')}
                    className="w-full min-h-[48px] px-gutter-xl rounded-md bg-primary-container hover:opacity-90 text-on-primary-container font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm active:scale-[0.98] transition-all"
                  >
                    <span>Back to Train</span>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      home
                    </span>
                  </button>
                </>
              ) : (
                <div className="p-gutter-xl text-center bg-surface-container border border-outline-variant rounded-lg flex flex-col items-center gap-gutter-md">
                  <span className="material-symbols-outlined text-on-surface-variant text-[36px]">
                    insights
                  </span>
                  <h2 className="font-title text-title-md text-on-surface">
                    No workout recap yet
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant max-w-xs">
                    Finish a workout to see your next-session weight targets and recovery estimates.
                  </p>
                  <button
                    type="button"
                    onClick={() => router.push('/readiness')}
                    className="min-h-[44px] px-gutter-xl rounded-md bg-primary-container text-on-primary-container font-label text-label-lg inline-flex items-center gap-gutter-xs"
                  >
                    <span>Go to Train</span>
                    <span className="material-symbols-outlined text-title-md">arrow_forward</span>
                  </button>
                </div>
              )
            ) : (
              <HistoryTimeline
                sessions={pastSessions}
                isLoading={isLoadingHistory}
                hasMore={hasMoreSessions}
                isLoadingMore={isLoadingMore}
                onLoadMore={handleLoadMoreSessions}
                onRefresh={() => void fetchSessions({ includeRecap: true })}
                onEdit={handleOpenEdit}
                onDelete={setSessionToDelete}
                formatDate={formatDate}
              />
            )}
            </div>
          </div>
        )}
      </main>

      <DeleteSessionDialog
        session={sessionToDelete}
        isDeleting={isDeleting}
        formatDate={formatDate}
        onConfirm={handleConfirmDelete}
        onCancel={() => setSessionToDelete(null)}
      />

      <WorkoutEditorModal
        session={editingSession}
        formData={editFormData}
        availableExercises={availableExercises}
        selectedAddExerciseId={selectedAddExerciseId}
        isSaving={isSavingEdit}
        formatDate={formatDate}
        onChangeMeta={(updates) => editFormData && setEditFormData({ ...editFormData, ...updates })}
        onSetChange={handleSetChange}
        onRemoveSet={handleRemoveSet}
        onAddSet={handleAddSetToExercise}
        onRemoveExercise={handleRemoveExercise}
        onSelectAddExercise={setSelectedAddExerciseId}
        onAddMissedExercise={handleAddMissedExercise}
        onSave={handleSaveEditChanges}
        onClose={() => {
          setEditingSession(null);
          setEditFormData(null);
        }}
      />
    </>
  );
}

export default function SummaryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface flex items-center justify-center text-on-surface">
          <div className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <SummaryContent />
    </Suspense>
  );
}
