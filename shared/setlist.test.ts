import { describe, expect, it } from 'vitest';
import { putMassSchema } from './masses';
import { SECTION_KINDS } from './sections';
import {
  addItem,
  countItems,
  defaultSections,
  duplicateName,
  moveInArray,
  moveItem,
  moveSection,
  removeItem,
  setSectionHidden,
  toPutBody,
  updateItem,
  type EditableMass,
} from './setlist';

let n = 0;
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const sheet = (id: string) => ({ id, title: `Cifra ${id}`, fileVersion: 1 });

function mass(): EditableMass {
  return { name: 'Advento', date: '2026-11-29', sections: defaultSections(newId) };
}
const kinds = (m: EditableMass) => m.sections.map((s) => s.kind);
const items = (m: EditableMass, kind: string) => m.sections.find((s) => s.kind === kind)!.items.map((i) => i.sheetId);

describe('setlist', () => {
  it('creates the 11 default sections, visible and empty', () => {
    const m = mass();
    expect(kinds(m)).toEqual(SECTION_KINDS);
    expect(m.sections.every((s) => !s.hidden && s.items.length === 0)).toBe(true);
    expect(new Set(m.sections.map((s) => s.id)).size).toBe(11);
  });

  it('moves array elements and ignores out-of-range moves', () => {
    expect(moveInArray(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveInArray(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    const list = ['a', 'b'];
    expect(moveInArray(list, 0, -1)).toBe(list);
    expect(moveInArray(list, 1, 1)).toBe(list);
    expect(moveInArray(list, -1, 1)).toBe(list);
  });

  it('moves sections', () => {
    const m = moveSection(mass(), 'final', -1);
    expect(kinds(m).slice(-2)).toEqual(['final', 'thanksgiving']);
    expect(kinds(moveSection(mass(), 'entrance', -1))).toEqual(SECTION_KINDS);
  });

  it('hides and shows sections without touching items', () => {
    let m = addItem(mass(), 'gloria', sheet('g'), newId);
    m = setSectionHidden(m, 'gloria', true);
    expect(m.sections.find((s) => s.kind === 'gloria')).toMatchObject({ hidden: true, items: [{ sheetId: 'g' }] });
    expect(setSectionHidden(m, 'gloria', false).sections.find((s) => s.kind === 'gloria')!.hidden).toBe(false);
  });

  it('adds, moves, updates and removes items', () => {
    let m = mass();
    m = addItem(m, 'communion', sheet('a'), newId);
    m = addItem(m, 'communion', sheet('b'), newId);
    m = addItem(m, 'communion', sheet('c'), newId);
    expect(items(m, 'communion')).toEqual(['a', 'b', 'c']);
    expect(countItems(m.sections)).toBe(3);

    const [a, b] = m.sections.find((s) => s.kind === 'communion')!.items;
    m = moveItem(m, 'communion', a!.id, 1);
    expect(items(m, 'communion')).toEqual(['b', 'a', 'c']);
    m = moveItem(m, 'communion', b!.id, -1); // already first
    expect(items(m, 'communion')).toEqual(['b', 'a', 'c']);

    m = updateItem(m, 'communion', a!.id, { key: 'G', notes: 'capo 2' });
    expect(m.sections.find((s) => s.kind === 'communion')!.items[1]).toMatchObject({ key: 'G', notes: 'capo 2' });

    m = removeItem(m, 'communion', b!.id);
    expect(items(m, 'communion')).toEqual(['a', 'c']);
  });

  it('allows the same sheet twice (e.g. a refrain repeated)', () => {
    let m = addItem(mass(), 'entrance', sheet('x'), newId);
    m = addItem(m, 'final', sheet('x'), newId);
    expect(countItems(m.sections)).toBe(2);
  });

  it('builds a valid PUT body preserving order and ids', () => {
    let m = addItem(mass(), 'entrance', sheet('s1'), newId);
    m = moveSection(m, 'gloria', -1);
    m = setSectionHidden(m, 'penitential_act', true);
    const body = toPutBody(m, 3);
    expect(body.baseVersion).toBe(3);
    expect(body.sections.map((s) => s.kind).slice(0, 3)).toEqual(['entrance', 'gloria', 'penitential_act']);
    expect(body.sections[0]!.items).toEqual([{ id: m.sections[0]!.items[0]!.id, sheetId: 's1', key: null, notes: null }]);
    expect(putMassSchema.safeParse(body).success).toBe(true);
  });

  it('names duplicates', () => {
    expect(duplicateName('Natal')).toBe('Cópia de Natal');
    expect(duplicateName('x'.repeat(200))).toHaveLength(120);
  });
});

describe('putMassSchema validation', () => {
  const base = () => toPutBody(mass(), 1);

  it('rejects duplicate and unknown kinds', () => {
    const dup = base();
    dup.sections[1] = { ...dup.sections[1]!, kind: 'entrance' };
    expect(putMassSchema.safeParse(dup).success).toBe(false);

    const unknown = base() as unknown as { sections: { kind: string }[] };
    unknown.sections[0]!.kind = 'homily';
    expect(putMassSchema.safeParse(unknown).success).toBe(false);
  });

  it('rejects repeated ids, bad dates and over-limit fields', () => {
    const ids = base();
    ids.sections[1] = { ...ids.sections[1]!, id: ids.sections[0]!.id };
    expect(putMassSchema.safeParse(ids).success).toBe(false);

    expect(putMassSchema.safeParse({ ...base(), date: '2026-02-30' }).success).toBe(false);
    expect(putMassSchema.safeParse({ ...base(), name: ' ' }).success).toBe(false);

    const longKey = base();
    longKey.sections[0]!.items = [{ sheetId: 's', key: 'x'.repeat(9) }];
    expect(putMassSchema.safeParse(longKey).success).toBe(false);

    const tooMany = base();
    tooMany.sections[0]!.items = Array.from({ length: 21 }, () => ({ sheetId: 's' }));
    expect(putMassSchema.safeParse(tooMany).success).toBe(false);
  });

  it('trims key/notes and turns blanks into null', () => {
    const body = base();
    body.sections[0]!.items = [{ sheetId: 's', key: ' Am ', notes: '   ' }];
    const parsed = putMassSchema.parse(body);
    expect(parsed.sections[0]!.items[0]).toMatchObject({ key: 'Am', notes: null });
  });
});
