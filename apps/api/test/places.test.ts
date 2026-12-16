import { beforeAll, describe, expect, it } from 'vitest';
import { generatePlaces, seedPlaces, PLACE_COUNT } from '../src/db/seed-places';
import { DEMO_USERS, json, loginAs, makeTestApp } from './helpers';

interface P {
  id: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  kind: string;
}

let ctx: Awaited<ReturnType<typeof setup>>;

async function setup() {
  const { app, db } = makeTestApp();
  seedPlaces(db);
  const maya = await loginAs(app, DEMO_USERS.maya.email);
  return { app, db, maya };
}

async function search(q: string, limit?: number): Promise<P[]> {
  const qs = new URLSearchParams({ q, ...(limit === undefined ? {} : { limit: String(limit) }) });
  return (await json(ctx.maya.get(`/places?${qs}`))).places;
}

beforeAll(async () => {
  ctx = await setup();
});

describe('place generator', () => {
  it('is deterministic and plausible', () => {
    const a = generatePlaces();
    const b = generatePlaces();
    expect(a).toHaveLength(PLACE_COUNT);
    expect(a).toEqual(b);
    expect(new Set(a.map((p) => p.id)).size).toBe(PLACE_COUNT);
    const lisbon = a.filter((p) => p.city === 'Lisbon');
    expect(lisbon.length).toBeGreaterThan(100);
    for (const p of lisbon) {
      expect(Math.abs(p.lat - 38.7223)).toBeLessThan(0.1);
      expect(Math.abs(p.lng - -9.1393)).toBeLessThan(0.1);
    }
  });

  it('re-seeding replaces rather than duplicates', () => {
    seedPlaces(ctx.db);
    const row = ctx.db.prepare('SELECT COUNT(*) AS n FROM places').get() as { n: number };
    expect(row.n).toBe(PLACE_COUNT);
  });
});

describe('GET /places', () => {
  it('requires a session', async () => {
    const res = await ctx.app.request('/api/places?q=lis');
    expect(res.status).toBe(401);
  });

  it('matches by prefix before substring, case-insensitively', async () => {
    const places = await search('LIS');
    expect(places.length).toBeGreaterThan(0);
    const prefixNames = places.filter((p) => p.name.toLowerCase().startsWith('lis'));
    // Every name-prefix match comes before anything else.
    expect(places.slice(0, prefixNames.length)).toEqual(prefixNames);
    // City matches (Lisbon) follow, then substring matches.
    const lastPrefix = prefixNames.length;
    const rest = places.slice(lastPrefix);
    const firstSubstring = rest.findIndex((p) => !p.city.toLowerCase().startsWith('lis'));
    if (firstSubstring >= 0) expect(rest.slice(0, firstSubstring).every((p) => p.city.toLowerCase().startsWith('lis'))).toBe(true);
  });

  it('finds substring matches in the name and the city', async () => {
    const places = await search('market', 50);
    expect(places.length).toBeGreaterThan(0);
    expect(places.every((p) => p.name.toLowerCase().includes('market') || p.city.toLowerCase().includes('market'))).toBe(true);
    const byCity = await search('porto', 50);
    expect(byCity.some((p) => p.city === 'Porto')).toBe(true);
  });

  it('returns the fields the stop form needs', async () => {
    const [p] = await search('lisbon', 1);
    expect(p).toMatchObject({ id: expect.stringMatching(/^plc_/), name: expect.any(String), city: expect.any(String), country: expect.any(String), lat: expect.any(Number), lng: expect.any(Number) });
    expect(['sight', 'food', 'stay', 'transport', 'activity']).toContain(p!.kind);
  });

  it('caps and validates limit', async () => {
    expect((await search('a')).length).toBe(20);
    expect((await search('a', 5)).length).toBe(5);
    expect((await search('a', 500)).length).toBe(50);
    const bad = await ctx.maya.get('/places?q=a&limit=0');
    expect(bad.status).toBe(400);
    const nan = await ctx.maya.get('/places?q=a&limit=lots');
    expect(nan.status).toBe(400);
  });

  it('never returns duplicates and treats wildcards literally', async () => {
    const places = await search('lisbon', 50);
    expect(new Set(places.map((p) => p.id)).size).toBe(places.length);
    expect(await search('%')).toEqual([]);
    expect(await search('_')).toEqual([]);
  });

  it('returns nothing for a query that matches nothing, and a browse page for an empty one', async () => {
    expect(await search('zzzzqq')).toEqual([]);
    expect((await search('', 10)).length).toBe(10);
  });
});
