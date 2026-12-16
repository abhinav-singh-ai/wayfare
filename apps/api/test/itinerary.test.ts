import { describe, expect, it } from 'vitest';
import { DEMO_TRIPS, DEMO_USERS, json, loginAs, makeTestApp } from './helpers';

interface S {
  id: string;
  dayIndex: number | null;
  position: number;
  title: string;
}

async function setup() {
  const { app } = makeTestApp();
  const maya = await loginAs(app, DEMO_USERS.maya.email);
  return { app, maya };
}

async function stops(c: Awaited<ReturnType<typeof loginAs>>, trip: string = DEMO_TRIPS.lisbon): Promise<S[]> {
  return (await json(c.get(`/trips/${trip}/stops`))).stops;
}

const inDay = (all: S[], day: number | null) => all.filter((s) => s.dayIndex === day).sort((a, b) => a.position - b.position);

describe('create stop', () => {
  it('appends to the end of the day', async () => {
    const { maya } = await setup();
    const before = inDay(await stops(maya), 1);
    const res = await maya.post(`/trips/${DEMO_TRIPS.lisbon}/stops`, { title: 'Pastel stop', kind: 'food', dayIndex: 1 });
    expect(res.status).toBe(201);
    const { stop } = await json(res);
    expect(stop.position).toBe(before.length);
    expect(stop.createdBy).toBeTruthy();
    expect(stop.kind).toBe('food');
  });

  it('creates unscheduled stops', async () => {
    const { maya } = await setup();
    const n = inDay(await stops(maya), null).length;
    const { stop } = await json(maya.post(`/trips/${DEMO_TRIPS.lisbon}/stops`, { title: 'Someday' }));
    expect(stop.dayIndex).toBeNull();
    expect(stop.position).toBe(n);
  });

  it('validates the body and the day range', async () => {
    const { maya } = await setup();
    const empty = await maya.post(`/trips/${DEMO_TRIPS.lisbon}/stops`, { title: '  ' });
    expect(empty.status).toBe(400);
    expect((await json(empty)).error.details.fields.title).toBeTruthy();
    const far = await maya.post(`/trips/${DEMO_TRIPS.lisbon}/stops`, { title: 'Too late', dayIndex: 99 });
    expect(far.status).toBe(400);
  });

  it('gives viewers 403 and non-members 404', async () => {
    const { app } = await setup();
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    expect((await sam.post(`/trips/${DEMO_TRIPS.lisbon}/stops`, { title: 'Nope' })).status).toBe(403);
    const priya = await loginAs(app, DEMO_USERS.priya.email);
    expect((await priya.post(`/trips/${DEMO_TRIPS.bigsur}/stops`, { title: 'Nope' })).status).toBe(404);
  });
});

describe('edit stop', () => {
  it('updates fields without touching the rest', async () => {
    const { maya } = await setup();
    const target = inDay(await stops(maya), 0)[0]!;
    const res = await maya.patch(`/stops/${target.id}`, { title: 'Renamed' });
    expect(res.status).toBe(200);
    const { stop } = await json(res);
    expect(stop.title).toBe('Renamed');
    expect(stop.dayIndex).toBe(0);
    expect(stop.position).toBe(target.position);
    expect(stop.kind).toBeTruthy();
  });

  it('moving to another day appends there and compacts the old day', async () => {
    const { maya } = await setup();
    const all = await stops(maya);
    const day0 = inDay(all, 0);
    const day2 = inDay(all, 2);
    const moved = day0[0]!;
    const { stop } = await json(maya.patch(`/stops/${moved.id}`, { dayIndex: 2 }));
    expect(stop.dayIndex).toBe(2);
    expect(stop.position).toBe(day2.length);
    const after = await stops(maya);
    expect(inDay(after, 0).map((s) => s.position)).toEqual(day0.slice(1).map((_, i) => i));
    expect(inDay(after, 0).map((s) => s.id)).toEqual(day0.slice(1).map((s) => s.id));
  });

  it('can unschedule a stop and rejects bad days', async () => {
    const { maya } = await setup();
    const target = inDay(await stops(maya), 0)[0]!;
    const { stop } = await json(maya.patch(`/stops/${target.id}`, { dayIndex: null }));
    expect(stop.dayIndex).toBeNull();
    expect((await maya.patch(`/stops/${target.id}`, { dayIndex: 50 })).status).toBe(400);
  });

  it('enforces roles', async () => {
    const { app, maya } = await setup();
    const target = (await stops(maya))[0]!;
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    expect((await sam.patch(`/stops/${target.id}`, { title: 'x' })).status).toBe(403);
    expect((await maya.patch('/stops/nope', { title: 'x' })).status).toBe(404);
  });
});

describe('delete stop', () => {
  it('removes it and compacts positions', async () => {
    const { maya } = await setup();
    const day0 = inDay(await stops(maya), 0);
    const res = await json(maya.del(`/stops/${day0[0]!.id}`));
    expect(res).toEqual({ ok: true });
    const after = inDay(await stops(maya), 0);
    expect(after.map((s) => s.position)).toEqual(day0.slice(1).map((_, i) => i));
  });

  it('is forbidden for viewers', async () => {
    const { app, maya } = await setup();
    const target = (await stops(maya))[0]!;
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    expect((await sam.del(`/stops/${target.id}`)).status).toBe(403);
  });
});

describe('reorder', () => {
  it('reorders within a day', async () => {
    const { maya } = await setup();
    const day0 = inDay(await stops(maya), 0);
    const reversed = [...day0].reverse();
    const res = await maya.post(`/trips/${DEMO_TRIPS.lisbon}/stops/reorder`, {
      moves: reversed.map((s, i) => ({ id: s.id, dayIndex: 0, position: i })),
    });
    expect(res.status).toBe(200);
    const after = inDay((await json(res)).stops, 0);
    expect(after.map((s) => s.id)).toEqual(reversed.map((s) => s.id));
    expect(after.map((s) => s.position)).toEqual(reversed.map((_, i) => i));
  });

  it('moves across days and into unscheduled', async () => {
    const { maya } = await setup();
    const all = await stops(maya);
    const day0 = inDay(all, 0);
    const day1 = inDay(all, 1);
    const moved = day0[0]!;
    const res = await maya.post(`/trips/${DEMO_TRIPS.lisbon}/stops/reorder`, {
      moves: [
        ...day0.slice(1).map((s, i) => ({ id: s.id, dayIndex: 0, position: i })),
        { id: moved.id, dayIndex: 1, position: 0 },
        ...day1.map((s, i) => ({ id: s.id, dayIndex: 1, position: i + 1 })),
      ],
    });
    expect(res.status).toBe(200);
    const after = (await json(res)).stops as S[];
    expect(inDay(after, 1).map((s) => s.id)).toEqual([moved.id, ...day1.map((s) => s.id)]);
    expect(inDay(after, 0).map((s) => s.id)).toEqual(day0.slice(1).map((s) => s.id));
    expect(inDay(after, 1).map((s) => s.position)).toEqual(Array.from({ length: day1.length + 1 }, (_, i) => i));

    const res2 = await maya.post(`/trips/${DEMO_TRIPS.lisbon}/stops/reorder`, { moves: [{ id: moved.id, dayIndex: null, position: 0 }] });
    const after2 = (await json(res2)).stops as S[];
    expect(inDay(after2, null)[0]!.id).toBe(moved.id);
    expect(inDay(after2, 1).map((s) => s.position)).toEqual(day1.map((_, i) => i));
  });

  it('rejects foreign ids, bad days and viewers', async () => {
    const { app, maya } = await setup();
    const kyoto = (await stops(maya, DEMO_TRIPS.kyoto))[0]!;
    const own = (await stops(maya))[0]!;
    const foreign = await maya.post(`/trips/${DEMO_TRIPS.lisbon}/stops/reorder`, { moves: [{ id: kyoto.id, dayIndex: 0, position: 0 }] });
    expect(foreign.status).toBe(400);
    expect((await maya.post(`/trips/${DEMO_TRIPS.lisbon}/stops/reorder`, { moves: [{ id: own.id, dayIndex: 77, position: 0 }] })).status).toBe(400);
    expect((await maya.post(`/trips/${DEMO_TRIPS.lisbon}/stops/reorder`, { moves: [] })).status).toBe(400);
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    expect((await sam.post(`/trips/${DEMO_TRIPS.lisbon}/stops/reorder`, { moves: [{ id: own.id, dayIndex: 0, position: 0 }] })).status).toBe(403);
    // nothing changed
    expect(inDay(await stops(maya), own.dayIndex).map((s) => s.id)).toContain(own.id);
  });
});
