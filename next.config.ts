import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === 'production';

// connect-src: allow Supabase REST + realtime WebSocket + storage
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseWs  = supabaseUrl.replace(/^https/, 'wss').replace(/^http/, 'ws');

const csp = [
  "default-src 'self'",
  // Next.js requires unsafe-inline for its inline scripts; unsafe-eval for webpack runtime
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  `connect-src 'self' ${supabaseUrl} ${supabaseWs} https://*.supabase.co wss://*.supabase.co`,
  "img-src 'self' data: blob: https://*.supabase.co",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  // Allow same-origin static PDFs and Supabase Storage signed URLs in iframes.
  // Without an explicit frame-src the browser falls back to default-src 'self',
  // which blocks cross-origin Supabase Storage URLs used in the signed-PDF viewer.
  "frame-src 'self' blob: https://*.supabase.co",
].join('; ');

// Static PDFs that the app itself shows in an <iframe> (briefing and height-ban templates).
// With the global X-Frame-Options: DENY / frame-ancestors 'none' the browser refused to render
// them even inside SafeDoc, so workers saw an empty box (found in the live QA round, 2026-11-18).
// Same-origin framing only; every other path keeps DENY.
export const SELF_FRAMEABLE_SOURCES = ['/briefing-templates/:path*', '/height-ban-templates/:path*'];
const cspSelfFrame = csp.replace("frame-ancestors 'none'", "frame-ancestors 'self'");

export const PERMISSIONS_POLICY = 'camera=(self), microphone=(), geolocation=()';

const nextConfig: NextConfig = {
  // The commit this bundle was built from. components/pwa/AppUpdateWatcher.tsx compares it with
  // /api/health's `build` to notice a newer deployment (an installed iPhone app keeps old code in
  // memory — owner report 2026-12-16).
  env: { NEXT_PUBLIC_APP_BUILD: process.env.VERCEL_GIT_COMMIT_SHA ?? '' },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy',   value: csp },
          { key: 'X-Frame-Options',            value: 'DENY' },
          { key: 'X-Content-Type-Options',     value: 'nosniff' },
          { key: 'Referrer-Policy',            value: 'strict-origin-when-cross-origin' },
          // camera=(self): the app's own camera screens (worker selfie, vehicle / equipment photo) use
          // getUserMedia. Until 2026-12-15 this was camera=() — the browser refused the camera on every
          // page and those screens always said "לא ניתן לגשת למצלמה". Other origins stay blocked.
          { key: 'Permissions-Policy',         value: PERMISSIONS_POLICY },
          // HSTS only in production (prevents localhost issues during development)
          ...(isProd ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }] : []),
        ],
      },
      // Must come after the global rule: for the same key the last matching rule wins.
      ...SELF_FRAMEABLE_SOURCES.map((source) => ({
        source,
        headers: [
          { key: 'Content-Security-Policy', value: cspSelfFrame },
          { key: 'X-Frame-Options',         value: 'SAMEORIGIN' },
        ],
      })),
      {
        // sw.js must never be HTTP-cached so browsers always fetch the latest version
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Pragma',        value: 'no-cache' },
        ],
      },
    ];
  },
};

export default nextConfig;
