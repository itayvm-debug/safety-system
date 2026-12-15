/**
 * QA round 2026-12-15: the camera screens (worker selfie, vehicle / equipment photo) always said
 * "לא ניתן לגשת למצלמה" — the site's own Permissions-Policy was `camera=()`, so the browser refused
 * the camera on every page (verified live: document.featurePolicy.allowsFeature('camera') === false).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import nextConfig, { PERMISSIONS_POLICY } from '../../../next.config';
import { cameraErrorMessage, CAMERA_MESSAGES } from '@/lib/camera/camera-error';

afterEach(() => vi.unstubAllGlobals());

describe('Permissions-Policy', () => {
  it('lets the app itself use the camera; microphone and location stay off', () => {
    expect(PERMISSIONS_POLICY).toContain('camera=(self)');
    expect(PERMISSIONS_POLICY).not.toContain('camera=()');
    expect(PERMISSIONS_POLICY).toContain('microphone=()');
    expect(PERMISSIONS_POLICY).toContain('geolocation=()');
  });
  it('is the header every page is served with', async () => {
    const rules = await nextConfig.headers!();
    const global = rules.find((r) => r.source === '/(.*)')!;
    expect(global.headers.find((h) => h.key === 'Permissions-Policy')?.value).toBe(PERMISSIONS_POLICY);
  });
});

describe('cameraErrorMessage', () => {
  it('says why the camera did not open', () => {
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => {} } });
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toBe(CAMERA_MESSAGES.denied);
    expect(cameraErrorMessage({ name: 'NotFoundError' })).toBe(CAMERA_MESSAGES.noCamera);
    expect(cameraErrorMessage({ name: 'NotReadableError' })).toBe(CAMERA_MESSAGES.busy);
    expect(cameraErrorMessage(new Error('x'))).toBe(CAMERA_MESSAGES.other);
  });
  it('a browser without camera support', () => {
    vi.stubGlobal('navigator', {});
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toBe(CAMERA_MESSAGES.unsupported);
  });
});
