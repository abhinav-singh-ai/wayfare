import { Hono } from 'hono';
import { createPackingItemSchema, packingCategorySchema, reorderPackingSchema, type PackingItem } from '@wayfare/shared';
import { z } from 'zod';
import { newId, nowIso, tx, type Db } from '../db';
import type { AppEnv } from '../env';
import { badRequest, forbidden, notFound, parseBody } from '../lib/http';
import { getRole, requireRoleForChild, requireTripRole } from '../lib/permissions';

// Owner: Packing feature. Mounted under /api in app.ts.
// GET/POST /trips/:tripId/packing, PATCH/DELETE /packing/:id, POST /trips/:tripId/packing/reorder.

const ITEM_COLUMNS = 'id, tripId, label, category, assigneeId, quantity, checked, position, createdAt';

interface PackingRow extends Omit<PackingItem, 'checked'> {
  checked: number;
}

function toItem(row: PackingRow): PackingItem {
  return { ...row, checked: row.checked === 1 };
}

function listItems(db: Db, tripId: string): PackingItem[] {
  const rows = db.prepare(`SELECT ${ITEM_COLUMNS} FROM packingItems WHERE tripId = ? ORDER BY position, createdAt`).all(tripId) as unknown as PackingRow[];
  return rows.map(toItem);
}

function getItem(db: Db, id: string): PackingItem | undefined {
  const row = db.prepare(`SELECT ${ITEM_COLUMNS} FROM packingItems WHERE id = ?`).get(id) as unknown as PackingRow | undefined;
  return row ? toItem(row) : undefined;
}

/** assigneeId must be null (shared) or a member of this trip. */
function assertAssignee(db: Db, tripId: string, assigneeId: string | null | undefined): void {
  if (assigneeId === null || assigneeId === undefined) return;
  if (!getRole(db, tripId, assigneeId)) {
    throw badRequest('Assignee must be a member of this trip', { fields: { assigneeId: 'Assignee must be a member of this trip' } });
  }
}

// Partial update. Written out by hand: .partial() on the create schema would fill in defaults
// (category 'other', quantity 1, assigneeId null) for fields the client did not send.
const patchSchema = z.object({
  label: z.string().trim().min(1, 'What needs packing?').max(80).optional(),
  category: packingCategorySchema.optional(),
  assigneeId: z.string().nullable().optional(),
  quantity: z.number().int().min(1).max(99).optional(),
  checked: z.boolean().optional(),
});

export function packingRoutes(db: Db) {
  const r = new Hono<AppEnv>();

  r.get('/trips/:tripId/packing', (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'viewer');
    return c.json({ items: listItems(db, trip.id) });
  });

  r.post('/trips/:tripId/packing', async (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'editor');
    const input = await parseBody(c, createPackingItemSchema);
    assertAssignee(db, trip.id, input.assigneeId);
    const id = newId('pck');
    tx(db, () => {
      const { next } = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM packingItems WHERE tripId = ?').get(trip.id) as {
        next: number;
      };
      db.prepare(
        'INSERT INTO packingItems (id, tripId, label, category, assigneeId, quantity, checked, position, createdAt) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)',
      ).run(id, trip.id, input.label, input.category, input.assigneeId, input.quantity, next, nowIso());
    });
    return c.json({ item: getItem(db, id) }, 201);
  });

  r.patch('/packing/:id', async (c) => {
    const id = c.req.param('id');
    const { trip, role } = requireRoleForChild(db, c, 'packingItems', id, 'viewer');
    const input = await parseBody(c, patchSchema);
    if (role === 'viewer') {
      // Viewers may only tick off (or untick) items assigned to them, and change nothing else.
      const sent = Object.keys(input).filter((k) => input[k as keyof typeof input] !== undefined);
      if (sent.length === 0 || sent.some((k) => k !== 'checked')) throw forbidden('Viewers can only tick off their own items');
      if (getItem(db, id)?.assigneeId !== c.get('user').id) throw forbidden('Viewers can only tick off items assigned to them');
    }
    assertAssignee(db, trip.id, input.assigneeId);

    // Column names come from this fixed map, never from the request.
    const columns: Record<keyof typeof input, [column: string, value: (v: unknown) => unknown]> = {
      label: ['label', (v) => v],
      category: ['category', (v) => v],
      assigneeId: ['assigneeId', (v) => v],
      quantity: ['quantity', (v) => v],
      checked: ['checked', (v) => (v ? 1 : 0)],
    };
    const sets: string[] = [];
    const values: unknown[] = [];
    for (const key of Object.keys(input) as (keyof typeof input)[]) {
      const value = input[key];
      if (value === undefined) continue;
      const [column, convert] = columns[key];
      sets.push(`${column} = ?`);
      values.push(convert(value));
    }
    if (sets.length > 0) {
      db.prepare(`UPDATE packingItems SET ${sets.join(', ')} WHERE id = ?`).run(...(values as (string | number | null)[]), id);
    }
    const item = getItem(db, id);
    if (!item) throw notFound('Packing item not found');
    return c.json({ item });
  });

  r.delete('/packing/:id', (c) => {
    requireRoleForChild(db, c, 'packingItems', c.req.param('id'), 'editor');
    db.prepare('DELETE FROM packingItems WHERE id = ?').run(c.req.param('id'));
    return c.json({ ok: true as const });
  });

  r.post('/trips/:tripId/packing/reorder', async (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'editor');
    const { ids } = await parseBody(c, reorderPackingSchema);
    if (new Set(ids).size !== ids.length) throw badRequest('Each item may appear only once', { fields: { ids: 'Duplicate ids' } });
    const own = new Set(
      (db.prepare('SELECT id FROM packingItems WHERE tripId = ?').all(trip.id) as { id: string }[]).map((row) => row.id),
    );
    if (!ids.every((id) => own.has(id))) throw badRequest('Every id must be a packing item on this trip', { fields: { ids: 'Unknown item id' } });
    tx(db, () => {
      const update = db.prepare('UPDATE packingItems SET position = ? WHERE id = ?');
      ids.forEach((id, index) => update.run(index, id));
    });
    return c.json({ items: listItems(db, trip.id) });
  });

  return r;
}
