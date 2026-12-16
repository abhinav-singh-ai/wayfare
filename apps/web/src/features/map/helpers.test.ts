import type { Stop } from '@wayfare/shared';
import { describe, expect, it } from 'vitest';
import { formatDuration, formatTimeSpan, groupByDay, hasCoords, matchesFilter, orderInDay, snippet } from './helpers';

const mk = (id: string, dayIndex: number | null, position: number, lat: number | null = 1, lng: number | null = 2): Stop => ({
  id, tripId: 't', dayIndex, position, title: id, kind: 'sight', placeName: '', lat, lng, startTime: null, durationMin: null, notes: '', costEstimateCents: null, createdBy: 'u', createdAt: '',
});

describe('map helpers', () => {
  const stops = [mk('c', null, 0), mk('b', 1, 1), mk('a', 0, 0), mk('d', 1, 0), mk('e', 0, 1, null, null)];

  it('detects coordinates', () => {
    expect(hasCoords(mk('x', 0, 0))).toBe(true);
    expect(hasCoords(mk('x', 0, 0, null, null))).toBe(false);
  });
  it('numbers stops within each day', () => {
    const o = orderInDay(stops);
    expect([o.get('a'), o.get('e'), o.get('d'), o.get('b'), o.get('c')]).toEqual([1, 2, 1, 2, null]);
  });
  it('groups by day with unscheduled last', () => {
    expect(groupByDay(stops).map((g) => [g.dayIndex, g.stops.map((s) => s.id)])).toEqual([[0, ['a', 'e']], [1, ['d', 'b']], [null, ['c']]]);
  });
  it('filters', () => {
    expect(stops.filter((s) => matchesFilter(s, 1)).length).toBe(2);
    expect(stops.filter((s) => matchesFilter(s, 'unscheduled')).length).toBe(1);
    expect(stops.filter((s) => matchesFilter(s, 'all')).length).toBe(5);
  });
  it('formats durations and spans', () => {
    expect(formatDuration(90)).toBe('1h 30m');
    expect(formatDuration(45)).toBe('45m');
    expect(formatDuration(120)).toBe('2h');
    expect(formatDuration(null)).toBeNull();
    expect(formatTimeSpan({ startTime: '09:30', durationMin: 90 })).toBe('09:30 · 1h 30m');
    expect(formatTimeSpan({ startTime: null, durationMin: null })).toBeNull();
  });
  it('truncates snippets', () => {
    expect(snippet('a  b')).toBe('a b');
    expect(snippet('x'.repeat(200), 10)).toHaveLength(10);
  });
});
