import type { Stop } from '@wayfare/shared';

/** Total planned minutes for a day: every stop counts, stops without a duration add nothing. */
export function dayTotalMinutes(stops: Pick<Stop, 'durationMin'>[]): number {
  return stops.reduce((n, s) => n + (s.durationMin ?? 0), 0);
}
