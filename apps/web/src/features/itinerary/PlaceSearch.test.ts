import { describe, expect, it } from 'vitest';
import { visibleRange } from './PlaceSearch';

describe('visibleRange', () => {
  it('renders only the rows in view plus overscan', () => {
    // 10,000 rows of 52px in a 260px window: about 5 visible rows.
    expect(visibleRange(0, 260, 52, 10_000, 3)).toEqual([0, 8]);
    const [start, end] = visibleRange(5200, 260, 52, 10_000, 3);
    expect(start).toBe(97);
    expect(end - start).toBeLessThan(15);
  });

  it('clamps to the list bounds', () => {
    expect(visibleRange(0, 260, 52, 2, 3)).toEqual([0, 2]);
    expect(visibleRange(10_000_000, 260, 52, 50, 3)[1]).toBe(50);
  });
});
