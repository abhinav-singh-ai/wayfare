// Date helpers that work on plain YYYY-MM-DD strings in UTC, so results never
// depend on the machine's timezone.

const DAY_MS = 86_400_000;

export function parseIsoDate(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y!, (m ?? 1) - 1, d ?? 1);
}

export function toIsoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function todayIso(now: Date = new Date()): string {
  return toIsoDate(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

export function addDays(date: string, days: number): string {
  return toIsoDate(parseIsoDate(date) + days * DAY_MS);
}

/** Whole days from a to b (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseIsoDate(b) - parseIsoDate(a)) / DAY_MS);
}

/** Number of days in a trip, inclusive of both ends. */
export function tripLength(startDate: string, endDate: string): number {
  return daysBetween(startDate, endDate) + 1;
}

/** ISO date of trip day `dayIndex` (0-based). */
export function dayDate(startDate: string, dayIndex: number): string {
  return addDays(startDate, dayIndex);
}

export function formatDay(date: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: 'UTC' }).format(parseIsoDate(date));
}

export function formatDateRange(startDate: string, endDate: string): string {
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  const start = formatDay(startDate, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
  const end = formatDay(endDate, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${start} – ${end}`;
}
