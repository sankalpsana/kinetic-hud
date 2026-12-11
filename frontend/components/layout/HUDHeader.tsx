'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface HUDHeaderProps {
  title: string;
}

export default function HUDHeader({ title }: HUDHeaderProps) {
  const [initials, setInitials] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      const email = session?.user?.email;
      if (email) {
        setInitials(email.slice(0, 2).toUpperCase());
      } else {
        setInitials(null);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 pt-safe bg-[#0f131c]/85 backdrop-blur-xl border-b border-[#1F2937]/60 shadow-[0_1px_12px_rgba(0,0,0,0.5)]">
      <div className="h-14 max-w-lg mx-auto px-4 flex items-center justify-between">
        {/* Left Brand Crest & Telemetry Status */}
        <div className="flex items-center gap-2">
          <Link
            href="/readiness"
            aria-label="Kinetic HUD Home"
            className="w-8 h-8 rounded-lg overflow-hidden border border-[#4edea3]/35 bg-[#080a0f] shadow-[0_0_10px_rgba(78,222,163,0.18)] shrink-0 active:scale-95 transition-transform"
          >
            <Image
              src="/logo.png"
              alt="Kinetic HUD Logo"
              width={32}
              height={32}
              className="w-full h-full object-cover"
              priority
            />
          </Link>
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#262a34] border border-[#3c4a42]/40">
            <span className="w-1.5 h-1.5 rounded-full bg-[#4edea3] animate-pulse"></span>
            <span className="font-metric text-[10px] text-[#4edea3] font-bold tracking-wider">SYNC</span>
            <span className="font-metric text-[10px] text-[#bbcabf] hidden xs:inline">98%</span>
          </div>
          <span className="font-metric text-[11px] text-[#86948a] tracking-wider hidden sm:inline">
            SYS REV 5.0
          </span>
        </div>

        {/* Right Cockpit Title & Clickable Profile Avatar */}
        <div className="flex items-center gap-2.5">
          <span className="font-headline text-[16px] font-bold text-[#dfe2ef] tracking-tight uppercase">
            {title}
          </span>
          <Link
            href={initials ? '/profile' : '/login'}
            aria-label={initials ? 'Open Athlete Profile' : 'Sign In'}
            className="w-8 h-8 rounded-full bg-[#4edea3] hover:bg-[#10b981] text-[#003824] flex items-center justify-center font-metric font-bold text-xs shadow-md active:scale-95 transition-all"
          >
            {initials ? (
              <span>{initials}</span>
            ) : (
              <span className="material-symbols-outlined text-[18px]">person</span>
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}
