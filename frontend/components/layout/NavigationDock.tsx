'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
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

  if (pathname === '/login' || pathname === '/onboarding' || pathname.startsWith('/admin')) {
    return null;
  }

  // Hide dock during Stage 2 (active set execution) on /workout so athlete cannot tap away mid-set
  if (pathname === '/workout' && activeWorkout?.stage === 'active') {
    return null;
  }

  const navItems = [
    { label: 'Train', path: '/readiness', icon: 'favorite' },
    { label: 'Logbook', path: '/summary', icon: 'bar_chart' },
    { label: 'Gear', path: '/equipment', icon: 'tune' },
  ];

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-50 pb-safe bg-surface-container-lowest/95 backdrop-blur-xl border-t border-outline-variant"
    >
      <div className="grid grid-cols-3 gap-gutter-sm max-w-md mx-auto px-page-margin py-gutter-sm">
        {navItems.map((item) => {
          const isActive =
            pathname === item.path || (item.path === '/readiness' && pathname === '/');
          return (
            <Link
              key={item.path}
              href={item.path}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-md transition-colors duration-state-change ${
                isActive
                  ? 'text-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="nav-dock-indicator"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute -top-2 w-8 h-1 rounded-full bg-primary-container"
                />
              )}
              <motion.span
                key={isActive ? `${item.path}-active` : item.path}
                initial={isActive ? { scale: 0.85 } : false}
                animate={{ scale: 1 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="material-symbols-outlined text-title-md"
                style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                aria-hidden="true"
              >
                {item.icon}
              </motion.span>
              <span className="font-label text-label-sm">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
