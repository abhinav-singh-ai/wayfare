import { describe, expect, it } from 'vitest';
import { DEMO_TRIPS, DEMO_USERS, json, loginAs, makeTestApp } from './helpers';

const lisbon = `/trips/${DEMO_TRIPS.lisbon}/packing`;

describe('packing list', () => {
  it('lists items in position order with checked as a boolean', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { items } = await json(maya.get(lisbon));
    expect(items.length).toBeGreaterThan(0);
    expect(items.map((i: { position: number }) => i.position)).toEqual(items.map((_: unknown, i: number) => i));
    for (const item of items) expect(typeof item.checked).toBe('boolean');
  });

  it('lets a viewer read the list but not write to it', async () => {
    const { app } = makeTestApp();
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    expect((await sam.get(lisbon)).status).toBe(200);
    const res = await sam.post(lisbon, { label: 'Sunscreen' });
    expect(res.status).toBe(403);
  });

  it('hides the trip from non-members with a 404', async () => {
    const { app } = makeTestApp();
    const priya = await loginAs(app, DEMO_USERS.priya.email);
    expect((await priya.get(`/trips/${DEMO_TRIPS.bigsur}/packing`)).status).toBe(404);
    expect((await priya.post(`/trips/${DEMO_TRIPS.bigsur}/packing`, { label: 'x' })).status).toBe(404);
  });

  it('creates an item at the end of the list with defaults', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { items } = await json(maya.get(lisbon));
    const max = Math.max(...items.map((i: { position: number }) => i.position));
    const res = await maya.post(lisbon, { label: 'Sunscreen' });
    expect(res.status).toBe(201);
    const { item } = await json(res);
    expect(item).toMatchObject({ label: 'Sunscreen', category: 'other', assigneeId: null, quantity: 1, checked: false, position: max + 1 });
  });

  it('validates new items', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    expect((await maya.post(lisbon, { label: '   ' })).status).toBe(400);
    expect((await maya.post(lisbon, { label: 'Hat', category: 'hats' })).status).toBe(400);
    expect((await maya.post(lisbon, { label: 'Hat', quantity: 0 })).status).toBe(400);
  });

  it('rejects an assignee who is not a member of the trip', async () => {
    const { app } = makeTestApp();
    // Sam is not on Kyoto in autumn.
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const res = await maya.post(`/trips/${DEMO_TRIPS.kyoto}/packing`, { label: 'Rain jacket', assigneeId: DEMO_USERS.sam.id });
    expect(res.status).toBe(400);
    const ok = await maya.post(`/trips/${DEMO_TRIPS.kyoto}/packing`, { label: 'Rain jacket', assigneeId: DEMO_USERS.leo.id });
    expect(ok.status).toBe(201);
    expect((await json(ok)).item.assigneeId).toBe(DEMO_USERS.leo.id);
  });

  it('rejects a bad assignee on PATCH too', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { items } = await json(maya.get(lisbon));
    const res = await maya.patch(`/packing/${items[0].id}`, { assigneeId: 'usr_nobody' });
    expect(res.status).toBe(400);
  });

  it('toggles checked without touching other fields', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { items } = await json(maya.get(lisbon));
    const before = items.find((i: { checked: boolean }) => !i.checked);
    const res = await maya.patch(`/packing/${before.id}`, { checked: true });
    expect(res.status).toBe(200);
    const { item } = await json(res);
    expect(item).toEqual({ ...before, checked: true });

    const undone = await json(maya.patch(`/packing/${before.id}`, { checked: false }));
    expect(undone.item).toEqual(before);
  });

  it('updates label, category, assignee and quantity', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { items } = await json(maya.get(lisbon));
    const target = items[0];
    const { item } = await json(
      maya.patch(`/packing/${target.id}`, { label: 'Plug adapter', category: 'tech', assigneeId: DEMO_USERS.leo.id, quantity: 3 }),
    );
    expect(item).toMatchObject({ label: 'Plug adapter', category: 'tech', assigneeId: DEMO_USERS.leo.id, quantity: 3, position: target.position });
    const cleared = await json(maya.patch(`/packing/${target.id}`, { assigneeId: null }));
    expect(cleared.item.assigneeId).toBeNull();
    expect(cleared.item.category).toBe('tech');
  });

  it('deletes an item', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { items } = await json(maya.get(lisbon));
    const res = await maya.del(`/packing/${items[0].id}`);
    expect(await json(res)).toEqual({ ok: true });
    const after = await json(maya.get(lisbon));
    expect(after.items.map((i: { id: string }) => i.id)).not.toContain(items[0].id);
    expect((await maya.del(`/packing/${items[0].id}`)).status).toBe(404);
  });

  it('reorders items and rejects foreign or duplicate ids', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const { items } = await json(maya.get(lisbon));
    const reversed = items.map((i: { id: string }) => i.id).reverse();
    const res = await maya.post(`${lisbon}/reorder`, { ids: reversed });
    expect(res.status).toBe(200);
    const { items: reordered } = await json(res);
    expect(reordered.map((i: { id: string }) => i.id)).toEqual(reversed);
    expect(reordered.map((i: { position: number }) => i.position)).toEqual(reordered.map((_: unknown, i: number) => i));

    const kyotoItem = await json(maya.post(`/trips/${DEMO_TRIPS.kyoto}/packing`, { label: 'Umbrella' }));
    const foreign = await maya.post(`${lisbon}/reorder`, { ids: [...reversed, kyotoItem.item.id] });
    expect(foreign.status).toBe(400);
    const dupe = await maya.post(`${lisbon}/reorder`, { ids: [reversed[0], reversed[0]] });
    expect(dupe.status).toBe(400);
  });

  it('does not let viewers change anything', async () => {
    const { app } = makeTestApp();
    const maya = await loginAs(app, DEMO_USERS.maya.email);
    const sam = await loginAs(app, DEMO_USERS.sam.email);
    const { items } = await json(maya.get(lisbon));
    const id = items[0].id;
    const ids = items.map((i: { id: string }) => i.id);
    expect((await sam.patch(`/packing/${id}`, { checked: true })).status).toBe(403);
    expect((await sam.del(`/packing/${id}`)).status).toBe(403);
    expect((await sam.post(`${lisbon}/reorder`, { ids })).status).toBe(403);
    const after = await json(maya.get(lisbon));
    expect(after.items[0].checked).toBe(items[0].checked);
  });

  describe('viewers ticking their own items', () => {
    async function setup() {
      const { app } = makeTestApp();
      const maya = await loginAs(app, DEMO_USERS.maya.email);
      const sam = await loginAs(app, DEMO_USERS.sam.email);
      const { items } = await json(maya.get(lisbon));
      const own = items.find((i: { assigneeId: string | null }) => i.assigneeId === DEMO_USERS.sam.id);
      const other = items.find((i: { assigneeId: string | null }) => i.assigneeId !== DEMO_USERS.sam.id);
      return { maya, sam, own, other };
    }

    it('lets a viewer tick an item assigned to them', async () => {
      const { sam, own } = await setup();
      const res = await sam.patch(`/packing/${own.id}`, { checked: !own.checked });
      expect(res.status).toBe(200);
      expect((await json(res)).item.checked).toBe(!own.checked);
    });

    it("does not let a viewer tick someone else's item", async () => {
      const { maya, sam, other } = await setup();
      expect((await sam.patch(`/packing/${other.id}`, { checked: !other.checked })).status).toBe(403);
      const after = await json(maya.get(lisbon));
      expect(after.items.find((i: { id: string }) => i.id === other.id).checked).toBe(other.checked);
    });

    it('does not let a viewer edit anything else on their own item', async () => {
      const { maya, sam, own } = await setup();
      expect((await sam.patch(`/packing/${own.id}`, { label: 'Renamed' })).status).toBe(403);
      expect((await sam.patch(`/packing/${own.id}`, { checked: true, quantity: 5 })).status).toBe(403);
      expect((await sam.patch(`/packing/${own.id}`, { assigneeId: null })).status).toBe(403);
      const after = await json(maya.get(lisbon));
      const item = after.items.find((i: { id: string }) => i.id === own.id);
      expect(item.label).toBe(own.label);
      expect(item.checked).toBe(own.checked);
    });
  });
});
