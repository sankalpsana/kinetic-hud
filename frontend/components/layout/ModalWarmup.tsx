'use client';

import { useEffect } from 'react';
import { api } from '@/lib/api';

const WARMUP_KEY = 'kinetic_hud_modal_warmed';

export default function ModalWarmup() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(WARMUP_KEY) === '1') return;
      sessionStorage.setItem(WARMUP_KEY, '1');
    } catch {
      // Proceed with single ping if sessionStorage unavailable
    }
    // Non-blocking warmup ping to wake Modal container early
    void api.health();
  }, []);

  return null;
}
