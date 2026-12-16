import { describe, expect, it } from 'vitest';
import { DEMO_TRIPS, DEMO_USERS, json, loginAs, makeTestApp } from './helpers';

async function setup() {
  const { app, db } = makeTestApp();
  const maya = await loginAs(app, DEMO_USERS.maya.email); // owns Lisbon & Porto
  const leo = await loginAs(app, DEMO_USERS.leo.email); // editor on Lisbon & Porto
  const priya = await loginAs(app, DEMO_USERS.priya.email);
  return { app, db, maya, leo, priya };
}

type Client = Awaited<ReturnType<typeof loginAs>>;
const stopsOf = async (c: Client, tripId: string) => (await json(c.get(`/trips/${tripId}/stops`))).stops as Record<string, unknown>[];

describe('save as template', () => {
  it('lets the owner save a trip with all its stops', async () => {
    const { maya } = await setup();
    const res = await maya.post(`/trips/${DEMO_TRIPS.lisbon}/save-as-template`);
    expect(res.status).toBe(201);
    const { template } = await json(res);
    const stops = await stopsOf(maya, DEMO_TRIPS.lisbon);
    expect(template).toMatchObject({ name: 'Lisbon & Porto', stopCount: stops.length, currency: 'EUR' });
    expect(template.id).toMatch(/^tpl_/);
    expect(template.dayCount).toBeGreaterThan(0);
    expect(template.ownerId).toBeUndefined();
  });

  it('accepts a custom name and validates it', async () => {
    const { maya } = await setup();
    const ok = await json(maya.post(`/trips/${DEMO_TRIPS.lisbon}/save-as-template`, { name: '  Weekend in Portugal ' }));
    expect(ok.template.name).toBe('Weekend in Portugal');
    const bad = await maya.post(`/trips/${DEMO_TRIPS.lisbon}/save-as-template`, { name: '   ' });
    expect(bad.status).toBe(400);
  });

  it('is owner only', async () => {
    const { leo, priya } = await setup();
    expect((await leo.post(`/trips/${DEMO_TRIPS.lisbon}/save-as-template`)).status).toBe(403); // editor
    expect((await priya.post(`/trips/${DEMO_TRIPS.kyoto}/save-as-template`)).status).toBe(403); // viewer
  });

  it('hides trips from non-members and needs a session', async () => {
    const { app, maya } = await setup();
    expect((await maya.post('/trips/trp_nope/save-as-template')).status).toBe(404);
    const anon = await app.request(`/api/trips/${DEMO_TRIPS.lisbon}/save-as-template`, { method: 'POST' });
    expect(anon.status).toBe(401);
  });
});

describe('list templates', () => {
  it('returns only my templates, newest first', async () => {
    const { maya, leo } = await setup();
    expect((await json(maya.get('/templates'))).templates).toEqual([]);
    const a = (await json(maya.post(`/trips/${DEMO_TRIPS.lisbon}/save-as-template`, { name: 'First' }))).template;
    await new Promise((r) => setTimeout(r, 5));
    const b = (await json(maya.post(`/trips/${DEMO_TRIPS.lisbon}/save-as-template`, { name: 'Second' }))).template;
    expect((await json(maya.get('/templates'))).templates.map((t: { id: string }) => t.id)).toEqual([b.id, a.id]);
    expect((await json(leo.get('/templates'))).templates).toEqual([]);
  });
});

describe('use a template', () => {
  it('creates a new trip with the stops, days kept and dates following the start date', async () => {
    const { maya } = await setup();
    const { template } = await json(maya.post(`/trips/${DEMO_TRIPS.lisbon}/save-as-template`));
    const res = await maya.post(`/templates/${template.id}/use`, { startDate: '2027-05-10' });
    expect(res.status).toBe(201);
    const { trip, stopCount } = await json(res);
    expect(trip).toMatchObject({ name: 'Lisbon & Porto', startDate: '2027-05-10', role: 'owner', ownerId: DEMO_USERS.maya.id });
    expect(trip.id).not.toBe(DEMO_TRIPS.lisbon);
    expect(trip.members).toHaveLength(1);
    // End date = start + dayCount - 1.
    const days = Math.round((Date.parse(trip.endDate) - Date.parse(trip.startDate)) / 86_400_000) + 1;
    expect(days).toBe(template.dayCount);

    const original = await stopsOf(maya, DEMO_TRIPS.lisbon);
    const copied = await stopsOf(maya, trip.id);
    expect(stopCount).toBe(original.length);
    const shape = (s: Record<string, unknown>) => ({ dayIndex: s.dayIndex, position: s.position, title: s.title, kind: s.kind, placeName: s.placeName, lat: s.lat, lng: s.lng, startTime: s.startTime, durationMin: s.durationMin, notes: s.notes, costEstimateCents: s.costEstimateCents });
    expect(copied.map(shape)).toEqual(original.map(shape));
    expect(new Set(copied.map((s) => s.id)).size).toBe(copied.length);
    expect(copied.every((s) => s.tripId === trip.id && s.createdBy === DEMO_USERS.maya.id)).toBe(true);
    // The new trip shows up in my list and the original is untouched.
    const mine = (await json(maya.get('/trips'))).trips.map((t: { id: string }) => t.id);
    expect(mine).toContain(trip.id);
    expect(await stopsOf(maya, DEMO_TRIPS.lisbon)).toHaveLength(original.length);
  });

  it('lets you override the name, destination, currency and cover', async () => {
    const { maya } = await setup();
    const { template } = await json(maya.post(`/trips/${DEMO_TRIPS.lisbon}/save-as-template`));
    const { trip } = await json(maya.post(`/templates/${template.id}/use`, { startDate: '2027-01-02', name: 'Round two', destination: 'Algarve', currency: 'USD', coverColor: '#2F6B4F' }));
    expect(trip).toMatchObject({ name: 'Round two', destination: 'Algarve', currency: 'USD', coverColor: '#2F6B4F' });
  });

  it('keeps templates private', async () => {
    const { maya, leo } = await setup();
    const { template } = await json(maya.post(`/trips/${DEMO_TRIPS.lisbon}/save-as-template`));
    // Leo is on the source trip but the template is Maya's alone.
    expect((await leo.post(`/templates/${template.id}/use`, { startDate: '2027-05-10' })).status).toBe(404);
    expect((await leo.post('/templates/tpl_missing/use', { startDate: '2027-05-10' })).status).toBe(404);
  });

  it('validates the start date', async () => {
    const { maya } = await setup();
    const { template } = await json(maya.post(`/trips/${DEMO_TRIPS.lisbon}/save-as-template`));
    expect((await maya.post(`/templates/${template.id}/use`, {})).status).toBe(400);
    expect((await maya.post(`/templates/${template.id}/use`, { startDate: 'next friday' })).status).toBe(400);
  });

  it('still works after the source trip is deleted', async () => {
    const { maya, db } = await setup();
    const { template } = await json(maya.post(`/trips/${DEMO_TRIPS.lisbon}/save-as-template`));
    expect((await maya.del(`/trips/${DEMO_TRIPS.lisbon}`)).status).toBeLessThan(300);
    const left = db.prepare('SELECT COUNT(*) AS n FROM templateStops WHERE templateId = ?').get(template.id) as { n: number };
    expect(left.n).toBe(template.stopCount);
    const res = await maya.post(`/templates/${template.id}/use`, { startDate: '2027-05-10' });
    expect(res.status).toBe(201);
    expect((await json(res)).stopCount).toBe(template.stopCount);
  });
});
