'use client';

import { useEffect, useState } from 'react';
import type { AdminQueuedExercise } from '@/types/workout';

interface PendingFrameState {
  f1?: File;
  f2?: File;
  f1Url?: string;
  f2Url?: string;
}

interface TwoFrameUploadTabProps {
  exercise: AdminQueuedExercise;
  frames: PendingFrameState;
  isUploadingPair: boolean;
  isUploadingGif: boolean;
  isAnyBusy: boolean;
  onSetFrame: (slot: 'f1' | 'f2', file: File) => void;
  onClearFrame: (slot: 'f1' | 'f2') => void;
  onStitchAndUpload: () => void;
  onUploadSingleGif: (file: File) => void;
}

export default function TwoFrameUploadTab({
  exercise,
  frames,
  isUploadingPair,
  isUploadingGif,
  isAnyBusy,
  onSetFrame,
  onClearFrame,
  onStitchAndUpload,
  onUploadSingleGif,
}: TwoFrameUploadTabProps) {
  const [pasteTarget, setPasteTarget] = useState<'f1' | 'f2'>('f1');
  const [dragOverSlot, setDragOverSlot] = useState<'f1' | 'f2' | null>(null);
  const [compareMode, setCompareMode] = useState<'loop' | 'side' | 'f1' | 'f2'>('loop');
  const [loopIdx, setLoopIdx] = useState<number>(0);

  const hasPair = Boolean(frames.f1 && frames.f2 && frames.f1Url && frames.f2Url);

  // Support Ctrl+V image pasting directly from Google AI Studio / clipboard
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            const ext = blob.type.split('/')[1] || 'png';
            const file = new File([blob], `${exercise.id}-${pasteTarget}.${ext}`, {
              type: blob.type,
            });
            onSetFrame(pasteTarget, file);
            setPasteTarget((prev) => (prev === 'f1' ? 'f2' : 'f1'));
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [exercise.id, pasteTarget, onSetFrame]);

  // Local 900ms/1000ms loop preview before uploading
  useEffect(() => {
    if (!hasPair || compareMode !== 'loop') return;
    const delay = loopIdx % 2 === 1 ? 1000 : 900;
    const timer = setTimeout(() => setLoopIdx((i) => i + 1), delay);
    return () => clearTimeout(timer);
  }, [hasPair, compareMode, loopIdx]);

  const handleDrop = (slot: 'f1' | 'f2', e: React.DragEvent) => {
    e.preventDefault();
    setDragOverSlot(null);
    const f = e.dataTransfer.files?.[0];
    if (f && f.type.startsWith('image/')) {
      onSetFrame(slot, f);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-title text-title-sm text-on-surface">
              Upload Start + Peak Frames → Generate 960×540 GIF
            </h3>
            <p className="font-body text-[12px] text-on-surface-variant mt-0.5">
              Click, drag-and-drop, or press <strong>Ctrl+V</strong> to paste from clipboard (next paste goes to{' '}
              <strong className="text-primary">{pasteTarget === 'f1' ? 'Frame 1 (Start)' : 'Frame 2 (Peak)'}</strong>).
              Saves as a <strong>draft preview first</strong> so you can inspect alignment before approving.
            </p>
          </div>
          <div className="flex items-center gap-1 text-[11px]">
            <span className="text-on-surface-variant">Paste slot:</span>
            {(['f1', 'f2'] as const).map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => setPasteTarget(slot)}
                className={`px-2 py-0.5 rounded border font-label ${
                  pasteTarget === slot
                    ? 'bg-secondary-container text-primary border-primary'
                    : 'bg-surface-container text-on-surface-variant border-outline-variant'
                }`}
              >
                {slot === 'f1' ? 'Frame 1' : 'Frame 2'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(['f1', 'f2'] as const).map((slot) => {
            const file = frames[slot];
            const url = slot === 'f1' ? frames.f1Url : frames.f2Url;
            const title = slot === 'f1' ? '1. Start Frame (START)' : '2. Peak Frame (PEAK)';
            const isOver = dragOverSlot === slot;
            return (
              <div
                key={slot}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverSlot(slot);
                }}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleDrop(slot, e)}
                className={`relative rounded-xl border-2 border-dashed p-3 flex flex-col items-center justify-center gap-2 min-h-[164px] transition-colors ${
                  isOver
                    ? 'border-primary bg-secondary-container/40'
                    : file
                    ? 'border-primary/60 bg-surface-container'
                    : 'border-outline-variant bg-surface-container hover:border-primary/50'
                }`}
              >
                {file && url ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={title}
                      className="w-full h-28 object-contain rounded-lg bg-surface-container-lowest"
                    />
                    <div className="w-full flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-primary font-medium truncate">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => onClearFrame(slot)}
                        className="text-error hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  </>
                ) : (
                  <label className="w-full h-full flex flex-col items-center justify-center gap-1.5 cursor-pointer text-center py-4">
                    <span className="material-symbols-outlined text-[28px] text-on-surface-variant" aria-hidden="true">
                      add_photo_alternate
                    </span>
                    <span className="font-label text-label-sm text-on-surface">{title}</span>
                    <span className="font-body text-[11px] text-on-surface-variant">
                      Drop, click, or Ctrl+V (PNG / JPG / WebP)
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) onSetFrame(slot, f);
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            );
          })}
        </div>

        {/* Local Pre-Upload Alignment Preview */}
        {hasPair && (
          <div className="rounded-xl bg-surface-container border border-outline-variant p-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-[11px] text-on-surface">
                Local Pre-Upload Check (900ms / 1000ms cadence)
              </span>
              <div className="flex items-center gap-1">
                {[
                  { key: 'loop', label: 'Loop' },
                  { key: 'f1', label: 'Frame 1' },
                  { key: 'f2', label: 'Frame 2' },
                  { key: 'side', label: 'Side-by-Side' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setCompareMode(m.key as 'loop' | 'side' | 'f1' | 'f2')}
                    className={`px-2 py-0.5 rounded text-[11px] font-label border ${
                      compareMode === m.key
                        ? 'bg-secondary-container text-primary border-primary'
                        : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {compareMode === 'side' ? (
              <div className="grid grid-cols-2 gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={frames.f1Url}
                  alt="Frame 1"
                  className="w-full aspect-video object-contain rounded-lg bg-surface-container-lowest border border-outline-variant"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={frames.f2Url}
                  alt="Frame 2"
                  className="w-full aspect-video object-contain rounded-lg bg-surface-container-lowest border border-outline-variant"
                />
              </div>
            ) : (
              <div className="relative w-full aspect-video max-h-56 rounded-lg bg-surface-container-lowest border border-outline-variant overflow-hidden flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    compareMode === 'f1'
                      ? frames.f1Url
                      : compareMode === 'f2'
                      ? frames.f2Url
                      : loopIdx % 2 === 1
                      ? frames.f2Url
                      : frames.f1Url
                  }
                  alt="Frame preview"
                  className="w-full h-full object-contain"
                />
                <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/75 text-white font-mono text-[10px]">
                  {compareMode === 'f1'
                    ? 'Frame 1 (Start)'
                    : compareMode === 'f2'
                    ? 'Frame 2 (Peak)'
                    : loopIdx % 2 === 1
                    ? 'Frame 2 • Peak (1000ms)'
                    : 'Frame 1 • Start (900ms)'}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="font-body text-[11px] text-on-surface-variant">
            Uploads full-quality PNGs directly to Modal; backend stitches 960×540 GIF, creates <code>poster.jpg</code>, and checks border alignment.
          </span>
          <button
            type="button"
            disabled={!hasPair || isAnyBusy}
            onClick={onStitchAndUpload}
            className="min-h-[40px] px-4 rounded-lg bg-primary-container hover:opacity-90 text-on-primary-container font-label text-label-sm disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              movie_edit
            </span>
            <span>{isUploadingPair ? 'Generating GIF...' : 'Generate GIF & Store Draft'}</span>
          </button>
        </div>
      </div>

      {/* Single finished GIF option */}
      <div className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-title text-title-sm text-on-surface">
            Already have a finished .gif?
          </h3>
          <p className="font-body text-[12px] text-on-surface-variant">
            Uploads directly as a draft preview and extracts a lightweight JPEG poster automatically.
          </p>
        </div>
        <label className="min-h-[38px] px-4 rounded-lg bg-surface-container-high border border-outline-variant hover:border-primary text-primary font-label text-label-sm inline-flex items-center gap-1.5 cursor-pointer">
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            upload_file
          </span>
          <span>{isUploadingGif ? 'Uploading...' : 'Choose .gif File'}</span>
          <input
            type="file"
            accept="image/gif"
            disabled={isAnyBusy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onUploadSingleGif(f);
            }}
            className="hidden"
          />
        </label>
      </div>
    </div>
  );
}
