import { Hono } from 'hono';
import { COVER_COLORS, createTripSchema, todayIso, type Role, type Trip } from '@wayfare/shared';
import { newId, nowIso, tx, type Db } from '../db';
import type { AppEnv } from '../env';
import { parseBody } from '../lib/http';
import { requireTripRole, tripWithMembers } from '../lib/permissions';

// Foundation: list, create and read trips.
// PATCH and DELETE /trips/:tripId live in routes/members.ts (owned by the People & settings feature).

export function tripRoutes(db: Db) {
  const r = new Hono<AppEnv>();

  r.get('/trips', (c) => {
    const rows = db
      .prepare(
        `SELECT t.id, t.name, t.destination, t.startDate, t.endDate, t.currency, t.coverColor, t.notes, t.ownerId, t.createdAt, m.role
         FROM trips t JOIN tripMembers m ON m.tripId = t.id
         WHERE m.userId = ?`,
      )
      .all(c.get('user').id) as unknown as (Trip & { role: Role })[];
    const today = todayIso();
    const upcoming = rows.filter((t) => t.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
    const past = rows.filter((t) => t.endDate < today).sort((a, b) => b.startDate.localeCompare(a.startDate));
    const trips = [...upcoming, ...past].map(({ role, ...trip }) => tripWithMembers(db, { ...trip }, role));
    return c.json({ trips });
  });

  r.post('/trips', async (c) => {
    const input = await parseBody(c, createTripSchema);
    const user = c.get('user');
    const trip: Trip = {
      id: newId('trp'),
      name: input.name,
      destination: input.destination,
      startDate: input.startDate,
      endDate: input.endDate,
      currency: input.currency,
      coverColor: input.coverColor ?? COVER_COLORS[0],
      notes: '',
      ownerId: user.id,
      createdAt: nowIso(),
    };
    tx(db, () => {
      db.prepare(
        'INSERT INTO trips (id, name, destination, startDate, endDate, currency, coverColor, ownerId, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(trip.id, trip.name, trip.destination, trip.startDate, trip.endDate, trip.currency, trip.coverColor, trip.ownerId, trip.createdAt);
      db.prepare("INSERT INTO tripMembers (tripId, userId, role, joinedAt) VALUES (?, ?, 'owner', ?)").run(trip.id, user.id, trip.createdAt);
    });
    return c.json({ trip: tripWithMembers(db, trip, 'owner') }, 201);
  });

  r.get('/trips/:tripId', (c) => {
    const { trip, role } = requireTripRole(db, c, c.req.param('tripId'), 'viewer');
    return c.json({ trip: tripWithMembers(db, trip, role) });
  });

  return r;
}
