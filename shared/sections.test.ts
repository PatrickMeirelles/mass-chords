import { describe, expect, it } from 'vitest';
import { isSectionKind, SECTION_KINDS, SECTIONS, sectionLabel } from './sections';

describe('section catalog', () => {
  it('has the 11 sections in liturgical order', () => {
    expect(SECTION_KINDS).toEqual([
      'entrance',
      'penitential_act',
      'gloria',
      'responsorial_psalm',
      'gospel_acclamation',
      'offertory',
      'sanctus',
      'agnus_dei',
      'communion',
      'thanksgiving',
      'final',
    ]);
  });

  it('has unique kinds and labels', () => {
    expect(new Set(SECTIONS.map((s) => s.kind)).size).toBe(SECTIONS.length);
    expect(new Set(SECTIONS.map((s) => s.label)).size).toBe(SECTIONS.length);
  });

  it('recognizes kinds and returns pt-BR labels', () => {
    expect(isSectionKind('communion')).toBe(true);
    expect(isSectionKind('Comunhão')).toBe(false);
    expect(isSectionKind('')).toBe(false);
    expect(sectionLabel('gospel_acclamation')).toBe('Aclamação ao Evangelho');
  });
});
