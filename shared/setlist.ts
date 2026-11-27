/**
 * Pure setlist helpers shared by the Mass editor and the server (spec 0001, §7).
 * All functions return new objects; array order is the position.
 */
import type { MassDoc, MassItem, MassSection, PutMassInput } from './masses';
import { SECTIONS, type SectionKind } from './sections';

export type Direction = -1 | 1;

export interface EditableMass {
  name: string;
  date: string;
  sections: MassSection[];
}

export function defaultSections(newId: () => string): MassSection[] {
  return SECTIONS.map((s) => ({ id: newId(), kind: s.kind, hidden: false, items: [] }));
}

/** Moves `list[index]` one step; out-of-range moves return the same array. */
export function moveInArray<T>(list: readonly T[], index: number, dir: Direction): T[] {
  const target = index + dir;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list as T[];
  const next = [...list];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

function mapSection(mass: EditableMass, kind: SectionKind, fn: (s: MassSection) => MassSection): EditableMass {
  return { ...mass, sections: mass.sections.map((s) => (s.kind === kind ? fn(s) : s)) };
}

export function moveSection(mass: EditableMass, kind: SectionKind, dir: Direction): EditableMass {
  const index = mass.sections.findIndex((s) => s.kind === kind);
  return { ...mass, sections: moveInArray(mass.sections, index, dir) };
}

export function setSectionHidden(mass: EditableMass, kind: SectionKind, hidden: boolean): EditableMass {
  return mapSection(mass, kind, (s) => ({ ...s, hidden }));
}

export function addItem(
  mass: EditableMass,
  kind: SectionKind,
  sheet: { id: string; title: string; fileVersion: number },
  newId: () => string,
): EditableMass {
  const item: MassItem = { id: newId(), sheetId: sheet.id, title: sheet.title, fileVersion: sheet.fileVersion, key: null, notes: null };
  return mapSection(mass, kind, (s) => ({ ...s, items: [...s.items, item] }));
}

export function removeItem(mass: EditableMass, kind: SectionKind, itemId: string): EditableMass {
  return mapSection(mass, kind, (s) => ({ ...s, items: s.items.filter((i) => i.id !== itemId) }));
}

export function moveItem(mass: EditableMass, kind: SectionKind, itemId: string, dir: Direction): EditableMass {
  return mapSection(mass, kind, (s) => ({ ...s, items: moveInArray(s.items, s.items.findIndex((i) => i.id === itemId), dir) }));
}

export function updateItem(
  mass: EditableMass,
  kind: SectionKind,
  itemId: string,
  patch: Partial<Pick<MassItem, 'key' | 'notes'>>,
): EditableMass {
  return mapSection(mass, kind, (s) => ({ ...s, items: s.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }));
}

export function countItems(sections: readonly MassSection[]): number {
  return sections.reduce((n, s) => n + s.items.length, 0);
}

export function toEditable(doc: MassDoc): EditableMass {
  return { name: doc.name, date: doc.date, sections: doc.sections };
}

/** Request body for `PUT /api/masses/:id`. */
export function toPutBody(mass: EditableMass, baseVersion: number): PutMassInput {
  return {
    baseVersion,
    name: mass.name,
    date: mass.date,
    sections: mass.sections.map((s) => ({
      id: s.id,
      kind: s.kind,
      hidden: s.hidden,
      items: s.items.map((i) => ({ id: i.id, sheetId: i.sheetId, key: i.key, notes: i.notes })),
    })),
  };
}

export function duplicateName(name: string): string {
  return `Cópia de ${name}`.slice(0, 120);
}
