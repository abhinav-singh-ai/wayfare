import { describe, expect, it } from 'vitest';
import { convertCents, formatMoney, parseMoneyInput, splitEqually } from './money';
import { addDays, daysBetween, tripLength } from './dates';

describe('money', () => {
  it('splits to the cent and sums to the total', () => {
    const parts = splitEqually(10000, 3);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(10000);
  });

  it('converts between currencies, respecting zero-decimal JPY', () => {
    expect(convertCents(100_00, 'USD', 'EUR')).toBe(92_00);
    expect(convertCents(1512, 'JPY', 'USD')).toBe(10_00);
  });

  it('parses typed amounts', () => {
    expect(parseMoneyInput('12.5', 'EUR')).toBe(1250);
    expect(parseMoneyInput('1,200', 'JPY')).toBe(1200);
    expect(parseMoneyInput('abc', 'EUR')).toBeNull();
  });

  it('formats', () => {
    expect(formatMoney(4210, 'EUR')).toBe('€42.10');
    expect(formatMoney(1200, 'JPY')).toBe('JP¥1,200');
  });
});

describe('dates', () => {
  it('counts inclusive trip length', () => {
    expect(tripLength('2026-03-01', '2026-03-05')).toBe(5);
    expect(daysBetween('2026-03-01', addDays('2026-03-01', 10))).toBe(10);
  });
});
