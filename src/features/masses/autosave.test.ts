import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAutosaver, SaveConflict, type SaveStatus } from './autosave';

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createAutosaver', () => {
  let statuses: SaveStatus[];
  beforeEach(() => {
    vi.useFakeTimers();
    statuses = [];
  });
  afterEach(() => vi.useRealTimers());

  it('debounces changes and saves only the last value', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const a = createAutosaver<number>({ save, onStatus: (s) => statuses.push(s), delay: 800 });
    a.change(1);
    await vi.advanceTimersByTimeAsync(500);
    a.change(2);
    await vi.advanceTimersByTimeAsync(799);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledExactlyOnceWith(2);
    expect(statuses.at(-1)).toBe('saved');
  });

  it('never overlaps saves and saves changes made during a save', async () => {
    const first = deferred();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined);
    const a = createAutosaver<number>({ save, onStatus: (s) => statuses.push(s), delay: 100 });
    a.change(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(statuses.at(-1)).toBe('saving');

    a.change(2);
    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledTimes(1); // still waiting for the first one

    first.resolve();
    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenLastCalledWith(2);
    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)).toBe('saved');
  });

  it('reports errors and retries with the next change', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const a = createAutosaver<number>({ save, onStatus: (s) => statuses.push(s), delay: 100 });
    a.change(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(statuses.at(-1)).toBe('error');
    expect(a.hasPending()).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(1); // no retry loop while failing

    await a.flush();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(1);
    expect(statuses.at(-1)).toBe('saved');
  });

  it('stops on conflict and hands over the latest server state', async () => {
    const onConflict = vi.fn();
    const save = vi.fn().mockRejectedValue(new SaveConflict({ version: 7 }));
    const a = createAutosaver<number>({ save, onStatus: (s) => statuses.push(s), onConflict, delay: 100 });
    a.change(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(statuses.at(-1)).toBe('conflict');
    expect(onConflict).toHaveBeenCalledWith({ version: 7 });
    expect(a.hasPending()).toBe(false);
  });

  it('flush saves immediately and stop cancels pending saves', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const a = createAutosaver<number>({ save, onStatus: () => {}, delay: 1000 });
    a.change(1);
    await a.flush();
    expect(save).toHaveBeenCalledWith(1);

    a.change(2);
    a.stop();
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
