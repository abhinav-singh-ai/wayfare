import { Hono } from 'hono';
import type { Db } from '../db';
import type { AppEnv } from '../env';

// Owner: Overview feature. Mounted under /api in app.ts.
// To build: GET /trips/:tripId/summary, GET /trips/:tripId/weather.
// See docs/ARCHITECTURE.md for the contract and docs/AGENTS.md for the rules.

export function overviewRoutes(_db: Db) {
  const r = new Hono<AppEnv>();
  return r;
}
