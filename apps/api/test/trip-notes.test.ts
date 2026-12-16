import { describe, expect, it } from 'vitest';
import { DEMO_TRIPS, DEMO_USERS, json, loginAs, makeTestApp } from './helpers';

const L = DEMO_TRIPS.lisbon;

describe('trip notes', () => {
  it('starts empty and is included in the trip and the trip list', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    expect((await json(maya.get(`/trips/${L}`))).trip.notes).toBe('');
    const { trips } = await json(maya.get('/trips'));
    expect(trips.every((t: { notes: unknown }) => t.notes === '')).toBe(true);
  });

  it('lets the owner save notes and returns them everywhere', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const res = await maya.patch(`/trips/${L}`, { notes: 'Door code 4821\nBring a power adapter' });
    expect(res.status).toBe(200);
    expect((await json(res)).trip.notes).toBe('Door code 4821\nBring a power adapter');
    expect((await json(maya.get(`/trips/${L}`))).trip.notes).toBe('Door code 4821\nBring a power adapter');
    const listed = (await json(maya.get('/trips'))).trips.find((t: { id: string }) => t.id === L);
    expect(listed.notes).toBe('Door code 4821\nBring a power adapter');
    // other fields untouched
    expect(listed.name).toBe('Lisbon & Porto');
  });

  it('lets an editor change the notes but nothing else', async () => {
    const { app } = makeTestApp();
    const leo = await loginAs(app, DEMO_USERS.leo.email);
    const res = await leo.patch(`/trips/${L}`, { notes: 'Booked the 9am tram' });
    expect(res.status).toBe(200);
    const { trip } = await json(res);
    expect(trip.notes).toBe('Booked the 9am tram');
    expect(trip.role).toBe('editor');
    expect((await leo.patch(`/trips/${L}`, { notes: 'x', name: 'Hijack' })).status).toBe(403);
    expect((await json(leo.get(`/trips/${L}`))).trip.name).toBe('Lisbon & Porto');
  });

  it('keeps viewers and outsiders out', async () => {
    const { app } = makeTestApp();
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    expect((await sam.patch(`/trips/${L}`, { notes: 'nope' })).status).toBe(403);
    expect((await json(sam.get(`/trips/${L}`))).trip.notes).toBe('');
    expect((await sam.patch('/trips/trp_nope', { notes: 'nope' })).status).toBe(404);
  });

  it('accepts exactly 2000 characters, rejects more, and allows clearing', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    expect((await maya.patch(`/trips/${L}`, { notes: 'a'.repeat(2000) })).status).toBe(200);
    const tooLong = await maya.patch(`/trips/${L}`, { notes: 'a'.repeat(2001) });
    expect(tooLong.status).toBe(400);
    expect((await json(tooLong)).error.details.fields.notes).toMatch(/2000/);
    const cleared = await maya.patch(`/trips/${L}`, { notes: '' });
    expect((await json(cleared)).trip.notes).toBe('');
  });

  it('keeps notes when other settings change', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    await maya.patch(`/trips/${L}`, { notes: 'Keep me' });
    const res = await maya.patch(`/trips/${L}`, { name: 'Lisbon, renamed' });
    expect((await json(res)).trip.notes).toBe('Keep me');
  });
});
