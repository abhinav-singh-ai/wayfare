import type { CurrencyCode } from './types';

export const CURRENCY_CODES = ['EUR', 'USD', 'GBP', 'JPY', 'INR', 'AUD', 'CAD', 'CHF', 'MXN', 'THB'] as const satisfies readonly CurrencyCode[];

/** Units of each currency per 1 USD. Fixed on purpose so the app is deterministic offline. */
export const RATES_PER_USD: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 151.2,
  INR: 83.4,
  AUD: 1.52,
  CAD: 1.36,
  CHF: 0.88,
  MXN: 17.1,
  THB: 36.2,
};

/** Currencies with no minor unit. Their "cents" are whole units. */
const ZERO_DECIMAL: ReadonlySet<CurrencyCode> = new Set(['JPY']);

export function minorUnitDigits(currency: CurrencyCode): 0 | 2 {
  return ZERO_DECIMAL.has(currency) ? 0 : 2;
}

/** Convert an amount in minor units from one currency to another, rounded to the target's minor unit. */
export function convertCents(amountCents: number, from: CurrencyCode, to: CurrencyCode): number {
  if (from === to) return amountCents;
  const fromMajor = amountCents / 10 ** minorUnitDigits(from);
  const usd = fromMajor / RATES_PER_USD[from];
  const toMajor = usd * RATES_PER_USD[to];
  return Math.round(toMajor * 10 ** minorUnitDigits(to));
}

export function formatMoney(amountCents: number, currency: CurrencyCode, locale = 'en-GB'): string {
  const digits = minorUnitDigits(currency);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amountCents / 10 ** digits);
}

/** Parse what a person typed ("12.5", "1,200") into minor units. Returns null if it is not a number. */
export function parseMoneyInput(input: string, currency: CurrencyCode): number | null {
  const cleaned = input.replace(/[,\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 10 ** minorUnitDigits(currency));
}

/**
 * Split an amount equally between n people, to the cent.
 * Leftover cents go to the first people so the parts always sum to the total.
 */
export function splitEqually(amountCents: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(amountCents / count);
  const remainder = amountCents - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < remainder ? 1 : 0));
}
