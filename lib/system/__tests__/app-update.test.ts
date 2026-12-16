/**
 * Owner report 2026-12-16: the document-viewer fix was live (the shared link was signed by the new
 * server — 5-minute token) but the installed app on the iPhone still ran the old code, which opened
 * the link in a new tab. The app now compares its build with the deployed one and moves to it.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isNewerBuild } from '@/lib/system/app-update';

const ROOT = join(__dirname, '..', '..', '..');

describe('isNewerBuild', () => {
  it('differs → newer', () => expect(isNewerBuild('abc', 'def')).toBe(true));
  it('same build → no update', () => expect(isNewerBuild('abc', 'abc')).toBe(false));
  it('unknown on either side (local build, old server, bad answer) → no update', () => {
    expect(isNewerBuild('', 'def')).toBe(false);
    expect(isNewerBuild('abc', '')).toBe(false);
    expect(isNewerBuild('abc', undefined)).toBe(false);
    expect(isNewerBuild('abc', 42)).toBe(false);
  });
});

describe('wiring', () => {
  it('the bundle knows its commit and /api/health reports the deployed one, uncached', () => {
    expect(readFileSync(join(ROOT, 'next.config.ts'), 'utf8')).toContain('NEXT_PUBLIC_APP_BUILD: process.env.VERCEL_GIT_COMMIT_SHA');
    const health = readFileSync(join(ROOT, 'app', 'api', 'health', 'route.ts'), 'utf8');
    expect(health).toContain('build: process.env.VERCEL_GIT_COMMIT_SHA');
    expect(health).toContain("export const dynamic = 'force-dynamic'");
    expect(readFileSync(join(ROOT, 'middleware.ts'), 'utf8')).toContain("'/api/health'");
  });

  it('mounted once in the root layout; reloads on screen change, never by itself mid-screen', () => {
    expect(readFileSync(join(ROOT, 'app', 'layout.tsx'), 'utf8')).toContain('<AppUpdateWatcher />');
    const src = readFileSync(join(ROOT, 'components', 'pwa', 'AppUpdateWatcher.tsx'), 'utf8');
    expect(src).toContain("fetch('/api/health', { cache: 'no-store' })");
    expect(src).toMatch(/pending && pathname !== firstPath\.current\) window\.location\.reload\(\)/);
    expect(src).toContain('עדכן עכשיו');
  });
});
