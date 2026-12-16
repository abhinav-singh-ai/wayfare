import { describe, expect, it } from 'vitest';
import { dayTotalMinutes } from './dayTotal';
import { formatDuration } from './board';

describe('dayTotalMinutes', () => {
  it('sums every stop, including the last one', () => {
    const stops = [{ durationMin: 30 }, { durationMin: 60 }, { durationMin: 120 }];
    expect(dayTotalMinutes(stops)).toBe(210);
    expect(formatDuration(dayTotalMinutes(stops))).toBe('3h 30m');
  });

  it('counts a single stop and ignores stops without a duration', () => {
    expect(dayTotalMinutes([{ durationMin: 45 }])).toBe(45);
    expect(dayTotalMinutes([{ durationMin: 45 }, { durationMin: null }])).toBe(45);
    expect(dayTotalMinutes([])).toBe(0);
  });
});
