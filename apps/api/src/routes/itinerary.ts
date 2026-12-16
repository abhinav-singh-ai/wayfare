import { Hono } from 'hono';
import type { Stop } from '@wayfare/shared';
import type { Db } from '../db';
import type { AppEnv } from '../env';
import { requireTripRole } from '../lib/permissions';

// Owner: Itinerary feature.
// Foundation provides GET /trips/:tripId/stops (the Map feature depends on it).
// To build: POST /trips/:tripId/stops, PATCH /stops/:stopId, DELETE /stops/:stopId,
//           POST /trips/:tripId/stops/reorder. See docs/ARCHITECTURE.md.

export const STOP_COLUMNS =
  'id, tripId, dayIndex, position, title, kind, placeName, lat, lng, startTime, durationMin, notes, costEstimateCents, createdBy, createdAt';

export function listStops(db: Db, tripId: string): Stop[] {
  const rows = db
    .prepare(`SELECT ${STOP_COLUMNS} FROM stops WHERE tripId = ? ORDER BY dayIndex IS NULL, dayIndex, position`)
    .all(tripId) as unknown as Stop[];
  return rows.map((r) => ({ ...r }));
}

export function itineraryRoutes(db: Db) {
  const r = new Hono<AppEnv>();

  r.get('/trips/:tripId/stops', (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'viewer');
    return c.json({ stops: listStops(db, trip.id) });
  });

  return r;
}
