/**
 * Fixed, ordered section catalog (spec 0001, §4).
 * `kind` is the stable key stored in D1; `label` is UI only.
 */
export const SECTIONS = [
  { kind: 'entrance', label: 'Entrada' },
  { kind: 'penitential_act', label: 'Ato Penitencial' },
  { kind: 'gloria', label: 'Glória' },
  { kind: 'responsorial_psalm', label: 'Salmo Responsorial' },
  { kind: 'gospel_acclamation', label: 'Aclamação ao Evangelho' },
  { kind: 'offertory', label: 'Ofertório' },
  { kind: 'sanctus', label: 'Santo' },
  { kind: 'agnus_dei', label: 'Cordeiro de Deus' },
  { kind: 'communion', label: 'Comunhão' },
  { kind: 'thanksgiving', label: 'Ação de Graças' },
  { kind: 'final', label: 'Final' },
] as const;

export type SectionKind = (typeof SECTIONS)[number]['kind'];

export const SECTION_KINDS = SECTIONS.map((s) => s.kind) as [SectionKind, ...SectionKind[]];

const labels = new Map<string, string>(SECTIONS.map((s) => [s.kind, s.label]));

export function isSectionKind(value: string): value is SectionKind {
  return labels.has(value);
}

export function sectionLabel(kind: SectionKind): string {
  return labels.get(kind)!;
}
