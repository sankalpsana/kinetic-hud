'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { AdminQueuedExercise, PromptPreviewResponse } from '@/types/workout';

interface PromptInspectorTabProps {
  exercise: AdminQueuedExercise;
  editedCue: string;
  reviewerNotes: string;
  isRegenerating: boolean;
  isAnyBusy: boolean;
  onReviewerNotesChange: (val: string) => void;
  onRegenerate: () => void;
  onCopy: (text: string, label: string) => void;
}

export default function PromptInspectorTab({
  exercise,
  editedCue,
  reviewerNotes,
  isRegenerating,
  isAnyBusy,
  onReviewerNotesChange,
  onRegenerate,
  onCopy,
}: PromptInspectorTabProps) {
  const [cameraOverride, setCameraOverride] = useState<'auto' | 'front' | 'rear'>('auto');
  const [preview, setPreview] = useState<PromptPreviewResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getPromptPreview(exercise.id, {
          reviewer_notes: reviewerNotes,
          biomechanical_cue: editedCue,
          camera_override: cameraOverride,
        });
        if (active) setPreview(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load prompt preview.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [exercise.id, editedCue, reviewerNotes, cameraOverride]);

  const isRear = preview?.camera_angle?.toUpperCase().includes('REAR');

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-body-sm">
          <span className="text-[12px] text-on-surface-variant">Camera angle:</span>
          {(['auto', 'front', 'rear'] as const).map((mode) => {
            const active = cameraOverride === mode;
            const label =
              mode === 'auto'
                ? `Auto${preview ? ` (${isRear ? 'Rear 3/4' : 'Front 3/4'})` : ''}`
                : mode === 'front'
                ? 'Front 3/4'
                : 'Rear 3/4';
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setCameraOverride(mode)}
                className={`min-h-[30px] px-2.5 rounded-md font-label text-[11px] border transition-colors ${
                  active
                    ? 'bg-secondary-container text-on-secondary-container border-primary'
                    : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={!preview}
          onClick={() => {
            if (!preview) return;
            onCopy(
              `=== FRAME 1 (START) ===\n${preview.frame_1_prompt}\n\n=== FRAME 2 (PEAK) ===\n${preview.frame_2_prompt}`,
              'Both Frame 1 & Frame 2 prompts'
            );
          }}
          className="min-h-[32px] px-3 rounded-lg bg-surface-container-high border border-outline-variant hover:border-primary text-primary font-label text-[11px] inline-flex items-center gap-1.5 disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            content_copy
          </span>
          <span>Copy Both Prompts</span>
        </button>
      </div>

      <div className="flex flex-col gap-1">
        <label className="font-label text-[11px] text-on-surface-variant">
          Extra Reviewer Guidance (updates both prompts live &amp; sent to Gemini)
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={reviewerNotes}
            onChange={(e) => onReviewerNotesChange(e.target.value)}
            placeholder="e.g., Put ankle roller behind ankles, keep back neutral..."
            className="flex-1 min-h-[38px] px-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
          />
          <button
            type="button"
            disabled={isAnyBusy}
            onClick={onRegenerate}
            className="min-h-[38px] px-4 rounded-lg bg-secondary-container hover:opacity-90 border border-primary/50 text-primary font-label text-label-sm whitespace-nowrap inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              auto_awesome
            </span>
            <span>{isRegenerating ? 'Generating...' : 'Regen with Gemini'}</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-3 rounded-lg bg-error-container/30 border border-error/40 text-body-sm text-error">
          {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-on-surface">
                Frame 1 Prompt — START
              </span>
              <button
                type="button"
                disabled={!preview}
                onClick={() => preview && onCopy(preview.frame_1_prompt, 'Frame 1 (START) prompt')}
                className="min-h-[26px] px-2.5 rounded-md border border-outline-variant hover:border-primary text-[11px] font-label text-on-surface-variant hover:text-primary disabled:opacity-40"
              >
                Copy
              </button>
            </div>
            <pre className="font-mono text-[11.5px] leading-relaxed text-on-surface-variant whitespace-pre-wrap break-words">
              {loading && !preview ? 'Loading exact prompt...' : preview?.frame_1_prompt || ''}
            </pre>
          </div>

          <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-on-surface">
                Frame 2 Prompt — PEAK (edit of Frame 1)
              </span>
              <button
                type="button"
                disabled={!preview}
                onClick={() => preview && onCopy(preview.frame_2_prompt, 'Frame 2 (PEAK) prompt')}
                className="min-h-[26px] px-2.5 rounded-md border border-outline-variant hover:border-primary text-[11px] font-label text-on-surface-variant hover:text-primary disabled:opacity-40"
              >
                Copy
              </button>
            </div>
            <pre className="font-mono text-[11.5px] leading-relaxed text-on-surface-variant whitespace-pre-wrap break-words">
              {loading && !preview ? 'Loading exact prompt...' : preview?.frame_2_prompt || ''}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
