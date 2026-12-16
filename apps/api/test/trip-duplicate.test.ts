import { describe, expect, it } from 'vitest';
import { DEMO_TRIPS, DEMO_USERS, json, loginAs, makeTestApp } from './helpers';

const L = DEMO_TRIPS.lisbon;

describe('duplicate trip', () => {
  it('copies the trip, stops and unchecked packing items into a new trip owned by the caller', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const original = (await json(maya.get(`/trips/${L}`))).trip;
    const stops = (await json(maya.get(`/trips/${L}/stops`))).stops;
    const packing = (await json(maya.get(`/trips/${L}/packing`))).items;
    expect(packing.some((i: { checked: boolean }) => i.checked)).toBe(true);

    const res = await maya.post(`/trips/${L}/duplicate`);
    expect(res.status).toBe(201);
    const { trip } = await json(res);
    expect(trip.id).not.toBe(L);
    expect(trip).toMatchObject({
      name: 'Lisbon & Porto (copy)',
      destination: original.destination,
      startDate: original.startDate,
      endDate: original.endDate,
      currency: original.currency,
      coverColor: original.coverColor,
      ownerId: DEMO_USERS.maya.id,
      role: 'owner',
    });
    expect(trip.members).toHaveLength(1);
    expect(trip.members[0].id).toBe(DEMO_USERS.maya.id);

    const copiedStops = (await json(maya.get(`/trips/${trip.id}/stops`))).stops;
    expect(copiedStops).toHaveLength(stops.length);
    const strip = (s: Record<string, unknown>) => ({ dayIndex: s.dayIndex, position: s.position, title: s.title, kind: s.kind, placeName: s.placeName, lat: s.lat, lng: s.lng, startTime: s.startTime, durationMin: s.durationMin, notes: s.notes, costEstimateCents: s.costEstimateCents });
    expect(copiedStops.map(strip)).toEqual(stops.map(strip));
    expect(new Set([...stops, ...copiedStops].map((s: { id: string }) => s.id)).size).toBe(stops.length * 2);
    expect(copiedStops.every((s: { tripId: string }) => s.tripId === trip.id)).toBe(true);

    const copiedItems = (await json(maya.get(`/trips/${trip.id}/packing`))).items;
    expect(copiedItems).toHaveLength(packing.length);
    expect(copiedItems.every((i: { checked: boolean }) => !i.checked)).toBe(true);
    expect(copiedItems.map((i: { label: string }) => i.label).sort()).toEqual(packing.map((i: { label: string }) => i.label).sort());
    // others' assignments become shared; the caller's stay
    for (const i of copiedItems) expect([null, DEMO_USERS.maya.id]).toContain(i.assigneeId);
  });

  it('does not copy expenses, other members or touch the original', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const before = await json(maya.get(`/trips/${L}/expenses`));
    const { trip } = await json(maya.post(`/trips/${L}/duplicate`));
    expect((await json(maya.get(`/trips/${trip.id}/expenses`))).expenses).toEqual([]);
    expect((await json(maya.get(`/trips/${L}/expenses`)))).toEqual(before);
    expect((await json(maya.get(`/trips/${L}`))).trip.members).toHaveLength(4);
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    expect((await sam.get(`/trips/${trip.id}`)).status).toBe(404);
    const { trips } = await json(maya.get('/trips'));
    expect(trips.map((t: { name: string }) => t.name)).toContain('Lisbon & Porto (copy)');
  });

  it('can be repeated and keeps long names within the 80 character limit', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const long = 'x'.repeat(80);
    await maya.patch(`/trips/${L}`, { name: long });
    const { trip } = await json(maya.post(`/trips/${L}/duplicate`));
    expect(trip.name).toHaveLength(80);
    expect(trip.name.endsWith(' (copy)')).toBe(true);
    const again = await json(maya.post(`/trips/${trip.id}/duplicate`));
    expect(again.trip.name.endsWith(' (copy)')).toBe(true);
  });

  it('is owner only', async () => {
    const { app } = makeTestApp();
    const leo = await loginAs(app, DEMO_USERS.leo.email); // editor
    const sam = await loginAs(app, DEMO_USERS.sam.email); // viewer
    const priya = await loginAs(app, DEMO_USERS.priya.email); // not on Big Sur
    expect((await leo.post(`/trips/${L}/duplicate`)).status).toBe(403);
    expect((await sam.post(`/trips/${L}/duplicate`)).status).toBe(403);
    expect((await priya.post(`/trips/${DEMO_TRIPS.bigsur}/duplicate`)).status).toBe(404);
    expect((await app.request(`/api/trips/${L}/duplicate`, { method: 'POST' })).status).toBe(401);
    const { trips } = await json(leo.get('/trips'));
    expect(trips.filter((t: { name: string }) => t.name.includes('(copy)'))).toHaveLength(0);
  });
});
