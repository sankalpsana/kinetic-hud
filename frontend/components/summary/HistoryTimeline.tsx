'use client';

import { useState } from 'react';
import { CollapsePanel } from '@/components/layout/MotionPrimitives';
import type { PastSession } from '@/types/workout';

interface HistoryTimelineProps {
  sessions: PastSession[];
  isLoading: boolean;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  onRefresh: () => void;
  onEdit: (session: PastSession) => void;
  onDelete: (session: PastSession) => void;
  formatDate: (isoString: string) => string;
}

export default function HistoryTimeline({
  sessions,
  isLoading,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  onRefresh,
  onEdit,
  onDelete,
  formatDate,
}: HistoryTimelineProps) {
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});

  const toggleNote = (id: string) => {
    setExpandedNotes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex items-center justify-between gap-gutter-sm">
        <div className="flex flex-col">
          <h1 className="font-headline text-headline-md text-on-surface">Past Workouts</h1>
          <span className="font-body text-body-sm text-on-surface-variant">
            Tap any session to view coach notes or edit sets
          </span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Refresh workout history"
          className="w-9 h-9 rounded-md bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-primary inline-flex items-center justify-center shrink-0"
        >
          <span className="material-symbols-outlined text-title-md">refresh</span>
        </button>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-gutter-lg" aria-label="Loading workout history">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex flex-col gap-2">
                <div className="h-3 w-24 rounded anim-shimmer" />
                <div className="h-6 w-44 rounded anim-shimmer" />
              </div>
              <div className="grid grid-cols-3 gap-gutter-sm">
                <div className="h-12 rounded-md anim-shimmer" />
                <div className="h-12 rounded-md anim-shimmer" />
                <div className="h-12 rounded-md anim-shimmer" />
              </div>
              <div className="flex flex-col gap-2">
                <div className="h-4 w-full rounded anim-shimmer" />
                <div className="h-4 w-3/4 rounded anim-shimmer" />
              </div>
            </div>
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div className="p-gutter-xl text-center bg-surface-container border border-outline-variant rounded-lg flex flex-col items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-on-surface-variant text-[36px]">
            fitness_center
          </span>
          <h3 className="font-title text-title-md text-on-surface">No logged workouts yet</h3>
          <p className="font-body text-body-sm text-on-surface-variant max-w-xs">
            Finish your first workout to track weights, sets, and progress over time.
          </p>
        </div>
      ) : (
        sessions.map((session) => {
          const isNoteOpen = Boolean(expandedNotes[session.id]);
          return (
            <article
              key={session.id}
              className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
            >
              <header className="flex items-start justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs min-w-0">
                  <span className="font-label text-label-sm text-primary tabular-nums">
                    {formatDate(session.created_at)}
                  </span>
                  <h2 className="font-headline text-headline-md text-on-surface break-words">
                    {session.split_name}
                  </h2>
                </div>

                <div className="flex items-center gap-gutter-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => onEdit(session)}
                    aria-label={`Edit ${session.split_name}`}
                    className="w-9 h-9 rounded-md bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-primary inline-flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      edit
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(session)}
                    aria-label={`Delete ${session.split_name}`}
                    className="w-9 h-9 rounded-md bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-error inline-flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      delete_outline
                    </span>
                  </button>
                </div>
              </header>

              {/* 3-Stat Strip */}
              <div className="grid grid-cols-3 gap-gutter-sm rounded-md bg-surface-container-low border border-outline-variant p-gutter-sm text-center">
                <div className="flex flex-col">
                  <span className="font-label text-label-sm text-on-surface-variant">Duration</span>
                  <span className="font-mono text-mono-md tabular-nums text-on-surface">
                    {session.duration_minutes}m
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label text-label-sm text-on-surface-variant">Volume</span>
                  <span className="font-mono text-mono-md tabular-nums text-primary">
                    {Math.round(session.total_volume_kg)} kg
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label text-label-sm text-on-surface-variant">Sets</span>
                  <span className="font-mono text-mono-md tabular-nums text-on-surface">
                    {session.total_sets}
                  </span>
                </div>
              </div>

              {/* Exercise Rows */}
              <div className="flex flex-col gap-gutter-xs">
                {session.exercises.map((ex) => {
                  const topWeight =
                    ex.sets.length > 0
                      ? Math.max(...ex.sets.map((s) => Number(s.weight_kg) || 0))
                      : 0;
                  return (
                    <div
                      key={ex.exercise_id}
                      className="flex items-center justify-between gap-gutter-sm py-gutter-xs"
                    >
                      <span className="font-body text-body-sm text-on-surface break-words min-w-0">
                        {ex.canonical_name}
                      </span>
                      <span className="font-mono text-label-sm tabular-nums text-on-surface-variant shrink-0">
                        {ex.sets.length} {ex.sets.length === 1 ? 'set' : 'sets'}
                        {topWeight > 0 ? ` • ${topWeight} kg` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Expandable Coach Summary */}
              {session.coach_rationale && (
                <div className="pt-gutter-xs border-t border-outline-variant">
                  <button
                    type="button"
                    onClick={() => toggleNote(session.id)}
                    aria-expanded={isNoteOpen}
                    className="w-full flex items-center justify-between text-left"
                  >
                    <span className="font-label text-label-sm text-primary">Coach summary</span>
                    <span className="material-symbols-outlined text-body-md text-on-surface-variant">
                      {isNoteOpen ? 'expand_less' : 'expand_more'}
                    </span>
                  </button>
                  <CollapsePanel isOpen={isNoteOpen}>
                    <p className="mt-gutter-xs font-body text-body-sm text-on-surface-variant leading-relaxed">
                      {session.coach_rationale}
                    </p>
                  </CollapsePanel>
                </div>
              )}
            </article>
          );
        })
      )}

      {!isLoading && hasMore && onLoadMore && (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={isLoadingMore}
          className="w-full min-h-[44px] px-gutter-lg rounded-md bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-on-surface font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs disabled:opacity-50"
        >
          {isLoadingMore ? (
            <>
              <span className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span>Loading older workouts...</span>
            </>
          ) : (
            <>
              <span className="material-symbols-outlined text-title-md">expand_more</span>
              <span>Load older workouts</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
