import { addDays, todayIso } from '@wayfare/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLiveWeatherCache, conditionFromWmo } from '../src/routes/overview';
import { DEMO_USERS, json, loginAs, makeTestApp } from './helpers';

/** A Maya session plus a new trip that starts `offset` days from today and lasts `length` days. */
async function setup(offset: number, length = 3) {
  const { app } = makeTestApp();
  const maya = await loginAs(app, DEMO_USERS.maya.email);
  const today = todayIso();
  const res = await maya.post('/trips', {
    name: 'Weather test',
    destination: 'Lisbon',
    startDate: addDays(today, offset),
    endDate: addDays(today, offset + length - 1),
    currency: 'EUR',
  });
  const { trip } = await json(res);
  return { maya, trip, today };
}

function forecastBody(dates: string[], codes: number[]) {
  return {
    daily: {
      time: dates,
      temperature_2m_max: dates.map((_, i) => 18.6 + i),
      temperature_2m_min: dates.map((_, i) => 11.4 + i),
      precipitation_probability_max: dates.map((_, i) => (i === 0 ? null : 40 + i)),
      weathercode: dates.map((_, i) => codes[i % codes.length]!),
    },
  };
}

/** A fetch stub that answers the geocoder and the forecast endpoint. */
function stubOpenMeteo(codes = [0, 61, 95]) {
  const fetchMock = vi.fn(async (input: URL | string) => {
    const url = new URL(String(input));
    if (url.hostname === 'geocoding-api.open-meteo.com') {
      return Response.json({ results: [{ latitude: 38.72, longitude: -9.14 }] });
    }
    const start = url.searchParams.get('start_date')!;
    const end = url.searchParams.get('end_date')!;
    const dates: string[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) dates.push(d);
    return Response.json(forecastBody(dates, codes));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  clearLiveWeatherCache();
  vi.stubEnv('WEATHER_PROVIDER', 'live');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('live weather', () => {
  it('returns Open-Meteo data with source "live" for trip days in the next 16 days', async () => {
    const { maya, trip, today } = await setup(2);
    const fetchMock = stubOpenMeteo();
    const body = await json(maya.get(`/trips/${trip.id}/weather`));
    expect(body.source).toBe('live');
    expect(body.days).toEqual([
      { date: addDays(today, 2), condition: 'sunny', highC: 19, lowC: 11, precipitationPct: 0 },
      { date: addDays(today, 3), condition: 'rain', highC: 20, lowC: 12, precipitationPct: 41 },
      { date: addDays(today, 4), condition: 'storm', highC: 21, lowC: 13, precipitationPct: 42 },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const geo = new URL(String(fetchMock.mock.calls[0]![0]));
    expect(geo.origin + geo.pathname).toBe('https://geocoding-api.open-meteo.com/v1/search');
    expect(geo.searchParams.get('name')).toBe('Lisbon');
    expect(geo.searchParams.get('count')).toBe('1');
    const fc = new URL(String(fetchMock.mock.calls[1]![0]));
    expect(fc.origin + fc.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(fc.searchParams.get('latitude')).toBe('38.72');
    expect(fc.searchParams.get('daily')).toBe('temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode');
    expect(fc.searchParams.get('start_date')).toBe(addDays(today, 2));
    expect(fc.searchParams.get('end_date')).toBe(addDays(today, 4));
    // every request carries a timeout signal
    for (const call of fetchMock.mock.calls) expect((call as unknown[])[1]).toMatchObject({ signal: expect.any(AbortSignal) });
  });

  it('only returns the days that fall inside the forecast window', async () => {
    const { maya, trip, today } = await setup(14, 5);
    stubOpenMeteo();
    const body = await json(maya.get(`/trips/${trip.id}/weather`));
    expect(body.source).toBe('live');
    expect(body.days.map((d: { date: string }) => d.date)).toEqual([addDays(today, 14), addDays(today, 15)]);
  });

  it('serves repeat requests from a 30 minute cache', async () => {
    const { maya, trip } = await setup(1);
    const fetchMock = stubOpenMeteo();
    const first = await json(maya.get(`/trips/${trip.id}/weather`));
    const second = await json(maya.get(`/trips/${trip.id}/weather`));
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(2); // one geocode + one forecast, only for the first request

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 31 * 60_000);
    try {
      await json(maya.get(`/trips/${trip.id}/weather`));
    } finally {
      vi.useRealTimers();
    }
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('uses the mock forecast when the trip is further out than 16 days', async () => {
    const { maya, trip } = await setup(40);
    const fetchMock = stubOpenMeteo();
    const body = await json(maya.get(`/trips/${trip.id}/weather`));
    expect(body.source).toBe('mock');
    expect(body.days).toHaveLength(3);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the mock forecast for a trip that is already over', async () => {
    const { maya, trip } = await setup(-20);
    const fetchMock = stubOpenMeteo();
    expect((await json(maya.get(`/trips/${trip.id}/weather`))).source).toBe('mock');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the mock forecast when WEATHER_PROVIDER is not "live"', async () => {
    const { maya, trip } = await setup(2);
    const fetchMock = stubOpenMeteo();
    vi.stubEnv('WEATHER_PROVIDER', '');
    expect((await json(maya.get(`/trips/${trip.id}/weather`))).source).toBe('mock');
    vi.stubEnv('WEATHER_PROVIDER', 'mock');
    expect((await json(maya.get(`/trips/${trip.id}/weather`))).source).toBe('mock');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('falls back to the mock forecast', () => {
    it('when the network request fails or times out', async () => {
      const { maya, trip } = await setup(2);
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('timed out', 'TimeoutError')));
      const res = await maya.get(`/trips/${trip.id}/weather`);
      expect(res.status).toBe(200);
      const body = await json(res);
      expect(body.source).toBe('mock');
      expect(body.days).toHaveLength(3);
    });

    it('when Open-Meteo answers with an error status', async () => {
      const { maya, trip } = await setup(2);
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 500 })));
      expect((await json(maya.get(`/trips/${trip.id}/weather`))).source).toBe('mock');
    });

    it('when the destination cannot be geocoded', async () => {
      const { maya, trip } = await setup(2);
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ generationtime_ms: 0.3 })));
      expect((await json(maya.get(`/trips/${trip.id}/weather`))).source).toBe('mock');
    });

    it('when the forecast payload is incomplete', async () => {
      const { maya, trip, today } = await setup(2, 1);
      const fetchMock = vi.fn(async (input: URL | string) =>
        new URL(String(input)).hostname.startsWith('geocoding')
          ? Response.json({ results: [{ latitude: 1, longitude: 2 }] })
          : Response.json({ daily: { ...forecastBody([addDays(today, 2)], [0]).daily, temperature_2m_max: [null] } }),
      );
      vi.stubGlobal('fetch', fetchMock);
      expect((await json(maya.get(`/trips/${trip.id}/weather`))).source).toBe('mock');
    });
  });
});

describe('WMO code mapping', () => {
  it.each([
    [0, 'sunny'],
    [1, 'sunny'],
    [2, 'partly-cloudy'],
    [3, 'cloudy'],
    [45, 'fog'],
    [48, 'fog'],
    [53, 'rain'],
    [61, 'rain'],
    [67, 'rain'],
    [73, 'snow'],
    [77, 'snow'],
    [81, 'rain'],
    [86, 'snow'],
    [95, 'storm'],
    [99, 'storm'],
  ] as const)('code %i is %s', (code, expected) => {
    expect(conditionFromWmo(code)).toBe(expected);
  });
});
