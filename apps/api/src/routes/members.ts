import { Hono } from 'hono';
import type { Db } from '../db';
import type { AppEnv } from '../env';

// Owner: People & settings feature. Mounted under /api in app.ts.
// To build: PATCH/DELETE /trips/:tripId, GET /trips/:tripId/members, PATCH/DELETE /trips/:tripId/members/:userId, GET/POST /trips/:tripId/invites, DELETE /invites/:id, GET /invites/:token, POST /invites/:token/accept.
// See docs/ARCHITECTURE.md for the contract and docs/AGENTS.md for the rules.

export function memberRoutes(_db: Db) {
  const r = new Hono<AppEnv>();
  return r;
}
