/**
 * Screen Wake Lock as progressive enhancement (spec 0001, §8.4 and §13.3).
 * Re-acquires when the page becomes visible again (browsers release it on hide).
 */
export type WakeLockState = 'unsupported' | 'active' | 'released' | 'error';

interface Sentinel {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: 'release', cb: () => void): void;
}

export interface WakeLockEnv {
  wakeLock?: { request(type: 'screen'): Promise<Sentinel> };
  document: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
}

export function createWakeLock(env: WakeLockEnv, onState: (s: WakeLockState) => void) {
  let sentinel: Sentinel | null = null;
  let wanted = false;

  if (!env.wakeLock) {
    onState('unsupported');
    return { start: async () => {}, stop: async () => {} };
  }
  const api = env.wakeLock;

  async function acquire() {
    if (!wanted || env.document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return;
    try {
      sentinel = await api.request('screen');
      sentinel.addEventListener('release', () => {
        if (wanted && env.document.visibilityState === 'visible') onState('released');
      });
      if (!wanted) {
        await sentinel.release(); // stopped while the request was pending
        return;
      }
      onState('active');
    } catch {
      onState('error'); // e.g. battery saver, permissions policy
    }
  }

  const onVisibility = () => void acquire();

  return {
    async start() {
      wanted = true;
      env.document.addEventListener('visibilitychange', onVisibility);
      await acquire();
    },
    async stop() {
      wanted = false;
      env.document.removeEventListener('visibilitychange', onVisibility);
      const s = sentinel;
      sentinel = null;
      if (s && !s.released) await s.release().catch(() => {});
    },
  };
}
