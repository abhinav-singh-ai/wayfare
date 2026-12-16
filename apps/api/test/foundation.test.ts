import { describe, expect, it } from 'vitest';
import { DEMO_TRIPS, DEMO_USERS, json, loginAs, makeTestApp } from './helpers';

describe('auth', () => {
  it('rejects bad passwords and unauthenticated requests', async () => {
    const { app } = makeTestApp();
    const bad = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: DEMO_USERS.maya.email, password: 'nope' }),
    });
    expect(bad.status).toBe(401);
    expect((await app.request('/api/trips')).status).toBe(401);
  });

  it('logs in and returns the current user', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const me = await json(maya.get('/auth/me'));
    expect(me.user.name).toBe('Maya Chen');
  });
});

describe('trips', () => {
  it('lists only trips the user belongs to, upcoming first', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { trips } = await json(maya.get('/trips'));
    expect(trips.map((t: { id: string }) => t.id)).toEqual([DEMO_TRIPS.lisbon, DEMO_TRIPS.kyoto, DEMO_TRIPS.bigsur]);
    const priya = await loginAs(app, DEMO_USERS.priya.email);
    const priyaTrips = (await json(priya.get('/trips'))).trips;
    expect(priyaTrips).toHaveLength(2);
  });

  it('creates a trip with the creator as owner', async () => {
    const { app } = makeTestApp();
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    const res = await sam.post('/trips', { name: 'Iceland', destination: 'Reykjavík', startDate: '2027-02-01', endDate: '2027-02-06', currency: 'EUR' });
    expect(res.status).toBe(201);
    const { trip } = await json(res);
    expect(trip.role).toBe('owner');
    expect(trip.members).toHaveLength(1);
  });

  it('validates trip dates', async () => {
    const { app } = makeTestApp();
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    const res = await sam.post('/trips', { name: 'Oops', destination: 'X', startDate: '2027-02-06', endDate: '2027-02-01', currency: 'EUR' });
    expect(res.status).toBe(400);
  });

  it('hides trips from non-members with a 404', async () => {
    const { app } = makeTestApp();
    const priya = await loginAs(app, DEMO_USERS.priya.email);
    expect((await priya.get(`/trips/${DEMO_TRIPS.bigsur}`)).status).toBe(404);
  });

  it('lists stops ordered by day, unscheduled last', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { stops } = await json(maya.get(`/trips/${DEMO_TRIPS.lisbon}/stops`));
    expect(stops).toHaveLength(19);
    expect(stops[0].dayIndex).toBe(0);
    expect(stops.at(-1).dayIndex).toBeNull();
  });
});
