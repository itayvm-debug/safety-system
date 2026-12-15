/**
 * QA round 2026-12-15: the privacy policy said "two essential cookies" while the app sets five.
 * Every cookie the app sets must be listed (name, purpose, lifetime) — no consent banner is needed
 * only because all of them are essential, which the page must show truthfully.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SESSION_COOKIE_NAME, ROLE_COOKIE_NAME } from '@/lib/auth/session';
import { CONSENT_COOKIE_NAME } from '@/lib/auth/consent';
import { ACTIVE_COMPANY_COOKIE_NAME } from '@/lib/auth/active-company';
import { MFA_PENDING_COOKIE_NAME } from '@/lib/auth/mfa-policy';

const privacy = readFileSync(join(__dirname, '..', '..', '..', 'app', 'privacy', 'page.tsx'), 'utf8');

describe('privacy policy — cookies', () => {
  it.each([SESSION_COOKIE_NAME, ROLE_COOKIE_NAME, CONSENT_COOKIE_NAME, ACTIVE_COMPANY_COOKIE_NAME, MFA_PENDING_COOKIE_NAME])(
    'lists %s', (name) => { expect(privacy).toContain(`>${name}</td>`); });
  it('no longer claims a fixed small number, and mentions the offline copy on the device', () => {
    expect(privacy).not.toContain('בשתי עוגיות');
    expect(privacy).toContain('אחסון מקומי');
  });
});
