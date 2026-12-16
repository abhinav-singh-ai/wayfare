import { Hono } from 'hono';
import { createStopSchema, reorderStopsSchema, tripLength, updateStopSchema, type Stop, type Trip } from '@wayfare/shared';
import type { Db } from '../db';
import { newId, nowIso, tx } from '../db';
import type { AppEnv } from '../env';
import { currentUser } from '../lib/auth';
import { badRequest, notFound, parseBody } from '../lib/http';
import { requireRoleForChild, requireTripRole } from '../lib/permissions';

// Owner: Itinerary feature.

export const STOP_COLUMNS =
  'id, tripId, dayIndex, position, title, kind, placeName, lat, lng, startTime, durationMin, notes, costEstimateCents, createdBy, createdAt';

export function listStops(db: Db, tripId: string): Stop[] {
  const rows = db
    .prepare(`SELECT ${STOP_COLUMNS} FROM stops WHERE tripId = ? ORDER BY dayIndex IS NULL, dayIndex, position`)
    .all(tripId) as unknown as Stop[];
  return rows.map((r) => ({ ...r }));
}

function getStop(db: Db, id: string): Stop {
  const row = db.prepare(`SELECT ${STOP_COLUMNS} FROM stops WHERE id = ?`).get(id) as Stop | undefined;
  if (!row) throw notFound('Stop not found');
  return { ...row };
}

function assertDayIndex(trip: Trip, dayIndex: number | null | undefined): void {
  if (dayIndex === null || dayIndex === undefined) return;
  const days = tripLength(trip.startDate, trip.endDate);
  if (dayIndex >= days) throw badRequest(`This trip only has ${days} day${days === 1 ? '' : 's'}`, { fields: { dayIndex: `Choose a day from 1 to ${days}` } });
}

/** Number of stops in a day (null = unscheduled). */
function countInDay(db: Db, tripId: string, dayIndex: number | null): number {
  const row = (
    dayIndex === null
      ? db.prepare('SELECT COUNT(*) AS n FROM stops WHERE tripId = ? AND dayIndex IS NULL').get(tripId)
      : db.prepare('SELECT COUNT(*) AS n FROM stops WHERE tripId = ? AND dayIndex = ?').get(tripId, dayIndex)
  ) as { n: number };
  return row.n;
}

/** Rewrite positions in a day to 0..n-1, keeping the current order. */
function compactDay(db: Db, tripId: string, dayIndex: number | null): void {
  const rows = (
    dayIndex === null
      ? db.prepare('SELECT id FROM stops WHERE tripId = ? AND dayIndex IS NULL ORDER BY position, createdAt, id').all(tripId)
      : db.prepare('SELECT id FROM stops WHERE tripId = ? AND dayIndex = ? ORDER BY position, createdAt, id').all(tripId, dayIndex)
  ) as { id: string }[];
  const upd = db.prepare('UPDATE stops SET position = ? WHERE id = ?');
  rows.forEach((r, i) => upd.run(i, r.id));
}

const EDITABLE = ['title', 'kind', 'placeName', 'lat', 'lng', 'startTime', 'durationMin', 'notes', 'costEstimateCents'] as const;

export function itineraryRoutes(db: Db) {
  const r = new Hono<AppEnv>();

  r.get('/trips/:tripId/stops', (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'viewer');
    return c.json({ stops: listStops(db, trip.id) });
  });

  r.post('/trips/:tripId/stops', async (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'editor');
    const body = await parseBody(c, createStopSchema);
    assertDayIndex(trip, body.dayIndex);
    const id = newId('stp');
    tx(db, () => {
      const position = countInDay(db, trip.id, body.dayIndex);
      db.prepare(
        `INSERT INTO stops (id, tripId, dayIndex, position, title, kind, placeName, lat, lng, startTime, durationMin, notes, costEstimateCents, createdBy, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id, trip.id, body.dayIndex, position, body.title, body.kind, body.placeName, body.lat, body.lng,
        body.startTime, body.durationMin, body.notes, body.costEstimateCents, currentUser(c).id, nowIso(),
      );
    });
    return c.json({ stop: getStop(db, id) }, 201);
  });

  r.patch('/stops/:stopId', async (c) => {
    const stopId = c.req.param('stopId');
    const { trip } = requireRoleForChild(db, c, 'stops', stopId, 'editor');
    // Read the raw keys too: the partial schema must not turn absent fields into defaults.
    const raw = (await c.req.raw.clone().json().catch(() => ({}))) as Record<string, unknown>;
    const body = await parseBody(c, updateStopSchema);
    const has = (k: string) => k in raw && (body as Record<string, unknown>)[k] !== undefined;
    if (has('dayIndex')) assertDayIndex(trip, body.dayIndex);
    tx(db, () => {
      const current = getStop(db, stopId);
      const sets: string[] = [];
      const vals: (string | number | null)[] = [];
      for (const k of EDITABLE) {
        if (has(k)) {
          sets.push(`${k} = ?`);
          vals.push((body as Record<string, string | number | null>)[k]!);
        }
      }
      if (has('dayIndex') && body.dayIndex !== current.dayIndex) {
        const target = body.dayIndex ?? null;
        sets.push('dayIndex = ?', 'position = ?');
        vals.push(target, countInDay(db, trip.id, target));
        if (sets.length) db.prepare(`UPDATE stops SET ${sets.join(', ')} WHERE id = ?`).run(...vals, stopId);
        compactDay(db, trip.id, current.dayIndex);
      } else if (sets.length) {
        db.prepare(`UPDATE stops SET ${sets.join(', ')} WHERE id = ?`).run(...vals, stopId);
      }
    });
    return c.json({ stop: getStop(db, stopId) });
  });

  r.delete('/stops/:stopId', (c) => {
    const stopId = c.req.param('stopId');
    const { trip } = requireRoleForChild(db, c, 'stops', stopId, 'editor');
    tx(db, () => {
      const stop = getStop(db, stopId);
      db.prepare('DELETE FROM stops WHERE id = ?').run(stopId);
      compactDay(db, trip.id, stop.dayIndex);
    });
    return c.json({ ok: true });
  });

  r.post('/trips/:tripId/stops/reorder', async (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'editor');
    const { moves } = await parseBody(c, reorderStopsSchema);
    const ids = new Set(moves.map((m) => m.id));
    if (ids.size !== moves.length) throw badRequest('Each stop can only be moved once');
    const known = new Set((db.prepare('SELECT id FROM stops WHERE tripId = ?').all(trip.id) as { id: string }[]).map((s) => s.id));
    if (moves.some((m) => !known.has(m.id))) throw badRequest('Some stops do not belong to this trip');
    for (const m of moves) assertDayIndex(trip, m.dayIndex);

    tx(db, () => {
      const before = new Map(
        (db.prepare('SELECT id, dayIndex FROM stops WHERE tripId = ?').all(trip.id) as { id: string; dayIndex: number | null }[]).map((s) => [s.id, s.dayIndex]),
      );
      const touchedDays = new Set<number | null>();
      const upd = db.prepare('UPDATE stops SET dayIndex = ?, position = ? WHERE id = ? AND tripId = ?');
      for (const m of moves) {
        touchedDays.add(before.get(m.id) ?? null);
        touchedDays.add(m.dayIndex);
        // Stops not in `moves` keep their position; park moved ones at their requested spot.
        // Ties are resolved by compactDay (position, createdAt, id), so moved stops sort first.
        upd.run(m.dayIndex, m.position - 0.5, m.id, trip.id);
      }
      for (const d of touchedDays) compactDay(db, trip.id, d);
    });
    return c.json({ stops: listStops(db, trip.id) });
  });

  return r;
}
