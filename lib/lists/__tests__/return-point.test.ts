import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearReturnPoints, saveReturnPoint, takeReturnPoint } from '../return-point';
import { clearAllSnapshots } from '@/lib/offline/cache';

const point = { id: 'w7', top: 240, view: { search: 'כהן', filter: 'expired' } };

beforeEach(() => {
  const store: Record<string, string> = {};
  // Keys are own properties, as in the browser (Object.keys works on sessionStorage).
  const methods = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { store[k] = v; },
    removeItem: (k: string) => { delete store[k]; },
  };
  vi.stubGlobal('sessionStorage', new Proxy(store, {
    get: (t, k: string) => (k in methods ? methods[k as keyof typeof methods] : t[k]),
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('return point of a list', () => {
  it('gives back the row, its place and the filters — once', () => {
    saveReturnPoint('workers', point);
    expect(takeReturnPoint('workers')).toEqual(point);
    expect(takeReturnPoint('workers')).toBeNull();
  });

  it('is dropped after an hour', () => {
    vi.useFakeTimers();
    saveReturnPoint('workers', point);
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(takeReturnPoint('workers')).toBeNull();
  });

  it('is cleared with the offline data when the user or company changes', () => {
    saveReturnPoint('workers', point);
    clearAllSnapshots(null);
    expect(takeReturnPoint('workers')).toBeNull();
    saveReturnPoint('workers', point);
    clearReturnPoints();
    expect(takeReturnPoint('workers')).toBeNull();
  });

  it('a broken value does not break the list', () => {
    sessionStorage.setItem('safedoc_return_workers', '{');
    expect(takeReturnPoint('workers')).toBeNull();
  });
});
