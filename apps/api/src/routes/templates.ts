import { Hono } from 'hono';
import { COVER_COLORS, addDays, saveTemplateSchema, tripLength, useTemplateSchema, type CurrencyCode, type Stop, type Template, type Trip } from '@wayfare/shared';
import { newId, nowIso, tx, type Db } from '../db';
import type { AppEnv } from '../env';
import { notFound, parseBody } from '../lib/http';
import { requireTripRole, tripWithMembers } from '../lib/permissions';

// Trip templates.
// POST /trips/:tripId/save-as-template (owner), GET /templates (mine), POST /templates/:id/use.

const STOP_FIELDS = 'dayIndex, position, title, kind, placeName, lat, lng, startTime, durationMin, notes, costEstimateCents';

type StopRow = Pick<Stop, 'dayIndex' | 'position' | 'title' | 'kind' | 'placeName' | 'lat' | 'lng' | 'startTime' | 'durationMin' | 'notes' | 'costEstimateCents'>;

interface TemplateRow extends Omit<Template, 'stopCount'> {
  ownerId: string;
  stopCount: number;
}

const TEMPLATE_SELECT = `SELECT t.id, t.ownerId, t.name, t.destination, t.dayCount, t.currency, t.coverColor, t.createdAt,
  (SELECT COUNT(*) FROM templateStops s WHERE s.templateId = t.id) AS stopCount
  FROM templates t`;

function toTemplate({ ownerId: _owner, ...rest }: TemplateRow): Template {
  return { ...rest };
}

function getOwnTemplate(db: Db, id: string, userId: string): Template {
  const row = db.prepare(`${TEMPLATE_SELECT} WHERE t.id = ? AND t.ownerId = ?`).get(id, userId) as unknown as TemplateRow | undefined;
  // Someone else's template looks the same as one that does not exist.
  if (!row) throw notFound('Template not found');
  return toTemplate(row);
}

/** An empty body is fine for endpoints whose fields are all optional. */
async function optionalBody<T>(c: Parameters<typeof parseBody>[0], parse: () => Promise<T>, empty: T): Promise<T> {
  return c.req.header('content-type')?.includes('json') ? parse() : empty;
}

export function templateRoutes(db: Db) {
  const r = new Hono<AppEnv>();

  r.post('/trips/:tripId/save-as-template', async (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'owner');
    const input = await optionalBody(c, () => parseBody(c, saveTemplateSchema), {} as { name?: string });
    const user = c.get('user');
    const id = newId('tpl');
    tx(db, () => {
      db.prepare(
        'INSERT INTO templates (id, ownerId, name, destination, dayCount, currency, coverColor, sourceTripId, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(id, user.id, input.name ?? trip.name, trip.destination, tripLength(trip.startDate, trip.endDate), trip.currency, trip.coverColor, trip.id, nowIso());
      // Same order the itinerary shows: by day, unscheduled last, then position.
      const stops = db.prepare(`SELECT ${STOP_FIELDS} FROM stops WHERE tripId = ? ORDER BY dayIndex IS NULL, dayIndex, position`).all(trip.id) as unknown as StopRow[];
      const ins = db.prepare(
        `INSERT INTO templateStops (id, templateId, ${STOP_FIELDS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const s of stops) {
        ins.run(newId('tps'), id, s.dayIndex, s.position, s.title, s.kind, s.placeName, s.lat, s.lng, s.startTime, s.durationMin, s.notes, s.costEstimateCents);
      }
    });
    return c.json({ template: getOwnTemplate(db, id, user.id) }, 201);
  });

  r.get('/templates', (c) => {
    const rows = db.prepare(`${TEMPLATE_SELECT} WHERE t.ownerId = ? ORDER BY t.createdAt DESC, t.id`).all(c.get('user').id) as unknown as TemplateRow[];
    return c.json({ templates: rows.map(toTemplate) });
  });

  r.post('/templates/:id/use', async (c) => {
    const user = c.get('user');
    const template = getOwnTemplate(db, c.req.param('id'), user.id);
    const input = await parseBody(c, useTemplateSchema);
    const createdAt = nowIso();
    const trip: Trip = {
      id: newId('trp'),
      name: input.name ?? template.name,
      destination: input.destination ?? template.destination,
      startDate: input.startDate,
      endDate: addDays(input.startDate, template.dayCount - 1),
      currency: (input.currency ?? template.currency) as CurrencyCode,
      coverColor: input.coverColor ?? template.coverColor ?? COVER_COLORS[0],
      ownerId: user.id,
      createdAt,
    };
    tx(db, () => {
      db.prepare(
        'INSERT INTO trips (id, name, destination, startDate, endDate, currency, coverColor, ownerId, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(trip.id, trip.name, trip.destination, trip.startDate, trip.endDate, trip.currency, trip.coverColor, trip.ownerId, trip.createdAt);
      db.prepare("INSERT INTO tripMembers (tripId, userId, role, joinedAt) VALUES (?, ?, 'owner', ?)").run(trip.id, user.id, createdAt);
      const stops = db.prepare(`SELECT ${STOP_FIELDS} FROM templateStops WHERE templateId = ? ORDER BY dayIndex IS NULL, dayIndex, position`).all(template.id) as unknown as StopRow[];
      const ins = db.prepare(
        `INSERT INTO stops (id, tripId, ${STOP_FIELDS}, createdBy, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const s of stops) {
        ins.run(newId('stp'), trip.id, s.dayIndex, s.position, s.title, s.kind, s.placeName, s.lat, s.lng, s.startTime, s.durationMin, s.notes, s.costEstimateCents, user.id, createdAt);
      }
    });
    const stopCount = (db.prepare('SELECT COUNT(*) AS n FROM stops WHERE tripId = ?').get(trip.id) as { n: number }).n;
    return c.json({ trip: tripWithMembers(db, trip, 'owner'), stopCount }, 201);
  });

  return r;
}
