/**
 * Newer deployment detection (owner report 2026-12-16): a fix was live, but the installed app on
 * the owner's iPhone kept running the code it had loaded before — the phone keeps the app in memory,
 * and the existing reload only happens when public/sw.js changes, which ordinary deploys do not do.
 */

/** The commit this bundle was built from ('' outside Vercel builds). */
export const APP_BUILD: string = process.env.NEXT_PUBLIC_APP_BUILD ?? '';

/** True only when both builds are known and differ (never on local / unknown builds). */
export function isNewerBuild(current: string, deployed: unknown): boolean {
  return typeof deployed === 'string' && deployed.length > 0 && current.length > 0 && deployed !== current;
}

/** Checks no more often than this (focus, coming back to the app, and on a timer). */
export const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;
