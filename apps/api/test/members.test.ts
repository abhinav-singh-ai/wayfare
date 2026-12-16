import { describe, expect, it } from 'vitest';
import { DEMO_TRIPS, DEMO_USERS, json, loginAs, makeTestApp } from './helpers';

const L = DEMO_TRIPS.lisbon;

async function signup(app: ReturnType<typeof makeTestApp>['app'], email: string, name = 'New Person') {
  const res = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, name, password: 'wayfare-new-1' }),
  });
  expect(res.status).toBeLessThan(300);
  return loginAs(app, email, 'wayfare-new-1');
}

describe('members', () => {
  it('lists members for any member, owner first', async () => {
    const { app } = makeTestApp();
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    const { members } = await json(sam.get(`/trips/${L}/members`));
    expect(members).toHaveLength(4);
    expect(members[0].name).toBe('Maya Chen');
    expect(members[0].role).toBe('owner');
  });

  it('404s for non-members', async () => {
    const { app } = makeTestApp();
    const priya = await loginAs(app, DEMO_USERS.priya.email);
    expect((await priya.get(`/trips/${DEMO_TRIPS.bigsur}/members`)).status).toBe(404);
  });

  it('lets the owner change a role; editors cannot; owner role is fixed', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const leo = await loginAs(app, DEMO_USERS.leo.email);
    const ok = await maya.patch(`/trips/${L}/members/${DEMO_USERS.sam.id}`, { role: 'editor' });
    expect(ok.status).toBe(200);
    expect((await json(ok)).member.role).toBe('editor');
    expect((await leo.patch(`/trips/${L}/members/${DEMO_USERS.sam.id}`, { role: 'viewer' })).status).toBe(403);
    expect((await maya.patch(`/trips/${L}/members/${DEMO_USERS.maya.id}`, { role: 'viewer' })).status).toBe(400);
    expect((await maya.patch(`/trips/${L}/members/${DEMO_USERS.sam.id}`, { role: 'owner' })).status).toBe(400);
    expect((await maya.patch(`/trips/${L}/members/nobody`, { role: 'viewer' })).status).toBe(404);
  });

  it('owner removes a member; members can leave; others get 403; owner cannot leave', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const leo = await loginAs(app, DEMO_USERS.leo.email);
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    expect((await leo.del(`/trips/${L}/members/${DEMO_USERS.priya.id}`)).status).toBe(403);
    expect((await sam.del(`/trips/${L}/members/${DEMO_USERS.leo.id}`)).status).toBe(403);
    expect((await maya.del(`/trips/${L}/members/${DEMO_USERS.maya.id}`)).status).toBe(400);
    expect((await leo.del(`/trips/${L}/members/${DEMO_USERS.maya.id}`)).status).toBe(400);
    expect((await maya.del(`/trips/${L}/members/${DEMO_USERS.priya.id}`)).status).toBe(200);
    expect((await sam.del(`/trips/${L}/members/${DEMO_USERS.sam.id}`)).status).toBe(200);
    expect((await sam.get(`/trips/${L}`)).status).toBe(404);
    const { members } = await json(maya.get(`/trips/${L}/members`));
    expect(members.map((m: { name: string }) => m.name)).toEqual(['Maya Chen', 'Leo Okafor']);
  });
});

describe('invites', () => {
  it('lists pending invites for the owner only', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const leo = await loginAs(app, DEMO_USERS.leo.email);
    const { invites } = await json(maya.get(`/trips/${L}/invites`));
    expect(invites.map((i: { email: string }) => i.email)).toContain('jules@wayfare.dev');
    expect((await leo.get(`/trips/${L}/invites`)).status).toBe(403);
  });

  it('creates an invite with a token and rejects duplicates with 409', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const leo = await loginAs(app, DEMO_USERS.leo.email);
    const res = await maya.post(`/trips/${L}/invites`, { email: 'New@Example.com', role: 'viewer' });
    expect(res.status).toBe(201);
    const { invite } = await json(res);
    expect(invite.email).toBe('new@example.com');
    expect(invite.token.length).toBeGreaterThan(10);
    expect((await maya.post(`/trips/${L}/invites`, { email: 'new@example.com' })).status).toBe(409); // pending
    expect((await maya.post(`/trips/${L}/invites`, { email: DEMO_USERS.leo.email })).status).toBe(409); // member
    expect((await maya.post(`/trips/${L}/invites`, { email: 'nope' })).status).toBe(400);
    expect((await leo.post(`/trips/${L}/invites`, { email: 'x@example.com' })).status).toBe(403);
    const { invites } = await json(maya.get(`/trips/${L}/invites`));
    expect(invites[0].id).toBe(invite.id); // newest first
  });

  it('revokes an invite (owner only)', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const leo = await loginAs(app, DEMO_USERS.leo.email);
    const { invites } = await json(maya.get(`/trips/${L}/invites`));
    const id = invites[0].id;
    expect((await leo.del(`/invites/${id}`)).status).toBe(403);
    expect((await maya.del(`/invites/${id}`)).status).toBe(200);
    expect((await maya.del(`/invites/${id}`)).status).toBe(404);
  });

  it('previews an invite and 404s on unknown tokens', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { invites } = await json(maya.get(`/trips/${L}/invites`));
    const newbie = await signup(app, 'newbie@example.com');
    const preview = await json(newbie.get(`/invites/${invites[0].token}`));
    expect(preview.trip.id).toBe(L);
    expect(preview.invitedBy.name).toBe('Maya Chen');
    expect(preview.role).toBe('viewer');
    expect(preview.acceptedAt).toBeNull();
    expect((await newbie.get('/invites/nope')).status).toBe(404);
  });

  it('accepts as a new signup, joins with the role, and a second accept is 410', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { invites } = await json(maya.get(`/trips/${L}/invites`));
    const { token } = invites[0];
    const newbie = await signup(app, 'jules@wayfare.dev', 'Jules Martin');
    const res = await newbie.post(`/invites/${token}/accept`);
    expect(res.status).toBe(200);
    expect((await json(res)).tripId).toBe(L);
    const { members } = await json(maya.get(`/trips/${L}/members`));
    expect(members).toHaveLength(5);
    expect(members.find((m: { name: string }) => m.name === 'Jules Martin').role).toBe('viewer');
    expect((await json(maya.get(`/trips/${L}/invites`))).invites).toHaveLength(0);
    const again = await newbie.post(`/invites/${token}/accept`);
    expect(again.status).toBe(410);
    const other = await signup(app, 'other@example.com');
    expect((await other.post(`/invites/${token}/accept`)).status).toBe(410);
  });

  it('does not duplicate an existing member who uses an invite link', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const leo = await loginAs(app, DEMO_USERS.leo.email);
    const { invites } = await json(maya.get(`/trips/${L}/invites`));
    const res = await leo.post(`/invites/${invites[0].token}/accept`);
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ tripId: L, alreadyMember: true });
    const { members } = await json(maya.get(`/trips/${L}/members`));
    expect(members).toHaveLength(4);
    expect(members.find((m: { name: string }) => m.name === 'Leo Okafor').role).toBe('editor');
  });
});

describe('trip settings', () => {
  it('updates fields and returns the trip', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const res = await maya.patch(`/trips/${L}`, { name: 'Lisbon, renamed', coverColor: '#2F6B4F' });
    expect(res.status).toBe(200);
    const { trip } = await json(res);
    expect(trip.name).toBe('Lisbon, renamed');
    expect(trip.coverColor).toBe('#2F6B4F');
    expect(trip.members).toHaveLength(4);
    expect(trip.role).toBe('owner');
  });

  it('rejects merged dates where end is before start, and non-owners', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const leo = await loginAs(app, DEMO_USERS.leo.email);
    const trip = (await json(maya.get(`/trips/${L}`))).trip;
    expect((await maya.patch(`/trips/${L}`, { endDate: '2000-01-01' })).status).toBe(400);
    expect((await maya.patch(`/trips/${L}`, { startDate: '2099-01-01' })).status).toBe(400);
    expect((await maya.patch(`/trips/${L}`, { name: '' })).status).toBe(400);
    expect((await leo.patch(`/trips/${L}`, { name: 'Hijack' })).status).toBe(403);
    expect((await json(maya.get(`/trips/${L}`))).trip.name).toBe(trip.name);
  });

  it('moves stops on removed days to the end of Unscheduled when the trip shrinks', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const before = (await json(maya.get(`/trips/${L}/stops`))).stops as { id: string; dayIndex: number | null; position: number }[];
    const trip = (await json(maya.get(`/trips/${L}`))).trip;
    const removed = before.filter((s) => s.dayIndex !== null && s.dayIndex >= 3);
    const kept = before.filter((s) => s.dayIndex !== null && s.dayIndex < 3);
    const unscheduledBefore = before.filter((s) => s.dayIndex === null);
    expect(removed.length).toBeGreaterThan(0);
    const endDate = new Date(Date.parse(trip.startDate) + 2 * 86_400_000).toISOString().slice(0, 10); // 3 days
    const res = await maya.patch(`/trips/${L}`, { endDate });
    expect(res.status).toBe(200);
    const after = (await json(maya.get(`/trips/${L}/stops`))).stops as typeof before;
    expect(after).toHaveLength(before.length);
    expect(after.filter((s) => s.dayIndex !== null)).toHaveLength(kept.length);
    const unscheduled = after.filter((s) => s.dayIndex === null);
    expect(unscheduled).toHaveLength(unscheduledBefore.length + removed.length);
    const maxBefore = Math.max(-1, ...unscheduledBefore.map((s) => s.position));
    for (const s of removed) expect(after.find((a) => a.id === s.id)!.position).toBeGreaterThan(maxBefore);
    expect(new Set(unscheduled.map((s) => s.position)).size).toBe(unscheduled.length);
  });

  it('deletes a trip (owner only) and cascades', async () => {
    const { app, db } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const leo = await loginAs(app, DEMO_USERS.leo.email);
    expect((await leo.del(`/trips/${L}`)).status).toBe(403);
    const res = await maya.del(`/trips/${L}`);
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ ok: true });
    expect((await maya.get(`/trips/${L}`)).status).toBe(404);
    const left = db.prepare('SELECT COUNT(*) AS n FROM stops WHERE tripId = ?').get(L) as { n: number };
    expect(left.n).toBe(0);
  });
});
