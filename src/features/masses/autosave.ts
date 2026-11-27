/**
 * Debounced autosave (spec 0001, §8.2): waits `delay` ms after the last change,
 * never runs two saves at once, and saves again if changes arrived mid-save.
 */
export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict';

export class SaveConflict extends Error {
  constructor(readonly latest: unknown) {
    super('conflict');
  }
}

export interface AutosaverOptions<T> {
  save: (value: T) => Promise<void>;
  onStatus: (status: SaveStatus) => void;
  onConflict?: (latest: unknown) => void;
  delay?: number;
}

export function createAutosaver<T>({ save, onStatus, onConflict, delay = 800 }: AutosaverOptions<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest: { value: T } | undefined; // unsaved value, if any
  let inFlight: Promise<void> | undefined;
  let stopped = false;
  let failed = false; // after an error, wait for the next change or an explicit flush

  async function flush(): Promise<void> {
    if (timer) clearTimeout(timer);
    timer = undefined;
    if (inFlight) return inFlight.then(flush); // a save is running; the queued value goes next
    if (!latest || stopped) return;

    const { value } = latest;
    latest = undefined;
    onStatus('saving');
    inFlight = (async () => {
      try {
        await save(value);
        failed = false;
        if (!latest) onStatus('saved');
      } catch (err) {
        if (err instanceof SaveConflict) {
          latest = undefined; // our pending edits are based on a stale version
          onStatus('conflict');
          onConflict?.(err.latest);
        } else {
          latest ??= { value }; // keep it so the next change or retry saves it
          failed = true;
          onStatus('error');
        }
      } finally {
        inFlight = undefined;
      }
    })();
    await inFlight;
    if (latest && !failed && !stopped && !inFlight && !timer) schedule();
  }

  function schedule() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void flush(), delay);
  }

  return {
    /** Records a change and (re)starts the debounce timer. */
    change(value: T) {
      latest = { value };
      onStatus('pending');
      schedule();
    },
    /** Saves immediately (e.g. when leaving the page). */
    flush,
    hasPending: () => latest !== undefined || inFlight !== undefined,
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
  };
}
