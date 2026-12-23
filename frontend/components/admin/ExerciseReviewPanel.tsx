'use client';

import { useState } from 'react';
import type { AdminQueuedExercise, CandidateGifOption } from '@/types/workout';
import PromptInspectorTab from './PromptInspectorTab';
import TwoFrameUploadTab from './TwoFrameUploadTab';
import {
  EQUIPMENT_OPTIONS,
  MUSCLE_OPTIONS,
  RESISTANCE_PROFILES,
  STABILITY_TIERS,
  formatEquipmentLabel,
  getPlainStatusLabel,
} from './constants';

export interface ExerciseMetadataDraft {
  canonical_name: string;
  primary_muscle: string;
  equipment_tag: string;
  biomechanical_cue: string;
  tempo_recommendation: string;
  target_muscle_svg_tag: string;
  resistance_profile: string;
  stability_tier: string;
}

interface PendingFrameState {
  f1?: File;
  f2?: File;
  f1Url?: string;
  f2Url?: string;
}

interface ExerciseReviewPanelProps {
  exercise: AdminQueuedExercise;
  activeTab: 'prompts' | 'upload' | 'pick';
  selectedGif: string;
  draft: ExerciseMetadataDraft;
  reviewerNotes: string;
  frames: PendingFrameState;
  catalogQuery: string;
  catalogResults: CandidateGifOption[];
  lastUploadMeta?: { top_bg_mse?: number | null; gif_size_kb?: number | null; isDraft?: boolean };
  busyAction: string | null;
  isQueuedGen: boolean;
  onBackMobile: () => void;
  onTabChange: (tab: 'prompts' | 'upload' | 'pick') => void;
  onSelectGif: (url: string) => void;
  onDraftChange: (patch: Partial<ExerciseMetadataDraft>) => void;
  onReviewerNotesChange: (notes: string) => void;
  onSetFrame: (slot: 'f1' | 'f2', file: File) => void;
  onClearFrame: (slot: 'f1' | 'f2') => void;
  onStitchAndUpload: () => void;
  onUploadSingleGif: (file: File) => void;
  onRegenerate: () => void;
  onCatalogQueryChange: (q: string) => void;
  onCatalogSearch: () => void;
  onDismissFlags: () => void;
  onDeleteAlias: (aliasId: string) => void;
  onApprove: () => void;
  onOpenMergeDelete: () => void;
  onCopy: (text: string, label: string) => void;
}

export default function ExerciseReviewPanel({
  exercise,
  activeTab,
  selectedGif,
  draft,
  reviewerNotes,
  frames,
  catalogQuery,
  catalogResults,
  lastUploadMeta,
  busyAction,
  isQueuedGen,
  onBackMobile,
  onTabChange,
  onSelectGif,
  onDraftChange,
  onReviewerNotesChange,
  onSetFrame,
  onClearFrame,
  onStitchAndUpload,
  onUploadSingleGif,
  onRegenerate,
  onCatalogQueryChange,
  onCatalogSearch,
  onDismissFlags,
  onDeleteAlias,
  onApprove,
  onOpenMergeDelete,
  onCopy,
}: ExerciseReviewPanelProps) {
  const [previewMode, setPreviewMode] = useState<'raw' | 'card'>('raw');
  const [showDetails, setShowDetails] = useState<boolean>(false);
  const [showCustomUrl, setShowCustomUrl] = useState<boolean>(false);

  const activeGif = selectedGif || exercise.gif_url;
  const flagCount = exercise.flag_count || 0;
  const statusLabel = getPlainStatusLabel(exercise.verification_status, flagCount);
  const isFlagged = statusLabel === 'Flagged';
  const isVerified = statusLabel === 'Verified';
  const isAnyBusy = Boolean(busyAction);

  const visualSourceLabel = lastUploadMeta?.isDraft
    ? 'Draft Preview — Ready to Approve'
    : exercise.visual_source === 'custom_3d'
    ? 'Custom 3D GIF'
    : exercise.visual_source === 'external'
    ? 'External Catalog GIF'
    : 'No GIF Yet';

  const candidates = [...(exercise.candidate_gifs || []), ...catalogResults];
  const seenUrls = new Set<string>();
  const uniqueCandidates = candidates.filter((c) => {
    if (!c.gif_url || seenUrls.has(c.gif_url)) return false;
    seenUrls.add(c.gif_url);
    return true;
  });

  const hasPreservedPoster = Boolean(
    exercise.poster_image_url && exercise.poster_image_url.includes('poster.jpg')
  );

  return (
    <section className="lg:col-span-8 xl:col-span-9 bg-surface-container border border-outline-variant rounded-xl p-4 sm:p-5 flex flex-col gap-4 min-w-0">
      {/* Mobile back button */}
      <button
        type="button"
        onClick={onBackMobile}
        className="lg:hidden self-start inline-flex items-center gap-1 font-label text-label-sm text-primary"
      >
        <span className="material-symbols-outlined text-[16px]">arrow_back</span>
        <span>Back to Queue</span>
      </button>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-outline-variant">
        <div className="flex flex-col gap-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`px-2 py-0.5 rounded-full font-label text-[11px] font-semibold ${
                isFlagged
                  ? 'bg-error-container/40 text-error'
                  : isVerified
                  ? 'bg-secondary-container text-primary'
                  : 'bg-tertiary-container/25 text-tertiary'
              }`}
            >
              {statusLabel}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full font-label text-[11px] border ${
                lastUploadMeta?.isDraft
                  ? 'bg-tertiary-container/20 border-tertiary/40 text-tertiary'
                  : exercise.visual_source === 'custom_3d'
                  ? 'bg-secondary-container border-primary/40 text-primary'
                  : 'bg-surface-container-low border-outline-variant text-on-surface-variant'
              }`}
            >
              {visualSourceLabel}
            </span>
            {exercise.primary_split && (
              <span className="px-2 py-0.5 rounded-full font-mono text-[10px] bg-surface-container-low border border-outline-variant text-on-surface-variant">
                {exercise.primary_split}
                {exercise.split_rotation ? ` ${exercise.split_rotation}` : ''}
              </span>
            )}
          </div>
          <h2 className="font-headline text-headline-md sm:text-xl text-on-surface leading-tight break-words">
            {exercise.canonical_name}
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            {exercise.primary_muscle} • {exercise.movement_pattern} •{' '}
            {formatEquipmentLabel(exercise.equipment_tag)}
            {exercise.created_by_ai ? ' • AI-created' : ''}
          </p>
        </div>

        <div className="text-right font-mono text-[11px] text-on-surface-variant shrink-0">
          <div>
            <strong className="text-on-surface tabular-nums">{exercise.log_count ?? 0}</strong>{' '}
            logged sets
          </div>
          <div>
            {exercise.user_count ?? 0} athlete{(exercise.user_count ?? 0) === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Athlete Flag Reports Banner */}
      {flagCount > 0 && (
        <div className="rounded-xl p-3.5 bg-error-container/20 border border-error/40 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-label-sm text-error">
              {flagCount} Athlete Flag Report{flagCount === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              disabled={isAnyBusy}
              onClick={onDismissFlags}
              className="min-h-[30px] px-2.5 rounded-lg bg-surface-container border border-outline-variant hover:border-primary text-[11px] font-label text-on-surface disabled:opacity-50"
            >
              {busyAction === 'dismiss_flags' ? 'Clearing...' : 'Dismiss Flags'}
            </button>
          </div>
          <ul className="flex flex-col gap-1 text-[12px] text-on-surface">
            {(exercise.flag_reports || []).map((rep, idx) => (
              <li key={`${rep.user_id}-${idx}`} className="flex items-start gap-1.5">
                <span className="text-error">•</span>
                <span className="break-words">{rep.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Background Generation Indicator */}
      {isQueuedGen && (
        <div className="rounded-xl p-3 bg-secondary-container/40 border border-primary/40 text-[12px] text-on-surface flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-primary animate-pulse shrink-0" />
          <span>
            <strong>Background generation queued</strong> — Gemini is creating Start + Peak frames.
            You can also copy the prompts or upload manually anytime.
          </span>
        </div>
      )}

      {/* Side-by-Side Preview + Review Checklist */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[11px] text-on-surface-variant uppercase">
              Animation Preview
            </span>
            <div className="flex gap-1">
              {(['raw', 'card'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPreviewMode(m)}
                  className={`px-2 py-0.5 rounded text-[11px] font-label border ${
                    previewMode === m
                      ? 'bg-secondary-container text-primary border-primary'
                      : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                  }`}
                >
                  {m === 'raw' ? 'Raw GIF' : 'Athlete Card View'}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full aspect-video rounded-xl bg-surface-container-lowest border border-outline-variant overflow-hidden flex items-center justify-center">
            {activeGif ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeGif}
                  alt={exercise.canonical_name}
                  className="w-full h-full object-contain"
                />
                {previewMode === 'card' && (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-4 pt-8 pb-3">
                    <p className="font-body text-[12px] text-white/95 line-clamp-2 leading-snug">
                      {draft.biomechanical_cue || 'No form cue set yet.'}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="p-4 text-center flex flex-col items-center gap-1">
                <span className="material-symbols-outlined text-[32px] text-on-surface-variant/60">
                  image_not_supported
                </span>
                <span className="font-title text-title-sm text-on-surface-variant">
                  No GIF selected yet
                </span>
                <span className="font-body text-[12px] text-on-surface-variant/80">
                  Copy prompts in Tab 1, generate Start + Peak images, and upload them in Tab 2.
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="xl:col-span-5 rounded-xl bg-surface-container-low border border-outline-variant p-3.5 flex flex-col gap-2 text-[12px]">
          <span className="font-label text-label-sm text-on-surface">Review Checklist</span>
          <div className="flex items-center justify-between gap-2">
            <span className="text-on-surface-variant">Target muscle</span>
            <span className="font-medium text-on-surface">{draft.primary_muscle}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-on-surface-variant">Output spec</span>
            <span className="font-mono text-on-surface">960×540 GIF</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-on-surface-variant">Poster JPG</span>
            <span className="font-mono text-primary">
              {hasPreservedPoster ? 'Preserved' : 'Auto on upload'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-on-surface-variant">Aliases mapped</span>
            <span className="font-mono text-on-surface">{exercise.aliases?.length || 0}</span>
          </div>
          {lastUploadMeta?.top_bg_mse !== undefined && lastUploadMeta?.top_bg_mse !== null && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
              <span className="text-on-surface-variant">Border MSE</span>
              <span
                className={`font-mono font-bold ${
                  lastUploadMeta.top_bg_mse < 5 ? 'text-primary' : 'text-tertiary'
                }`}
              >
                {lastUploadMeta.top_bg_mse}
              </span>
            </div>
          )}
          {lastUploadMeta?.gif_size_kb !== undefined && lastUploadMeta?.gif_size_kb !== null && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-on-surface-variant">GIF size</span>
              <span className="font-mono text-on-surface">{lastUploadMeta.gif_size_kb} KB</span>
            </div>
          )}
        </div>
      </div>

      {/* Draft-ready callout */}
      {lastUploadMeta?.isDraft && (
        <div className="rounded-xl p-3 bg-tertiary-container/20 border border-tertiary/40 text-[12px] text-on-surface flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Draft uploaded — inspect before approving.</strong> Check the loop &amp; Card View above,
            then click <strong>Approve &amp; Verify</strong>.
          </span>
        </div>
      )}

      {/* Segmented Workflow Tabs */}
      <div className="flex gap-1.5 border-b border-outline-variant pb-2 overflow-x-auto">
        {[
          { key: 'prompts', label: '1. Generation Prompts' },
          { key: 'upload', label: '2. Upload 2 Frames → GIF' },
          { key: 'pick', label: '3. Pick Demo / Catalog' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => onTabChange(t.key as 'prompts' | 'upload' | 'pick')}
            className={`min-h-[36px] px-3.5 rounded-lg font-label text-label-sm whitespace-nowrap transition-colors ${
              activeTab === t.key
                ? 'bg-primary-container text-on-primary-container'
                : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface border border-outline-variant'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Active Tab Content */}
      {activeTab === 'prompts' && (
        <PromptInspectorTab
          exercise={exercise}
          editedCue={draft.biomechanical_cue}
          reviewerNotes={reviewerNotes}
          isRegenerating={busyAction === 'regen'}
          isAnyBusy={isAnyBusy}
          onReviewerNotesChange={onReviewerNotesChange}
          onRegenerate={onRegenerate}
          onCopy={onCopy}
        />
      )}

      {activeTab === 'upload' && (
        <TwoFrameUploadTab
          exercise={exercise}
          frames={frames}
          isUploadingPair={busyAction === 'upload_pair'}
          isUploadingGif={busyAction === 'upload_gif'}
          isAnyBusy={isAnyBusy}
          onSetFrame={onSetFrame}
          onClearFrame={onClearFrame}
          onStitchAndUpload={onStitchAndUpload}
          onUploadSingleGif={onUploadSingleGif}
        />
      )}

      {activeTab === 'pick' && (
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={catalogQuery}
              onChange={(e) => onCatalogQueryChange(e.target.value)}
              placeholder="Search ExerciseDB catalog..."
              className="flex-1 min-h-[38px] px-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={onCatalogSearch}
              className="min-h-[38px] px-4 rounded-lg bg-surface-container-high border border-outline-variant hover:border-primary text-primary font-label text-label-sm"
            >
              Search
            </button>
          </div>

          {uniqueCandidates.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {uniqueCandidates.slice(0, 12).map((cand) => {
                const isSelected = activeGif === cand.gif_url;
                return (
                  <button
                    key={cand.gif_url}
                    type="button"
                    onClick={() => onSelectGif(cand.gif_url)}
                    className={`p-2 rounded-xl border text-left transition-colors flex flex-col gap-1.5 ${
                      isSelected
                        ? 'bg-secondary-container/50 border-primary'
                        : 'bg-surface-container-low border-outline-variant hover:border-primary/50'
                    }`}
                  >
                    <div className="w-full h-24 rounded-lg bg-surface-container-lowest overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cand.gif_url}
                        alt={cand.name}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <span className="font-body text-[12px] text-on-surface line-clamp-1">
                      {cand.name}
                    </span>
                    {cand.vision_score !== undefined && (
                      <span className="font-mono text-[10px] text-primary">
                        Match {Math.round(cand.vision_score * 100)}%
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-5 rounded-xl bg-surface-container-low border border-outline-variant text-center text-body-sm text-on-surface-variant">
              No candidate demos found yet. Search above, or use Tab 1 &amp; Tab 2 to create a custom 3D GIF.
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={() => setShowCustomUrl((v) => !v)}
              className="font-label text-[11px] text-primary hover:underline"
            >
              {showCustomUrl ? 'Hide custom URL input' : 'Use custom HTTPS GIF URL instead'}
            </button>
            {showCustomUrl && (
              <input
                type="text"
                value={activeGif}
                onChange={(e) => onSelectGif(e.target.value)}
                placeholder="https://..."
                className="mt-2 w-full min-h-[38px] px-3 rounded-lg bg-surface-container-low border border-outline-variant font-mono text-[12px] text-on-surface focus:outline-none focus:border-primary"
              />
            )}
          </div>
        </div>
      )}

      {/* Collapsible Full Metadata & Aliases Editor */}
      <div className="rounded-xl bg-surface-container-low border border-outline-variant overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-surface-container-high/50 transition-colors"
        >
          <span className="font-label text-label-sm text-on-surface">
            Edit Exercise Details &amp; Aliases ({exercise.aliases?.length || 0})
          </span>
          <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
            {showDetails ? 'expand_less' : 'expand_more'}
          </span>
        </button>

        {showDetails && (
          <div className="p-3.5 pt-2 border-t border-outline-variant flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
                <label className="font-label text-[11px] text-on-surface-variant">Display Name</label>
                <input
                  type="text"
                  value={draft.canonical_name}
                  onChange={(e) => onDraftChange({ canonical_name: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-[11px] text-on-surface-variant">Primary Muscle</label>
                <select
                  value={draft.primary_muscle}
                  onChange={(e) => onDraftChange({ primary_muscle: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                >
                  {!MUSCLE_OPTIONS.includes(draft.primary_muscle as (typeof MUSCLE_OPTIONS)[number]) && (
                    <option value={draft.primary_muscle}>{draft.primary_muscle}</option>
                  )}
                  {MUSCLE_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-[11px] text-on-surface-variant">Equipment</label>
                <select
                  value={draft.equipment_tag}
                  onChange={(e) => onDraftChange({ equipment_tag: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                >
                  {!EQUIPMENT_OPTIONS.some((o) => o.value === draft.equipment_tag) && (
                    <option value={draft.equipment_tag}>{formatEquipmentLabel(draft.equipment_tag)}</option>
                  )}
                  {EQUIPMENT_OPTIONS.map((eq) => (
                    <option key={eq.value} value={eq.value}>
                      {eq.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-[11px] text-on-surface-variant">Resistance Profile</label>
                <select
                  value={draft.resistance_profile}
                  onChange={(e) => onDraftChange({ resistance_profile: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                >
                  {RESISTANCE_PROFILES.map((rp) => (
                    <option key={rp} value={rp}>
                      {rp}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-[11px] text-on-surface-variant">Stability Tier</label>
                <select
                  value={draft.stability_tier}
                  onChange={(e) => onDraftChange({ stability_tier: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                >
                  {STABILITY_TIERS.map((st) => (
                    <option key={st} value={st}>
                      Tier {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-[11px] text-on-surface-variant">Tempo</label>
                <input
                  type="text"
                  value={draft.tempo_recommendation}
                  onChange={(e) => onDraftChange({ tempo_recommendation: e.target.value })}
                  placeholder="3s eccentric, 1s stretch hold"
                  className="min-h-[36px] px-2.5 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                />
              </div>
            </div>

            {/* Aliases */}
            <div className="flex flex-col gap-1.5 pt-2 border-t border-outline-variant/60">
              <span className="font-label text-[11px] text-on-surface-variant">
                Mapped Aliases (auto-resolve to this exercise)
              </span>
              {(exercise.aliases || []).length === 0 ? (
                <span className="font-body text-[12px] text-on-surface-variant/80">
                  No aliases mapped yet.
                </span>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {(exercise.aliases || []).map((al) => (
                    <span
                      key={al.id}
                      className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-surface-container border border-outline-variant text-[11px] font-mono text-on-surface"
                    >
                      <span>{al.alias_name}</span>
                      <button
                        type="button"
                        disabled={isAnyBusy}
                        onClick={() => onDeleteAlias(al.id)}
                        className="w-4 h-4 rounded-full flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-error-container/30"
                        aria-label={`Remove alias ${al.alias_name}`}
                      >
                        <span className="material-symbols-outlined text-[13px]">close</span>
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Form Cue + Decision Footer */}
      <div className="pt-3 border-t border-outline-variant flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label className="font-label text-[11px] text-on-surface-variant">
            Form Cue (shown under the animation in Workout Cockpit)
          </label>
          <textarea
            rows={2}
            value={draft.biomechanical_cue}
            onChange={(e) => onDraftChange({ biomechanical_cue: e.target.value })}
            className="w-full p-2.5 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface resize-none focus:outline-none focus:border-primary"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            disabled={isAnyBusy}
            onClick={onOpenMergeDelete}
            className="min-h-[42px] px-4 rounded-xl bg-surface-container-low border border-error/40 hover:bg-error-container/25 text-error font-label text-label-sm disabled:opacity-40"
          >
            Merge / Delete…
          </button>

          <div className="flex items-center gap-2 text-[11px] text-on-surface-variant">
            <span className="hidden xl:inline font-mono">
              Shortcuts: J/K move • 1/2/3 tabs • A approve
            </span>
            <button
              type="button"
              disabled={isAnyBusy || !activeGif}
              onClick={onApprove}
              className="min-h-[42px] px-5 rounded-xl bg-primary-container hover:opacity-90 text-on-primary-container font-label text-label-lg inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[20px]">verified</span>
              <span>{busyAction === 'approve' ? 'Verifying...' : 'Approve & Verify'}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
