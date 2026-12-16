import { Hono } from 'hono';
import type { Db } from '../db';
import type { AppEnv } from '../env';

// Owner: Packing feature. Mounted under /api in app.ts.
// To build: GET/POST /trips/:tripId/packing, PATCH/DELETE /packing/:id, POST /trips/:tripId/packing/reorder.
// See docs/ARCHITECTURE.md for the contract and docs/AGENTS.md for the rules.

export function packingRoutes(_db: Db) {
  const r = new Hono<AppEnv>();
  return r;
}
