import { describe, expect, it, vi } from 'vitest';
import type { MassSection } from '../../../shared/masses';
import { clampIndex, indexEntries, itemUrls, keyToAction, playableSections, reindex, retainedUrls, step } from './navigation';
import { detectSwipe } from './swipe';
import { createWakeLock, type WakeLockState } from './wakeLock';

const item = (sheetId: string) => ({ id: `i-${sheetId}`, sheetId, title: sheetId, fileVersion: 1, key: null, notes: null });
const section = (kind: MassSection['kind'], items: string[], hidden = false): MassSection => ({ id: kind, kind, hidden, items: items.map(item) });

const doc = {
  sections: [
    section('entrance', ['a']),
    section('penitential_act', []),
    section('gloria', ['b'], true),
    section('responsorial_psalm', ['c', 'd']),
    section('final', ['e']),
  ],
};

describe('navigation', () => {
  it('skips hidden and empty sections', () => {
    expect(playableSections(doc).map((s) => s.kind)).toEqual(['entrance', 'responsorial_psalm', 'final']);
  });

  it('builds the index without hidden sections, empty ones disabled', () => {
    expect(indexEntries(doc).map((e) => [e.section.kind, e.position, e.empty])).toEqual([
      ['entrance', 0, false],
      ['penitential_act', -1, true],
      ['responsorial_psalm', 1, false],
      ['final', 2, false],
    ]);
  });

  it('steps within bounds', () => {
    expect(step(0, 3, -1)).toBe(0);
    expect(step(0, 3, 1)).toBe(1);
    expect(step(2, 3, 1)).toBe(2);
    expect(clampIndex(5, 0)).toBe(0);
    expect(clampIndex(-1, 3)).toBe(0);
  });

  it('keeps the current section when the document changes', () => {
    const before = playableSections(doc);
    const after = playableSections({ sections: [section('offertory', ['x']), ...doc.sections] });
    expect(reindex(before, after, 1)).toBe(2); // still responsorial_psalm
    expect(reindex(before, [section('final', ['e'])], 1)).toBe(0); // gone → clamp
  });

  it('retains PDFs of the current section and its neighbours', () => {
    const p = playableSections(doc);
    expect(itemUrls(p[1])).toEqual(['/api/sheets/c/file?v=1', '/api/sheets/d/file?v=1']);
    expect([...retainedUrls(p, 0)].sort()).toEqual(['/api/sheets/a/file?v=1', '/api/sheets/c/file?v=1', '/api/sheets/d/file?v=1']);
    expect(retainedUrls(p, 2).has('/api/sheets/a/file?v=1')).toBe(false);
  });

  it('maps keys', () => {
    expect(keyToAction('ArrowRight')).toBe('next');
    expect(keyToAction('PageDown')).toBe('next');
    expect(keyToAction('ArrowLeft')).toBe('prev');
    expect(keyToAction('PageUp')).toBe('prev');
    expect(keyToAction('I')).toBe('index');
    expect(keyToAction('x')).toBeNull();
  });
});

describe('detectSwipe', () => {
  it('detects horizontal swipes past the threshold', () => {
    expect(detectSwipe({ x: 300, y: 100 }, { x: 200, y: 110 })).toBe('next');
    expect(detectSwipe({ x: 100, y: 100 }, { x: 180, y: 90 })).toBe('prev');
  });

  it('ignores short or mostly vertical gestures', () => {
    expect(detectSwipe({ x: 100, y: 100 }, { x: 150, y: 100 })).toBeNull();
    expect(detectSwipe({ x: 100, y: 100 }, { x: 30, y: 200 })).toBeNull(); // scrolling
    expect(detectSwipe({ x: 100, y: 100 }, { x: 30, y: 150 })).toBeNull(); // too diagonal
  });
});

function fakeEnv(opts: { supported?: boolean; fail?: boolean } = {}) {
  const listeners = new Set<() => void>();
  const doc = {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
  };
  const sentinels: { released: boolean; release: () => Promise<void>; fire?: () => void }[] = [];
  const wakeLock = {
    request: vi.fn(async () => {
      if (opts.fail) throw new Error('NotAllowedError');
      const s = {
        released: false,
        fire: undefined as undefined | (() => void),
        async release() {
          s.released = true;
          s.fire?.();
        },
        addEventListener(_: 'release', cb: () => void) {
          s.fire = cb;
        },
      };
      sentinels.push(s);
      return s;
    }),
  };
  const setVisibility = (v: DocumentVisibilityState) => {
    doc.visibilityState = v;
    listeners.forEach((l) => l());
  };
  return { env: { wakeLock: opts.supported === false ? undefined : wakeLock, document: doc as never }, wakeLock, sentinels, setVisibility, listeners };
}

describe('createWakeLock', () => {
  it('reports unsupported', () => {
    const states: WakeLockState[] = [];
    createWakeLock(fakeEnv({ supported: false }).env, (s) => states.push(s));
    expect(states).toEqual(['unsupported']);
  });

  it('acquires, re-acquires after the page becomes visible again, and releases on stop', async () => {
    const f = fakeEnv();
    const states: WakeLockState[] = [];
    const lock = createWakeLock(f.env, (s) => states.push(s));
    await lock.start();
    expect(states).toEqual(['active']);

    // The browser releases the lock when the tab is hidden.
    f.setVisibility('hidden');
    await f.sentinels[0]!.release();
    f.setVisibility('visible');
    await vi.waitFor(() => expect(f.wakeLock.request).toHaveBeenCalledTimes(2));
    expect(states.at(-1)).toBe('active');

    await lock.stop();
    expect(f.sentinels[1]!.released).toBe(true);
    expect(f.listeners.size).toBe(0);
  });

  it('reports errors (e.g. battery saver)', async () => {
    const states: WakeLockState[] = [];
    await createWakeLock(fakeEnv({ fail: true }).env, (s) => states.push(s)).start();
    expect(states).toEqual(['error']);
  });
});
