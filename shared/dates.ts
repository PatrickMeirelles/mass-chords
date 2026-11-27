/** Local calendar helpers. Dates are plain YYYY-MM-DD strings (no time zone). */

export function toIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Today if it is Sunday, otherwise the next Sunday. */
export function nextSunday(from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return toIsoDate(d);
}

/** Splits into upcoming (date ≥ today, ascending) and past (descending). */
export function splitByDate<T extends { date: string; name: string }>(items: readonly T[], today: string) {
  const byDate = (a: T, b: T) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'pt-BR');
  const upcoming = items.filter((m) => m.date >= today).sort(byDate);
  const past = items.filter((m) => m.date < today).sort((a, b) => byDate(b, a));
  return { upcoming, past };
}

/** "dom., 29 de nov. de 2026" */
export function formatMassDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', opts);
}
