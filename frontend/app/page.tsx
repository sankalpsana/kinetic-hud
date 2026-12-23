'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    let active = true;

    async function routeByRole() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!active) return;

        if (!session) {
          router.replace('/login');
          return;
        }

        const prof = await api.getProfile();
        if (!active) return;

        if (prof.role === 'reviewer') {
          router.replace('/admin/verify');
        } else if (prof.onboarding_completed === false) {
          router.replace('/onboarding');
        } else {
          router.replace('/readiness');
        }
      } catch {
        if (active) {
          router.replace('/readiness');
        }
      }
    }

    void routeByRole();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="min-h-screen w-full flex flex-col items-center justify-center gap-3 bg-surface">
      <span className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
      <span className="font-label text-label-sm text-on-surface-variant">
        Opening your workspace...
      </span>
    </main>
  );
}
