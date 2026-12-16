'use client';

import { useState } from 'react';
import AnatomicalSilhouette from './AnatomicalSilhouette';
import type { VerificationStatus } from '@/types/workout';

interface ExerciseMediaVisualProps {
  name: string;
  primaryMuscle?: string;
  targetMuscleSvgTag?: string;
  videoUrl?: string;
  gifUrl?: string;
  posterUrl?: string;
  biomechanicalCue?: string;
  verificationStatus?: VerificationStatus;
  showCueOverlay?: boolean;
  onExpand?: () => void;
  className?: string;
}

export default function ExerciseMediaVisual({
  name,
  primaryMuscle,
  targetMuscleSvgTag,
  videoUrl,
  gifUrl,
  posterUrl,
  biomechanicalCue,
  showCueOverlay = true,
  onExpand,
  className = '',
}: ExerciseMediaVisualProps) {
  const [loadedSrcs, setLoadedSrcs] = useState<Record<string, boolean>>({});
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});

  const hasVideo = Boolean(videoUrl && videoUrl.endsWith('.mp4') && !failedSrcs[videoUrl]);
  const primaryGif = gifUrl && !failedSrcs[gifUrl] ? gifUrl : '';
  const fallbackPoster = posterUrl && !failedSrcs[posterUrl] ? posterUrl : '';
  const activeImgSrc = primaryGif || fallbackPoster;
  const activeMediaKey = hasVideo ? (videoUrl as string) : activeImgSrc;
  const isLoaded = Boolean(activeMediaKey && loadedSrcs[activeMediaKey]);
  const showSilhouetteFallback = !hasVideo && !activeImgSrc;

  return (
    <div
      onClick={onExpand}
      className={`relative w-full h-44 rounded-md overflow-hidden bg-surface-container-lowest border border-outline-variant cursor-pointer group select-none ${className}`}
    >
      {!showSilhouetteFallback && !isLoaded && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-surface-container-low animate-pulse">
          <span className="material-symbols-outlined text-[28px] text-primary/40">
            fitness_center
          </span>
          <span className="font-label text-label-sm text-on-surface-variant mt-1.5">
            Loading movement preview...
          </span>
        </div>
      )}

      {showSilhouetteFallback ? (
        <div className="w-full h-full flex items-center justify-center bg-surface-container-lowest p-2">
          <AnatomicalSilhouette
            targetMuscle={targetMuscleSvgTag || primaryMuscle || name}
            className="w-full h-full border-0 bg-transparent p-0 scale-90"
          />
        </div>
      ) : hasVideo ? (
        <video
          src={videoUrl}
          poster={posterUrl || gifUrl}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          onLoadedData={() =>
            setLoadedSrcs((prev) => ({ ...prev, [videoUrl as string]: true }))
          }
          onError={() =>
            setFailedSrcs((prev) => ({ ...prev, [videoUrl as string]: true }))
          }
          className={`w-full h-full object-contain bg-surface-container-lowest transition-opacity duration-surface-enter ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={activeImgSrc}
          alt={`${name} movement demonstration`}
          loading="lazy"
          onLoad={() =>
            setLoadedSrcs((prev) => ({ ...prev, [activeImgSrc]: true }))
          }
          onError={() =>
            setFailedSrcs((prev) => ({ ...prev, [activeImgSrc]: true }))
          }
          className={`w-full h-full object-contain bg-surface-container-lowest transition-opacity duration-surface-enter ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-surface-container via-surface-container/60 to-transparent pointer-events-none z-10" />

      <div className="absolute top-gutter-sm right-gutter-sm z-20 inline-flex items-center gap-gutter-xs min-h-[32px] px-gutter-md py-gutter-xs rounded-full bg-surface-container/90 text-on-surface border border-outline-variant font-label text-label-sm group-hover:bg-surface-container-high transition-colors duration-state-change">
        <span className="material-symbols-outlined text-body-md text-primary" aria-hidden="true">
          lightbulb
        </span>
        <span>Form &amp; cues</span>
      </div>

      {showCueOverlay && biomechanicalCue && (
        <p className="absolute bottom-gutter-sm left-gutter-md right-gutter-md z-20 font-body text-body-sm text-on-surface line-clamp-2 leading-snug">
          {biomechanicalCue}
        </p>
      )}
    </div>
  );
}
