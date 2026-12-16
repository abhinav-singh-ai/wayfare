import { Hono } from 'hono';
import type { Place } from '@wayfare/shared';
import type { Db } from '../db';
import type { AppEnv } from '../env';
import { badRequest } from '../lib/http';

// GET /api/places?q=&limit= — search the places catalogue for the itinerary picker.

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const COLUMNS = 'id, name, city, country, lat, lng, kind';

/** Escape LIKE wildcards so user input is matched literally. */
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

/**
 * Ordering: names starting with the query, then cities starting with it, then names or cities containing it.
 * Each tier is alphabetical. Prefix tiers use the NOCASE indexes; the substring tier only runs if there is room left.
 */
export function searchPlaces(db: Db, q: string, limit: number): Place[] {
  const term = q.trim();
  const results: Place[] = [];
  const seen = new Set<string>();
  const run = (sql: string, ...params: (string | number)[]) => {
    const rows = db.prepare(sql).all(...params) as unknown as Place[];
    for (const r of rows) {
      if (results.length >= limit) return;
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      results.push({ ...r });
    }
  };

  if (term === '') {
    run(`SELECT ${COLUMNS} FROM places ORDER BY name COLLATE NOCASE, id LIMIT ?`, limit);
    return results;
  }

  const like = escapeLike(term);
  // Over-fetch each tier by what is already taken, so dedupe never leaves the page short.
  const room = () => limit - results.length + seen.size;
  run(`SELECT ${COLUMNS} FROM places WHERE name LIKE ? ESCAPE '\\' ORDER BY name COLLATE NOCASE, id LIMIT ?`, `${like}%`, room());
  if (results.length < limit) {
    run(`SELECT ${COLUMNS} FROM places WHERE city LIKE ? ESCAPE '\\' ORDER BY city COLLATE NOCASE, name COLLATE NOCASE, id LIMIT ?`, `${like}%`, room());
  }
  if (results.length < limit) {
    run(
      `SELECT ${COLUMNS} FROM places WHERE name LIKE ? ESCAPE '\\' OR city LIKE ? ESCAPE '\\' ORDER BY name COLLATE NOCASE, id LIMIT ?`,
      `%${like}%`,
      `%${like}%`,
      room(),
    );
  }
  return results;
}

export function placesRoutes(db: Db) {
  const r = new Hono<AppEnv>();

  r.get('/places', (c) => {
    const q = c.req.query('q') ?? '';
    if (q.length > 100) throw badRequest('Search is too long');
    const rawLimit = c.req.query('limit');
    let limit = DEFAULT_LIMIT;
    if (rawLimit !== undefined) {
      const n = Number(rawLimit);
      if (!Number.isInteger(n) || n < 1) throw badRequest('limit must be a whole number of at least 1');
      limit = Math.min(n, MAX_LIMIT);
    }
    return c.json({ places: searchPlaces(db, q, limit) });
  });

  return r;
}
