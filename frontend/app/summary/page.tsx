'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import HUDHeader from '@/components/layout/HUDHeader';
import RecapView from '@/components/summary/RecapView';
import HistoryTimeline from '@/components/summary/HistoryTimeline';
import WorkoutEditorModal, { type EditFormState } from '@/components/summary/WorkoutEditorModal';
import DeleteSessionDialog from '@/components/summary/DeleteSessionDialog';
import confetti from 'canvas-confetti';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import type {
  CanonicalExerciseOption,
  PastSession,
  SessionExercise,
  SummaryData,
} from '@/types/workout';

function SummaryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading } = useSupabaseAuth(true);

  const isCompletedLaunch = searchParams.get('completed') === '1';

  const [activeTab, setActiveTab] = useState<'recap' | 'history'>(
    isCompletedLaunch ? 'recap' : 'history'
  );
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [pastSessions, setPastSessions] = useState<PastSession[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(true);
  const [csvStatus, setCsvStatus] = useState<string>('idle');
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const [availableExercises, setAvailableExercises] = useState<CanonicalExerciseOption[]>([]);
  const [selectedAddExerciseId, setSelectedAddExerciseId] = useState<string>('');

  const [sessionToDelete, setSessionToDelete] = useState<PastSession | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const [editingSession, setEditingSession] = useState<PastSession | null>(null);
  const [editFormData, setEditFormData] = useState<EditFormState | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(null), 3500);
  };

  // Sync tab when URL query changes between /summary?completed=1 and /summary
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setActiveTab(isCompletedLaunch ? 'recap' : 'history');
    });
    return () => cancelAnimationFrame(raf);
  }, [isCompletedLaunch]);

  const fetchSessions = useCallback(async () => {
    setIsLoadingHistory(true);
    try {
      const data = await api.getSessions(30, 0);
      const sessions = data.sessions || [];
      setPastSessions(sessions);

      if (sessions.length > 0 && !sessionStorage.getItem('last_workout_summary')) {
        try {
          const recalc = await api.recalculateSession(sessions[0].id);
          setSummary(recalc);
        } catch {
          // Ignore recalc error
        }
      }
    } catch (err) {
      console.warn('Failed to load sessions:', err);
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    let mounted = true;

    async function initSummary() {
      if (isCompletedLaunch) {
        try {
          confetti({
            particleCount: 40,
            spread: 55,
            origin: { y: 0.6 },
            colors: ['#4edea3', '#10b981', '#93c5fd'],
          });
        } catch {
          // Ignore
        }
      }

      const stored = sessionStorage.getItem('last_workout_summary');
      if (stored && mounted) {
        try {
          const parsed = JSON.parse(stored) as SummaryData;
          setSummary(parsed);
        } catch {
          // Ignore parse error
        }
      }

      api
        .listExercises()
        .then((res) => {
          if (mounted && res.exercises?.length) {
            setAvailableExercises(res.exercises);
            setSelectedAddExerciseId(res.exercises[0].id);
          }
        })
        .catch(() => {});

      await fetchSessions();
    }

    initSummary();
    return () => {
      mounted = false;
    };
  }, [authLoading, user, isCompletedLaunch, fetchSessions]);

  const handleExportCSV = () => {
    if (!summary) return;
    try {
      const headers = ['Exercise Name', 'Status', 'Next Cycle Verdict', 'Biomechanical Recommendation'];
      const rows = summary.progression_verdicts.map((v) => [
        `"${v.exercise_name}"`,
        `"${v.status}"`,
        `"${v.verdict_badge}"`,
        `"${v.recommendation.replace(/"/g, '""')}"`,
      ]);
      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `kinetic_hud_${summary.split_type || 'workout'}_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setCsvStatus('downloaded');
      setTimeout(() => setCsvStatus('idle'), 3000);
      showToast('CSV Exported Successfully');
    } catch (err) {
      console.error('CSV export failed:', err);
    }
  };

  const handleConfirmDelete = async () => {
    if (!sessionToDelete) return;
    setIsDeleting(true);
    try {
      await api.deleteSession(sessionToDelete.id);
      setPastSessions((prev) => prev.filter((s) => s.id !== sessionToDelete.id));
      showToast(`Session "${sessionToDelete.split_name}" and linked sets removed`);
      if (summary?.session_id === sessionToDelete.id) {
        setSummary(null);
        sessionStorage.removeItem('last_workout_summary');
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
    });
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

  const handleRemoveSet = async (exIdx: number, setIdx: number) => {
    if (!editFormData || !editingSession) return;
    const targetSet = editFormData.exercises[exIdx].sets[setIdx];
    if (targetSet.id && !targetSet.is_new) {
      try {
        await api.deleteSet(targetSet.id);
      } catch (err) {
        console.warn('Set deletion error:', err);
      }
    }
    const nextExercises = [...editFormData.exercises];
    nextExercises[exIdx].sets.splice(setIdx, 1);
    nextExercises[exIdx].sets = nextExercises[exIdx].sets.map((s, i) => ({ ...s, set_number: i + 1 }));
    setEditFormData({ ...editFormData, exercises: nextExercises });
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

  const handleRemoveExercise = async (exIdx: number) => {
    if (!editFormData || !editingSession) return;
    const targetExercise = editFormData.exercises[exIdx];
    if (targetExercise.exercise_id) {
      try {
        await api.deleteSessionExercise(editingSession.id, targetExercise.exercise_id);
      } catch (err) {
        console.warn('Exercise deletion error:', err);
      }
    }
    const nextExercises = [...editFormData.exercises];
    nextExercises.splice(exIdx, 1);
    setEditFormData({ ...editFormData, exercises: nextExercises });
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
      await api.updateSession(sessionId, {
        split_name: editFormData.split_name,
        duration_minutes: editFormData.duration_minutes,
        energy_score: editFormData.energy_score,
      });

      for (const ex of editFormData.exercises) {
        for (const st of ex.sets) {
          if (st.is_new) {
            await api.addSetToSession(sessionId, {
              exercise_id: ex.exercise_id,
              set_number: st.set_number,
              weight_kg: st.weight_kg,
              reps: st.reps,
              rpe: st.rpe,
            });
          } else if (st.id) {
            await api.updateSet(st.id, {
              weight_kg: st.weight_kg,
              reps: st.reps,
              rpe: st.rpe,
              set_number: st.set_number,
            });
          }
        }
      }

      const recalcData = await api.recalculateSession(sessionId);
      if (summary?.session_id === sessionId || pastSessions[0]?.id === sessionId) {
        setSummary(recalcData);
      }

      showToast('Workout changes saved and progression recalculated!');
      setEditingSession(null);
      setEditFormData(null);
      fetchSessions();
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

      <main className="flex flex-col relative w-full pt-hud pb-hud-sticky px-4 max-w-lg mx-auto">
        {authLoading ? (
          <div className="py-20 flex flex-col items-center gap-3">
            <span className="animate-spin material-symbols-outlined text-[#4edea3] text-[32px]">
              progress_activity
            </span>
          </div>
        ) : (
          <div className="flex flex-col w-full space-y-4">
            {/* Top-Level Tab Switcher */}
            <div className="flex items-center p-1 bg-[#141824] border border-[#242b3d] rounded-2xl shadow-md">
              <button
                type="button"
                onClick={() => setActiveTab('recap')}
                className={`flex-1 py-2.5 rounded-xl font-headline text-xs font-bold uppercase transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'recap'
                    ? 'bg-[#4edea3] text-[#003824] shadow-md'
                    : 'text-[#86948a] hover:text-[#dfe2ef]'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]">insights</span>
                <span>Today&apos;s Recap</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('history');
                  fetchSessions();
                }}
                className={`flex-1 py-2.5 rounded-xl font-headline text-xs font-bold uppercase transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'history'
                    ? 'bg-[#4edea3] text-[#003824] shadow-md'
                    : 'text-[#86948a] hover:text-[#dfe2ef]'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]">history</span>
                <span>History Logbook</span>
                {pastSessions.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[#003824] text-[#4edea3]">
                    {pastSessions.length}
                  </span>
                )}
              </button>
            </div>

            {feedbackToast && (
              <div className="p-3 bg-[#003824] border border-[#4edea3] text-[#4edea3] rounded-xl text-xs font-metric font-semibold flex items-center gap-2 shadow-lg">
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                <span>{feedbackToast}</span>
              </div>
            )}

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

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleExportCSV}
                      className="flex-1 h-12 rounded-xl bg-[#262a34] text-[#dfe2ef] font-headline text-xs font-bold flex items-center justify-center gap-2 border border-[#353943] active:scale-95 transition-all hover:bg-[#31353f]"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {csvStatus === 'downloaded' ? 'check' : 'file_download'}
                      </span>
                      <span>{csvStatus === 'downloaded' ? 'EXPORTED' : 'EXPORT CSV'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => router.push('/readiness')}
                      className="flex-[1.5] h-12 rounded-xl bg-[#4edea3] text-[#003824] font-headline text-sm font-bold flex items-center justify-center gap-2 active:scale-95 transition-all shadow-lg shadow-[#4edea3]/20"
                    >
                      <span>DONE • TRAIN HOME</span>
                      <span className="material-symbols-outlined text-[18px]">home</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="p-8 text-center bg-[#181b25] border border-[#2b3548] rounded-2xl flex flex-col items-center gap-3">
                  <span className="material-symbols-outlined text-[#86948a] text-[40px]">insights</span>
                  <h2 className="font-headline text-base text-[#dfe2ef] font-semibold">
                    No Completed Recap Yet
                  </h2>
                  <p className="font-body text-xs text-[#86948a] max-w-xs">
                    Finish a workout session to view double-progression verdicts and supercompensation timers.
                  </p>
                  <button
                    type="button"
                    onClick={() => router.push('/readiness')}
                    className="mt-1 px-4 py-2.5 rounded-xl bg-[#4edea3] text-[#003824] font-headline text-xs font-bold uppercase"
                  >
                    Go to Train Check-in →
                  </button>
                </div>
              )
            ) : (
              <HistoryTimeline
                sessions={pastSessions}
                isLoading={isLoadingHistory}
                onRefresh={fetchSessions}
                onEdit={handleOpenEdit}
                onDelete={setSessionToDelete}
                formatDate={formatDate}
              />
            )}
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
        <div className="min-h-screen bg-[#0f131c] flex items-center justify-center text-white">
          <div className="w-8 h-8 border-2 border-[#4edea3] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <SummaryContent />
    </Suspense>
  );
}
