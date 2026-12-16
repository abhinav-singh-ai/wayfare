import type { Stop } from '@wayfare/shared';

export type MapFilter = 'all' | 'unscheduled' | number;

export type LocatedStop = Stop & { lat: number; lng: number };

export function hasCoords(stop: Stop): stop is LocatedStop {
  return typeof stop.lat === 'number' && typeof stop.lng === 'number' && Number.isFinite(stop.lat) && Number.isFinite(stop.lng);
}

/** Stable sort: day (unscheduled last), then position. */
export function sortStops(stops: Stop[]): Stop[] {
  return [...stops].sort((a, b) => (a.dayIndex ?? Infinity) - (b.dayIndex ?? Infinity) || a.position - b.position);
}

/** 1-based order of each scheduled stop within its day (null for unscheduled). */
export function orderInDay(stops: Stop[]): Map<string, number | null> {
  const counters = new Map<number, number>();
  const out = new Map<string, number | null>();
  for (const s of sortStops(stops)) {
    if (s.dayIndex === null) {
      out.set(s.id, null);
      continue;
    }
    const n = (counters.get(s.dayIndex) ?? 0) + 1;
    counters.set(s.dayIndex, n);
    out.set(s.id, n);
  }
  return out;
}

export function matchesFilter(stop: Stop, filter: MapFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'unscheduled') return stop.dayIndex === null;
  return stop.dayIndex === filter;
}

export interface DayGroup<T extends Stop = Stop> {
  dayIndex: number | null;
  stops: T[];
}

/** Group sorted stops by day; unscheduled group last. */
export function groupByDay<T extends Stop>(stops: T[]): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const s of sortStops(stops) as T[]) {
    const last = groups[groups.length - 1];
    if (last && last.dayIndex === s.dayIndex) last.stops.push(s);
    else groups.push({ dayIndex: s.dayIndex, stops: [s] });
  }
  return groups;
}

export function formatDuration(mins: number | null): string | null {
  if (!mins || mins <= 0) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** "09:30 · 1h 30m", "09:30", "1h" or null. */
export function formatTimeSpan(stop: Pick<Stop, 'startTime' | 'durationMin'>): string | null {
  const parts = [stop.startTime, formatDuration(stop.durationMin)].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

export function snippet(text: string, max = 120): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}
