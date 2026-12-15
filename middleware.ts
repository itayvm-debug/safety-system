import { NextRequest, NextResponse } from 'next/server';
import { verifySession, SESSION_COOKIE_NAME, ROLE_COOKIE_NAME } from '@/lib/auth/session';
import { CONSENT_COOKIE_NAME, CURRENT_CONSENT_VERSION } from '@/lib/auth/consent';
import { MFA_SETUP_ALLOWED_PATHS } from '@/lib/auth/mfa-policy';
import { ERROR_MESSAGES } from '@/lib/http/user-messages';

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Origins allowed for cross-site mutations (never allow unknown origins)
function isAllowedOrigin(origin: string | null, host: string | null, appUrl: string): boolean {
  if (!origin) return true; // same-site — no Origin header is normal for same-site requests
  if (appUrl && origin === appUrl) return true;
  // Vercel Preview deployments: VERCEL_URL is the preview hostname (no protocol prefix)
  const vercelUrl = process.env.VERCEL_URL;
  if (vercelUrl && origin === `https://${vercelUrl}`) return true;
  if (host) {
    if (origin === `https://${host}`) return true;
    if (origin === `http://${host}`) return true;
  }
  return false;
}

const PUBLIC = [
  '/login',
  '/api/auth/login',
  '/api/auth/logout',
  // Second sign-in step: no session yet; guarded by the signed safedoc_mfa_pending cookie
  '/api/auth/mfa/verify',
  '/api/reports/weekly-status',
  '/api/health',
  // Cron endpoints — secured by their own CRON_SECRET bearer token (lib/auth/cron.ts)
  '/api/reviews/reminder-cron',
  '/api/reviews/weekly-snapshot-cron',
  '/api/maintenance/daily',
  // דפים ציבוריים
  '/terms',
  '/privacy',
  '/accessibility',
  '/about',
  '/subprocessors',
  '/data-retention',
  '/legal-consent',
];
// PWA shell files — no data; exact paths only. Behind the session they were redirected to /login
// when signed out, so the Service Worker could not update ("script resource is behind a redirect"),
// the login page had no manifest, and the login page could be precached as the offline page.
const PUBLIC_FILES = new Set(['/sw.js', '/manifest.json', '/offline.html']);

const ADMIN_PATHS = ['/admin', '/api/admin'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const reqMethod = request.method;

  // ── CSRF / Origin check for all API mutations ────────────────────
  if (pathname.startsWith('/api/') && MUTATION_METHODS.has(reqMethod)) {
    const authHeader = request.headers.get('authorization') ?? '';
    // Allow Vercel Cron and signed workflows that carry Bearer token
    if (!authHeader.startsWith('Bearer ')) {
      const origin = request.headers.get('origin');
      const host   = request.headers.get('host');
      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? '';
      if (!isAllowedOrigin(origin, host, appUrl)) {
        return NextResponse.json(
          { error: ERROR_MESSAGES.crossSite },
          { status: 403 }
        );
      }
    }
  }

  if (PUBLIC_FILES.has(pathname) || PUBLIC.some(p => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'יש להתחבר כדי לבצע את הפעולה.' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const session = await verifySession(token);

  if (!session) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'פג תוקף ההתחברות — התחבר מחדש.' }, { status: 401 });
    }
    const response = NextResponse.redirect(new URL('/login', request.url));
    response.cookies.set({ name: SESSION_COOKIE_NAME, value: '', maxAge: 0, path: '/', httpOnly: true, sameSite: 'lax' });
    response.cookies.set({ name: ROLE_COOKIE_NAME, value: '', maxAge: 0, path: '/', httpOnly: false, sameSite: 'lax' });
    return response;
  }

  // A platform admin past the MFA deadline without a factor: enrolment page only
  if (session.mfaSetupRequired && !MFA_SETUP_ALLOWED_PATHS.some(p => pathname === p || pathname.startsWith(`${p}/`))) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'נדרש להפעיל אימות דו-שלבי' }, { status: 403 });
    }
    return NextResponse.redirect(new URL('/account/security', request.url));
  }

  // בדיקת הסכמה לתנאים — רק לדפים (לא API) ולא לנתיבי admin שכבר בודקים
  if (!pathname.startsWith('/api/')) {
    const consentVersion = request.cookies.get(CONSENT_COOKIE_NAME)?.value;
    if (consentVersion !== CURRENT_CONSENT_VERSION) {
      return NextResponse.redirect(new URL('/legal-consent', request.url));
    }
  }

  // נתיבי admin — בדיקת role ברמת middleware לפני שמגיעים לקוד
  const isAdminPath = ADMIN_PATHS.some(p => pathname.startsWith(p));
  if (isAdminPath && session.role !== 'admin') {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'אין לך הרשאה לבצע את הפעולה הזו.' }, { status: 403 });
    }
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Static extensions are anchored to the end of the path, so a path that merely
    // contains ".png" or ".pdf" in the middle still goes through the checks.
    '/((?!_next/static|_next/image|favicon\\.ico$|logo\\.png$|.*\\.pdf$|.*\\.png$|.*\\.jpg$|.*\\.jpeg$|.*\\.svg$|.*\\.ico$).*)',
  ],
};
