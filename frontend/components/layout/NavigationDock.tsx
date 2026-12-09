'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  getActiveWorkout,
  subscribeActiveWorkout,
  type ActiveWorkoutState,
} from '@/lib/activeWorkout';

export default function NavigationDock() {
  const pathname = usePathname();
  const [userId, setUserId] = useState<string | null>(null);
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutState | null>(null);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      const uid = session?.user?.id ?? null;
      setUserId(uid);
      setActiveWorkout(getActiveWorkout(uid));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      const uid = nextSession?.user?.id ?? null;
      setUserId(uid);
      setActiveWorkout(getActiveWorkout(uid));
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    const sync = () => setActiveWorkout(getActiveWorkout(userId));
    const raf = requestAnimationFrame(sync);
    const unsub = subscribeActiveWorkout(sync);
    return () => {
      cancelAnimationFrame(raf);
      unsub();
    };
  }, [userId, pathname]);

  if (pathname === '/login') {
    return null;
  }

  // Hide dock during Stage 2 (active set execution) on /workout so athlete cannot tap away mid-set
  if (pathname === '/workout' && activeWorkout?.stage === 'active') {
    return null;
  }

  const navItems = [
    { label: 'Train', path: '/readiness', icon: 'ecg_heart' },
    { label: 'Logbook', path: '/summary', icon: 'analytics' },
    { label: 'Gear', path: '/equipment', icon: 'tune' },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 pb-safe bg-[#0f131c]/92 backdrop-blur-xl border-t border-[#1F2937] shadow-[0_-2px_16px_rgba(0,0,0,0.6)]">
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto px-2">
        {navItems.map((item) => {
          const isActive =
            pathname === item.path || (item.path === '/readiness' && pathname === '/');
          return (
            <Link
              key={item.path}
              href={item.path}
              className={`flex flex-col items-center justify-center min-w-[76px] min-h-[48px] px-3 py-1 transition-all rounded-lg ${
                isActive
                  ? 'text-[#4edea3] font-semibold scale-105'
                  : 'text-[#86948a] hover:text-[#dfe2ef]'
              }`}
            >
              <span
                className="material-symbols-outlined text-[22px] transition-transform"
                style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                {item.icon}
              </span>
              <span className="font-metric text-[10px] tracking-widest uppercase mt-0.5">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
