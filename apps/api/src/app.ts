import { Hono } from 'hono';
import { logger } from 'hono/logger';
import type { ApiErrorBody } from '@wayfare/shared';
import type { Db } from './db';
import type { AppEnv } from './env';
import { requireAuth } from './lib/auth';
import { HttpError } from './lib/http';
import { authRoutes } from './routes/auth';
import { expenseRoutes } from './routes/expenses';
import { itineraryRoutes } from './routes/itinerary';
import { memberRoutes } from './routes/members';
import { overviewRoutes } from './routes/overview';
import { packingRoutes } from './routes/packing';
import { templateRoutes } from './routes/templates';
import { tripRoutes } from './routes/trips';

export function createApp(db: Db, opts: { log?: boolean } = {}) {
  const app = new Hono<AppEnv>();
  if (opts.log) app.use('*', logger());

  app.get('/api/health', (c) => c.json({ ok: true }));

  const api = new Hono<AppEnv>();

  // Public routes (auth handles its own protection for /auth/me).
  api.route('/', authRoutes(db));

  // Everything below needs a session.
  const authed = new Hono<AppEnv>();
  authed.use('*', requireAuth(db));
  authed.route('/', tripRoutes(db));
  authed.route('/', itineraryRoutes(db));
  authed.route('/', expenseRoutes(db));
  authed.route('/', packingRoutes(db));
  authed.route('/', memberRoutes(db));
  authed.route('/', overviewRoutes(db));
  authed.route('/', templateRoutes(db));
  api.route('/', authed);

  app.route('/api', api);

  app.notFound((c) => c.json<ApiErrorBody>({ error: { code: 'not_found', message: `No route for ${c.req.method} ${c.req.path}` } }, 404));

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json<ApiErrorBody>({ error: { code: err.code, message: err.message, details: err.details } }, err.status);
    }
    console.error(err);
    return c.json<ApiErrorBody>({ error: { code: 'internal', message: 'Something went wrong' } }, 500);
  });

  return app;
}

export type App = ReturnType<typeof createApp>;
