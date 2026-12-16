'use client';

import { useRouter } from 'next/navigation';
import HUDHeader from '@/components/layout/HUDHeader';
import BodyCompCheckInSection from '@/components/profile/BodyCompCheckInSection';
import { api } from '@/lib/api';
import { useSupabaseAuth } from '@/lib/auth';
import type { BodyCompDraft, BodyScan, UserProfile } from '@/types/workout';

export default function LogCheckInPage() {
  const router = useRouter();
  const { authLoading } = useSupabaseAuth(true);

  const handleScanLogged = async (
    _scan: BodyScan,
    updatedProfile: UserProfile | null,
    draftHints?: BodyCompDraft
  ) => {
    if (updatedProfile && draftHints) {
      const staticPatch: Partial<UserProfile> = {};
      if (!updatedProfile.height_cm && draftHints.height_cm) {
        staticPatch.height_cm = draftHints.height_cm;
      }
      if (!updatedProfile.age && draftHints.age) {
        staticPatch.age = draftHints.age;
      }
      if (!updatedProfile.sex && draftHints.sex) {
        staticPatch.sex = draftHints.sex;
      }
      if (Object.keys(staticPatch).length > 0) {
        try {
          await api.updateProfile(staticPatch);
        } catch {
          // Non-critical
        }
      }
    }
    router.push('/profile');
  };

  return (
    <>
      <HUDHeader title="Log Check-In" backHref="/profile" />

      <main className="flex-1 w-full max-w-md mx-auto pt-hud pb-hud-sticky px-page-margin flex flex-col gap-gutter-lg">
        {authLoading ? (
          <div className="py-20 flex flex-col items-center gap-gutter-sm">
            <span className="w-8 h-8 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <BodyCompCheckInSection standalone onScanLogged={handleScanLogged} />
        )}
      </main>
    </>
  );
}
