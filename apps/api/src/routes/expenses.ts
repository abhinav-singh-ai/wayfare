import { Hono } from 'hono';
import type { Db } from '../db';
import type { AppEnv } from '../env';

// Owner: Expenses feature. Mounted under /api in app.ts.
// To build: GET/POST /trips/:tripId/expenses, PATCH/DELETE /expenses/:id, GET /trips/:tripId/balances, POST /trips/:tripId/settlements, GET /rates.
// See docs/ARCHITECTURE.md for the contract and docs/AGENTS.md for the rules.

export function expenseRoutes(_db: Db) {
  const r = new Hono<AppEnv>();
  return r;
}
