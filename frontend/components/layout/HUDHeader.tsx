'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface HUDHeaderProps {
  title: string;
  backHref?: string;
  onBack?: () => void;
  maxWidthClass?: string;
}

export default function HUDHeader({
  title,
  backHref,
  onBack,
  maxWidthClass = 'max-w-md',
}: HUDHeaderProps) {
  const [initials, setInitials] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      const metaName = session?.user?.user_metadata?.display_name as string | undefined;
      const email = session?.user?.email;
      const source = (metaName || email || '').trim();
      if (source) {
        const parts = source.split(/\s+/);
        const abbr =
          parts.length >= 2
            ? `${parts[0][0]}${parts[1][0]}`
            : source.slice(0, 2);
        setInitials(abbr.toUpperCase());
      } else {
        setInitials(null);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 pt-safe bg-surface/90 backdrop-blur-xl border-b border-outline-variant/70">
      <div className={`h-14 ${maxWidthClass} mx-auto px-page-margin flex items-center justify-between gap-gutter-md`}>
        <div className="flex items-center gap-gutter-sm min-w-0">
          {backHref ? (
            <Link
              href={backHref}
              aria-label="Go back"
              className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant text-on-surface inline-flex items-center justify-center shrink-0 hover:bg-surface-container-high transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_back
              </span>
            </Link>
          ) : onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant text-on-surface inline-flex items-center justify-center shrink-0 hover:bg-surface-container-high transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_back
              </span>
            </button>
          ) : (
            <Link
              href="/readiness"
              aria-label="LyftAI Home"
              className="w-9 h-9 rounded-md overflow-hidden border border-outline-variant bg-surface-container-lowest shrink-0 active:scale-95 transition-transform duration-state-change"
            >
              <Image
                src="/logo.png"
                alt="LyftAI Logo"
                width={36}
                height={36}
                className="w-full h-full object-cover"
                priority
              />
            </Link>
          )}
          <div className="flex flex-col min-w-0">
            <span className="font-headline text-headline-md text-on-surface truncate leading-tight">
              {title}
            </span>
          </div>
        </div>

        <Link
          href={initials ? '/profile' : '/login'}
          aria-label={initials ? 'Open athlete profile' : 'Sign in'}
          className="w-9 h-9 rounded-full bg-primary-container hover:opacity-90 text-on-primary-container inline-flex items-center justify-center font-label text-label-sm shrink-0 active:scale-95 transition-all duration-state-change"
        >
          {initials ? (
            <span>{initials}</span>
          ) : (
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              person
            </span>
          )}
        </Link>
      </div>
    </header>
  );
}
