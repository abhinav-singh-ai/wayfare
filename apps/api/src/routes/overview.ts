import { Hono } from 'hono';
import {
  dayDate,
  daysBetween,
  parseIsoDate,
  todayIso,
  tripLength,
  addDays,
  type Stop,
  type TripSummary,
  type WeatherCondition,
  type WeatherDay,
  type WeatherResponse,
} from '@wayfare/shared';
import type { Db } from '../db';
import type { AppEnv } from '../env';
import { requireTripRole } from '../lib/permissions';
import { listStops } from './itinerary';

// Owner: Overview feature. Mounted under /api in app.ts.
// GET /trips/:tripId/summary and GET /trips/:tripId/weather. See docs/ARCHITECTURE.md.

const MAX_FORECAST_DAYS = 14;

export function overviewRoutes(db: Db) {
  const r = new Hono<AppEnv>();

  r.get('/trips/:tripId/summary', (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'viewer');
    const today = todayIso();
    const stops = listStops(db, trip.id);

    const spent = db.prepare('SELECT COALESCE(SUM(amountCents), 0) AS total FROM expenses WHERE tripId = ?').get(trip.id) as { total: number };
    const packing = db
      .prepare('SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN checked = 1 THEN 1 ELSE 0 END), 0) AS packed FROM packingItems WHERE tripId = ?')
      .get(trip.id) as { total: number; packed: number };
    const members = db.prepare('SELECT COUNT(*) AS total FROM tripMembers WHERE tripId = ?').get(trip.id) as { total: number };

    const nextStop: Stop | null =
      stops.find((s) => s.dayIndex !== null && dayDate(trip.startDate, s.dayIndex) >= today) ?? null;

    const summary: TripSummary = {
      daysUntilStart: daysBetween(today, trip.startDate),
      durationDays: tripLength(trip.startDate, trip.endDate),
      stopCount: stops.length,
      unscheduledCount: stops.filter((s) => s.dayIndex === null).length,
      totalSpentCents: Number(spent.total),
      packedCount: Number(packing.packed),
      packingCount: Number(packing.total),
      nextStop,
      memberCount: Number(members.total),
    };
    return c.json({ summary });
  });

  r.get('/trips/:tripId/weather', async (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'viewer');
    const days = tripDates(trip.startDate, trip.endDate);
    const live = process.env.WEATHER_PROVIDER === 'live' ? await liveForecast(trip.destination, days) : null;
    const response: WeatherResponse = live ? { source: 'live', days: live } : { source: 'mock', days: forecast(trip.destination, days) };
    return c.json(response);
  });

  return r;
}

/** Every date from start to end inclusive, capped at the forecast horizon. */
export function tripDates(startDate: string, endDate: string): string[] {
  const count = Math.min(tripLength(startDate, endDate), MAX_FORECAST_DAYS);
  return Array.from({ length: Math.max(0, count) }, (_, i) => addDays(startDate, i));
}

/* ---------- Live forecast: Open-Meteo (no API key) ---------- */

const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const LIVE_HORIZON_DAYS = 16; // Open-Meteo forecasts today plus the next 15 days
const LIVE_TIMEOUT_MS = 5_000;
const LIVE_CACHE_TTL_MS = 30 * 60_000;

const liveCache = new Map<string, { expiresAt: number; days: WeatherDay[] }>();

/** Forget cached live forecasts (used by tests). */
export function clearLiveWeatherCache(): void {
  liveCache.clear();
}

/** Map a WMO weather interpretation code to one of our conditions. */
export function conditionFromWmo(code: number): WeatherCondition {
  if (code <= 1) return 'sunny';
  if (code === 2) return 'partly-cloudy';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'cloudy';
}

async function fetchJson(url: URL): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(LIVE_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);
  return res.json();
}

/**
 * Real forecast for the trip dates that fall within the next 16 days, or null when the provider
 * can't help (dates out of range, unknown place, network error, timeout, unexpected payload).
 * Callers fall back to the mock forecast on null.
 */
export async function liveForecast(destination: string, dates: string[]): Promise<WeatherDay[] | null> {
  const today = todayIso();
  const lastLiveDay = addDays(today, LIVE_HORIZON_DAYS - 1);
  const wanted = dates.filter((d) => d >= today && d <= lastLiveDay);
  if (wanted.length === 0) return null;

  const key = `${destination.trim().toLowerCase()}|${wanted[0]}|${wanted[wanted.length - 1]}`;
  const cached = liveCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.days;

  try {
    const geoUrl = new URL(GEOCODE_URL);
    geoUrl.searchParams.set('name', destination);
    geoUrl.searchParams.set('count', '1');
    const geo = (await fetchJson(geoUrl)) as { results?: { latitude: number; longitude: number }[] };
    const place = geo.results?.[0];
    if (!place || typeof place.latitude !== 'number' || typeof place.longitude !== 'number') return null;

    const url = new URL(FORECAST_URL);
    url.searchParams.set('latitude', String(place.latitude));
    url.searchParams.set('longitude', String(place.longitude));
    url.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode');
    url.searchParams.set('timezone', 'auto');
    url.searchParams.set('start_date', wanted[0]!);
    url.searchParams.set('end_date', wanted[wanted.length - 1]!);
    const body = (await fetchJson(url)) as {
      daily?: {
        time: string[];
        temperature_2m_max: (number | null)[];
        temperature_2m_min: (number | null)[];
        precipitation_probability_max: (number | null)[];
        weathercode: (number | null)[];
      };
    };
    const daily = body.daily;
    if (!daily || !Array.isArray(daily.time)) return null;

    const days: WeatherDay[] = [];
    for (let i = 0; i < daily.time.length; i++) {
      const high = daily.temperature_2m_max[i];
      const low = daily.temperature_2m_min[i];
      const code = daily.weathercode[i];
      if (typeof high !== 'number' || typeof low !== 'number' || typeof code !== 'number') return null;
      days.push({
        date: daily.time[i]!,
        condition: conditionFromWmo(code),
        highC: Math.round(high),
        lowC: Math.round(low),
        precipitationPct: Math.round(daily.precipitation_probability_max[i] ?? 0),
      });
    }
    if (days.length === 0) return null;
    liveCache.set(key, { expiresAt: Date.now() + LIVE_CACHE_TTL_MS, days });
    return days;
  } catch {
    return null;
  }
}

/* ---------- Mock forecast: pure and deterministic ---------- */

/** FNV-1a, 32-bit. Turns a string into a seed. */
export function hash32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a tiny seeded PRNG returning floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Typical daily high for a date: a sine curve over the year, 13°C in early January to 29°C in early July (a mild, temperate default). */
export function seasonalHighC(date: string): number {
  const dt = new Date(parseIsoDate(date));
  const month = dt.getUTCMonth();
  const day = dt.getUTCDate();
  const daysInMonth = new Date(Date.UTC(dt.getUTCFullYear(), month + 1, 0)).getUTCDate();
  const yearFraction = (month + (day - 1) / daysInMonth) / 12;
  return 21 + 8 * Math.sin(2 * Math.PI * (yearFraction - 0.25));
}

const CONDITION_WEIGHTS: [WeatherCondition, number][] = [
  ['sunny', 35],
  ['partly-cloudy', 25],
  ['cloudy', 15],
  ['rain', 15],
  ['storm', 4],
  ['fog', 4],
];
const SNOW_WEIGHT = 15; // only offered when the high is below 4°C

const PRECIP_RANGE: Record<WeatherCondition, [number, number]> = {
  sunny: [0, 10],
  'partly-cloudy': [5, 25],
  cloudy: [15, 40],
  fog: [10, 30],
  rain: [60, 90],
  storm: [75, 95],
  snow: [70, 90],
};

/**
 * One forecast day. The seed is destination + date, so the same trip and date always give the same day.
 * Random draws happen in a fixed order: high, low spread, condition, precipitation.
 */
export function forecastDay(destination: string, date: string): WeatherDay {
  const rand = mulberry32(hash32(`${destination}|${date}`));
  const high = Math.round(seasonalHighC(date) + (rand() * 6 - 3));
  const low = high - (4 + Math.floor(rand() * 4));

  const weighted: [WeatherCondition, number][] = high < 4 ? [...CONDITION_WEIGHTS, ['snow', SNOW_WEIGHT]] : CONDITION_WEIGHTS;
  const total = weighted.reduce((sum, [, w]) => sum + w, 0);
  let pick = rand() * total;
  let condition: WeatherCondition = weighted[0]![0];
  for (const [c, w] of weighted) {
    if (pick < w) {
      condition = c;
      break;
    }
    pick -= w;
  }

  const [min, max] = PRECIP_RANGE[condition];
  const precipitationPct = Math.round(min + rand() * (max - min));
  return { date, condition, highC: high, lowC: low, precipitationPct };
}

/** Forecast for a list of dates at one destination. */
export function forecast(destination: string, dates: string[]): WeatherDay[] {
  return dates.map((date) => forecastDay(destination, date));
}
