import { describe, expect, it } from 'vitest';
import type { WeatherCondition, WeatherDay } from '@wayfare/shared';
import { forecast, forecastDay, hash32, seasonalHighC, tripDates } from '../src/routes/overview';
import { DEMO_TRIPS, DEMO_USERS, json, loginAs, makeTestApp } from './helpers';

describe('trip summary', () => {
  it('counts stops, packing, spending and members for the Lisbon trip', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const res = await maya.get(`/trips/${DEMO_TRIPS.lisbon}/summary`);
    expect(res.status).toBe(200);
    const { summary } = await json(res);
    expect(summary.stopCount).toBe(19);
    expect(summary.unscheduledCount).toBe(3);
    expect(summary.packingCount).toBe(15);
    expect(summary.packedCount).toBe(5);
    expect(summary.memberCount).toBe(4);
    expect(summary.durationDays).toBe(5);
    expect(summary.daysUntilStart).toBe(21);
    expect(summary.totalSpentCents).toBeGreaterThan(0);
  });

  it('returns the first Day 1 stop as the next stop', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { summary } = await json(maya.get(`/trips/${DEMO_TRIPS.lisbon}/summary`));
    expect(summary.nextStop).not.toBeNull();
    expect(summary.nextStop.dayIndex).toBe(0);
    expect(summary.nextStop.title).toBe('Check in at Casa do Alfama');
  });

  it('returns zero spend and no next stop for a trip with nothing booked', async () => {
    const { app, db } = makeTestApp();
    db.prepare('DELETE FROM stops WHERE tripId = ?').run(DEMO_TRIPS.kyoto);
    db.prepare('DELETE FROM expenses WHERE tripId = ?').run(DEMO_TRIPS.kyoto);
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { summary } = await json(maya.get(`/trips/${DEMO_TRIPS.kyoto}/summary`));
    expect(summary.stopCount).toBe(0);
    expect(summary.totalSpentCents).toBe(0);
    expect(summary.nextStop).toBeNull();
  });

  it('hides the summary from non-members with a 404', async () => {
    const { app } = makeTestApp();
    const priya = await loginAs(app, DEMO_USERS.priya.email);
    expect((await priya.get(`/trips/${DEMO_TRIPS.bigsur}/summary`)).status).toBe(404);
  });
});

describe('trip weather', () => {
  it('returns one mock forecast day per trip day, stable across calls', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const first = await json(maya.get(`/trips/${DEMO_TRIPS.lisbon}/weather`));
    const second = await json(maya.get(`/trips/${DEMO_TRIPS.lisbon}/weather`));
    expect(first.source).toBe('mock');
    expect(first.days).toHaveLength(5);
    expect(second).toEqual(first);
    for (const d of first.days) {
      expect(d.lowC).toBeLessThanOrEqual(d.highC);
    }
  });

  it('hides the weather from non-members with a 404', async () => {
    const { app } = makeTestApp();
    const priya = await loginAs(app, DEMO_USERS.priya.email);
    expect((await priya.get(`/trips/${DEMO_TRIPS.bigsur}/weather`)).status).toBe(404);
  });
});

describe('forecast generator', () => {
  const dates = ['2027-01-03', '2027-02-14', '2027-03-20', '2027-04-02', '2027-05-09', '2027-06-30', '2027-07-15', '2027-08-21', '2027-10-05', '2027-12-24'];

  it('is deterministic for the same destination and date', () => {
    expect(forecast('Portugal', dates)).toEqual(forecast('Portugal', dates));
    expect(forecastDay('Kyoto, Japan', '2027-10-05')).toEqual(forecastDay('Kyoto, Japan', '2027-10-05'));
  });

  it('varies by destination and date', () => {
    const a = forecast('Portugal', dates).map((d) => d.precipitationPct);
    const b = forecast('Kyoto, Japan', dates).map((d) => d.precipitationPct);
    expect(a).not.toEqual(b);
    expect(hash32('Portugal|2027-01-03')).not.toBe(hash32('Portugal|2027-01-04'));
  });

  it('follows the seasonal curve: cooler in January, warmer in July', () => {
    expect(seasonalHighC('2027-01-01')).toBeLessThan(15);
    expect(seasonalHighC('2027-07-01')).toBeGreaterThan(27);
  });

  it('keeps every field in range and matches precipitation to condition', () => {
    const ranges: Record<WeatherCondition, [number, number]> = {
      sunny: [0, 10],
      'partly-cloudy': [5, 25],
      cloudy: [15, 40],
      fog: [10, 30],
      rain: [60, 90],
      storm: [75, 95],
      snow: [70, 90],
    };
    const dayList: string[] = [];
    for (let i = 0; i < 400; i++) dayList.push(`2027-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`);
    for (const destination of ['Lisbon', 'Porto', 'Big Sur']) {
      for (const day of forecast(destination, dayList)) {
        const [min, max] = ranges[day.condition];
        expect(day.precipitationPct).toBeGreaterThanOrEqual(min);
        expect(day.precipitationPct).toBeLessThanOrEqual(max);
        expect(day.lowC).toBeLessThan(day.highC);
        expect(day.highC).toBeGreaterThanOrEqual(0);
        expect(day.highC).toBeLessThanOrEqual(35);
        // Snow only when it is cold enough.
        if (day.condition === 'snow') expect(day.highC).toBeLessThan(4);
      }
    }
  });

  it('never offers snow above 4°C', () => {
    const warm = forecast('Lisbon', ['2027-06-01', '2027-06-02', '2027-06-03', '2027-06-04', '2027-06-05']);
    expect(warm.every((d: WeatherDay) => d.condition !== 'snow')).toBe(true);
  });

  it('caps the forecast at 14 days', () => {
    expect(tripDates('2027-03-01', '2027-03-31')).toHaveLength(14);
    expect(tripDates('2027-03-01', '2027-03-05')).toEqual(['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05']);
  });
});
