// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** A registration that already has a new version installed and waiting. */
function fakeServiceWorker() {
  const waiting = { state: 'installed', addEventListener: vi.fn(), postMessage: vi.fn() };
  const reg = { waiting, installing: null, addEventListener: vi.fn(), update: vi.fn(async () => {}) };
  vi.stubGlobal('navigator', {
    ...navigator,
    serviceWorker: { controller: {}, register: vi.fn(async () => reg), addEventListener: vi.fn() },
  });
  return waiting;
}

describe('service worker updates', () => {
  it('public pages take a waiting version right away (useAutoUpdate)', async () => {
    vi.stubEnv('PROD', true);
    const waiting = fakeServiceWorker();
    const { registerServiceWorker, useAutoUpdate, useUpdateAvailable } = await import('./register');
    registerServiceWorker();
    window.dispatchEvent(new Event('load'));
    const { result } = renderHook(() => useUpdateAvailable());
    await waitFor(() => expect(result.current).toBe(true));
    expect(waiting.postMessage).not.toHaveBeenCalled(); // inside the app it waits for a tap
    renderHook(() => useAutoUpdate());
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });
});
