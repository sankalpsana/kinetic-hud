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
  verificationStatus,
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
      className={`relative w-full aspect-video rounded-xl overflow-hidden bg-[#0a0e17] border border-[#262a34] cursor-pointer group select-none shadow-md ${className}`}
    >
      {!showSilhouetteFallback && !isLoaded && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-gradient-to-r from-[#181b25] via-[#262a34] to-[#181b25] animate-pulse">
          <span className="material-symbols-outlined text-[32px] text-[#4edea3]/40 animate-bounce">
            fitness_center
          </span>
          <span className="font-metric text-[10px] text-[#86948a] tracking-widest uppercase mt-2">
            Loading Form Guide...
          </span>
        </div>
      )}

      {showSilhouetteFallback ? (
        <div className="w-full h-full flex items-center justify-center bg-[#131722] p-2">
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
          className={`w-full h-full object-contain bg-white transition-all duration-500 group-hover:scale-105 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={activeImgSrc}
          alt={name}
          loading="lazy"
          onLoad={() =>
            setLoadedSrcs((prev) => ({ ...prev, [activeImgSrc]: true }))
          }
          onError={() =>
            setFailedSrcs((prev) => ({ ...prev, [activeImgSrc]: true }))
          }
          className={`w-full h-full object-contain bg-white transition-all duration-500 group-hover:scale-105 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {verificationStatus && verificationStatus !== 'verified' && (
        <div
          className={`absolute top-2.5 left-2.5 z-20 px-2 py-0.5 rounded-full text-[9px] font-metric font-bold uppercase tracking-wider backdrop-blur-md border ${
            verificationStatus === 'flagged'
              ? 'bg-[#ef4444]/85 text-white border-[#ff7a73]'
              : 'bg-[#ffb95f]/90 text-[#472a00] border-[#ee9800]'
          }`}
        >
          {verificationStatus === 'flagged' ? 'GIF Flagged' : 'AI Visual Preview'}
        </div>
      )}

      <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5 bg-[#0f131c]/80 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10 text-white/90 group-hover:border-[#4edea3]/50 transition-all shadow-sm">
        <span className="material-symbols-outlined text-[14px] text-[#4edea3]">zoom_in</span>
        <span className="font-metric text-[10px] uppercase tracking-wider font-semibold">Form &amp; Cue</span>
      </div>

      {showCueOverlay && biomechanicalCue && (
        <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#0a0e17] via-[#0a0e17]/85 to-transparent p-3 pt-6 flex items-start gap-2">
          <span className="material-symbols-outlined text-[#ffb95f] text-[16px] shrink-0 mt-0.5 drop-shadow">
            lightbulb
          </span>
          <p className="font-body text-[12px] text-[#dfe2ef] line-clamp-2 leading-tight drop-shadow-md">
            <strong className="text-[#ffb95f] font-semibold">Coach Cue:</strong> &ldquo;{biomechanicalCue}&rdquo;
          </p>
        </div>
      )}
    </div>
  );
}
