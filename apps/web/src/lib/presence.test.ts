import { describe, expect, it } from 'vitest';
import { backoffDelay } from './presence';

describe('backoffDelay', () => {
  it('doubles each attempt and stops growing at 30s', () => {
    const mid = () => 0.5; // jitter factor 1.0
    expect([0, 1, 2, 3].map((n) => backoffDelay(n, mid))).toEqual([1000, 2000, 4000, 8000]);
    expect(backoffDelay(10, mid)).toBe(30_000);
  });

  it('jitters by at most 25% either way', () => {
    expect(backoffDelay(2, () => 0)).toBe(3000);
    expect(backoffDelay(2, () => 1)).toBe(5000);
  });
});
