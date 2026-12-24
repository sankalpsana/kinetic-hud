'use client';

import { useEffect, useState } from 'react';
import type { SummaryData } from '@/types/workout';

function useCountUp(target: number, durationMs = 420): number {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let rafId = 0;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      rafId = requestAnimationFrame(() => setDisplay(target));
      return () => cancelAnimationFrame(rafId);
    }
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(eased * target));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

interface RecapViewProps {
  summary: SummaryData;
  onEditCurrent?: () => void;
}

export default function RecapView({ summary, onEditCurrent }: RecapViewProps) {
  const [barsReady, setBarsReady] = useState(false);
  const animatedDuration = useCountUp(summary.duration_minutes || 0);
  const animatedSets = useCountUp(summary.completed_sets || 0);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setBarsReady(true));
    return () => cancelAnimationFrame(raf);
  }, [summary.session_id]);

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Workout Saved Summary Card */}
      <article className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-lg">
        <header className="flex items-start gap-gutter-md">
          <span className="w-10 h-10 rounded-full bg-secondary-container text-primary inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              verified
            </span>
          </span>
          <div className="flex flex-col gap-gutter-xs min-w-0">
            <span className="font-label text-label-sm text-primary uppercase">
              Workout saved
            </span>
            <h1 className="font-display text-display-md-mobile text-on-surface break-words">
              {summary.split_name}
            </h1>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-gutter-sm">
          <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">
              Duration
            </span>
            <span className="font-mono text-mono-lg tabular-nums text-on-surface">
              {animatedDuration} min
            </span>
          </div>
          <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">
              Sets logged
            </span>
            <span className="font-mono text-mono-lg tabular-nums text-primary">
              {animatedSets} {summary.completed_sets === 1 ? 'set' : 'sets'}
            </span>
          </div>
        </div>

        {summary.session_id && onEditCurrent && (
          <button
            type="button"
            onClick={onEditCurrent}
            className="w-full min-h-[44px] px-gutter-md rounded-md bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs hover:bg-surface-container-highest transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              edit
            </span>
            <span>Edit logged sets</span>
          </button>
        )}
      </article>

      {/* Goal for Next Session */}
      {summary.progression_verdicts.length > 0 && (
        <section className="flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-title-md text-primary" aria-hidden="true">
              bolt
            </span>
            <h2 className="font-title text-title-md text-on-surface">Goal for next session</h2>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            {summary.progression_verdicts.map((verdict, idx) => {
              const isApproved =
                verdict.status.toLowerCase().includes('approved') ||
                verdict.verdict_badge.includes('+');
              const isPlateau = verdict.status.toLowerCase().includes('plateau');

              return (
                <article
                  key={idx}
                  className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-sm"
                >
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <h3 className="font-headline text-headline-md text-on-surface break-words">
                      {verdict.exercise_name}
                    </h3>
                    <span
                      className={`px-gutter-sm py-0.5 rounded-full bg-surface-container-high font-label text-label-sm tabular-nums shrink-0 ${
                        isPlateau ? 'text-error' : isApproved ? 'text-primary' : 'text-tertiary'
                      }`}
                    >
                      {verdict.verdict_badge}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant text-pretty">
                    {verdict.recommendation}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Recovery Estimate */}
      {summary.recovery_statuses.length > 0 && (
        <section className="flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-title-md text-tertiary" aria-hidden="true">
              hourglass_top
            </span>
            <h2 className="font-title text-title-md text-on-surface">Recovery estimate</h2>
          </div>

          <article className="rounded-lg bg-surface-container border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            {summary.recovery_statuses.map((rec, idx) => (
              <div key={idx} className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-lg text-on-surface">
                    {rec.muscle_group}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    {rec.readiness}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-out ${
                      rec.recovery_percent >= 75
                        ? 'bg-primary-container'
                        : 'bg-tertiary-container'
                    }`}
                    style={{
                      width: barsReady ? `${Math.max(8, rec.recovery_percent)}%` : '0%',
                      transitionDelay: `${Math.min(idx * 55, 330)}ms`,
                    }}
                  />
                </div>
              </div>
            ))}
          </article>
        </section>
      )}
    </div>
  );
}
