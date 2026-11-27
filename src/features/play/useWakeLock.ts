import { useEffect, useState } from 'react';
import { createWakeLock, type WakeLockEnv, type WakeLockState } from './wakeLock';

export function useWakeLock(): WakeLockState | 'pending' {
  const [state, setState] = useState<WakeLockState | 'pending'>('pending');
  useEffect(() => {
    const lock = createWakeLock({ wakeLock: (navigator as unknown as WakeLockEnv).wakeLock, document }, setState);
    void lock.start();
    return () => void lock.stop();
  }, []);
  return state;
}
