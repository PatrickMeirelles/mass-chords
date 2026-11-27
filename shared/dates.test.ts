import { describe, expect, it } from 'vitest';
import { formatMassDate, nextSunday, splitByDate, toIsoDate } from './dates';

describe('dates', () => {
  it('formats local dates as YYYY-MM-DD', () => {
    expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('finds the next Sunday (today when Sunday)', () => {
    expect(nextSunday(new Date(2026, 10, 27))).toBe('2026-11-29'); // Friday
    expect(nextSunday(new Date(2026, 10, 29))).toBe('2026-11-29'); // Sunday
    expect(nextSunday(new Date(2026, 11, 28))).toBe('2027-01-03'); // across the year
  });

  it('splits upcoming (asc, including today) and past (desc)', () => {
    const m = (date: string, name = date) => ({ date, name });
    const { upcoming, past } = splitByDate([m('2026-11-20'), m('2026-12-25'), m('2026-11-27'), m('2026-10-01')], '2026-11-27');
    expect(upcoming.map((x) => x.date)).toEqual(['2026-11-27', '2026-12-25']);
    expect(past.map((x) => x.date)).toEqual(['2026-11-20', '2026-10-01']);
  });

  it('formats in pt-BR', () => {
    expect(formatMassDate('2026-11-29', { day: 'numeric', month: 'long' })).toBe('29 de novembro');
  });
});
