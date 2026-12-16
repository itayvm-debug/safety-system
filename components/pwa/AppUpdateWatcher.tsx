'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { APP_BUILD, isNewerBuild, UPDATE_CHECK_INTERVAL_MS } from '@/lib/system/app-update';

/**
 * Notices a newer deployment and moves to it: on the next move between screens the page reloads
 * (nothing half-filled is lost — the user already left that screen), and a bar offers "עדכן עכשיו".
 * Never reloads in the middle of a screen on its own (a briefing being signed must survive a trip
 * to WhatsApp and back).
 */
export default function AppUpdateWatcher() {
  const [pending, setPending] = useState(false);
  const pathname = usePathname();
  const firstPath = useRef(pathname);
  const lastCheck = useRef(0);

  useEffect(() => {
    if (!APP_BUILD) return;
    let stopped = false;
    const check = async (force = false) => {
      // focus + visibilitychange + mount fire together: at most one check per 15s even when forced
      if (stopped || Date.now() - lastCheck.current < (force ? 15_000 : UPDATE_CHECK_INTERVAL_MS)) return;
      lastCheck.current = Date.now();
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        const d = (await res.json().catch(() => ({}))) as { build?: unknown };
        if (!stopped && isNewerBuild(APP_BUILD, d.build)) setPending(true);
      } catch { /* offline — try again later */ }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void check(true); };
    void check(true);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const timer = setInterval(() => void check(), UPDATE_CHECK_INTERVAL_MS);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      clearInterval(timer);
    };
  }, []);

  // Moved to another screen while an update waits → load it fresh, with the new code.
  useEffect(() => {
    if (pending && pathname !== firstPath.current) window.location.reload();
    firstPath.current = pathname;
  }, [pathname, pending]);

  if (!pending) return null;
  return (
    <div dir="rtl" role="status" aria-live="polite"
      className="fixed top-0 inset-x-0 z-[80] flex items-center justify-center gap-3 bg-orange-50 border-b-2 border-orange-300 px-4 py-2 text-sm shadow-md"
      style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
      <span className="text-orange-900">יש גרסה חדשה של האפליקציה.</span>
      <button type="button" onClick={() => window.location.reload()}
        className="rounded-lg bg-orange-500 px-3 py-1.5 font-medium text-white hover:bg-orange-600">
        עדכן עכשיו
      </button>
    </div>
  );
}
