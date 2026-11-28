import { useSyncExternalStore } from 'react';

/**
 * Welcome tutorial state (spec 0003): pending after sign-up (device-local, per-user key
 * so logout wipes it), and openable again from Ajustes.
 */
export const TUTORIAL_PENDING_KEY = 'cecilia:tutorial-pending';

function read(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(TUTORIAL_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

let open: boolean | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Called when sign-up succeeds. */
export function markTutorialPending() {
  try {
    localStorage.setItem(TUTORIAL_PENDING_KEY, '1');
  } catch {
    // private mode: the tutorial still opens for this page load
  }
  open = true;
  emit();
}

export function openTutorial() {
  open = true;
  emit();
}

/** Any way of closing it (skip, close, finish) means "seen". */
export function closeTutorial() {
  try {
    localStorage.removeItem(TUTORIAL_PENDING_KEY);
  } catch {
    // ignore
  }
  open = false;
  emit();
}

export function useTutorialOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (open ??= read()),
  );
}

/** Tests only. */
export function resetTutorialState() {
  open = null;
  emit();
}
