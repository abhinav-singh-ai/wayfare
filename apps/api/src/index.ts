import type { Server } from 'node:http';
import { serve } from '@hono/node-server';
import { createApp } from './app';
import { defaultDbPath, openDb, pendingMigrations } from './db';
import { attachPresence } from './ws/presence';

const port = Number(process.env.API_PORT ?? 4000);
const dbPath = defaultDbPath();
const db = openDb(dbPath);

const pending = pendingMigrations(db);
if (pending.length > 0) {
  console.error(`\n✖ The database has ${pending.length} unapplied migration(s): ${pending.join(', ')}`);
  console.error('  Run `pnpm db:migrate` (or `pnpm db:reset` for fresh demo data) and start again.\n');
  process.exit(1);
}

const app = createApp(db, { log: process.env.NODE_ENV !== 'test' });

const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Wayfare API listening on http://localhost:${info.port} (db: ${dbPath})`);
});

// Live presence: WebSocket at /api/presence?tripId=…
attachPresence(server as Server, db);
