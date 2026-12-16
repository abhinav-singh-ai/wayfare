import { createApp, type App } from '../src/app';
import { migrate, openDb, type Db } from '../src/db';
import { DEMO_PASSWORD, seed } from '../src/db/seed';

export { DEMO_TRIPS, DEMO_USERS } from '../src/db/seed';

/** A fresh in-memory database, migrated and seeded, plus an app bound to it. */
export function makeTestApp(): { app: App; db: Db } {
  const db = openDb(':memory:');
  migrate(db);
  seed(db);
  return { app: createApp(db), db };
}

export interface Client {
  cookie: string;
  get: (path: string) => Promise<Response>;
  post: (path: string, body?: unknown) => Promise<Response>;
  patch: (path: string, body?: unknown) => Promise<Response>;
  del: (path: string) => Promise<Response>;
}

/** Log in as a demo user and get a small client that sends the session cookie. Paths are relative to /api. */
export async function loginAs(app: App, email: string, password = DEMO_PASSWORD): Promise<Client> {
  const res = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status}`);
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  const send = (method: string) => async (path: string, body?: unknown) =>
    app.request(`/api${path}`, {
      method,
      headers: { cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { cookie, get: send('GET'), post: send('POST'), patch: send('PATCH'), del: send('DELETE') };
}

/** Read a JSON response body without fighting `unknown` in tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function json(res: Response | Promise<Response>): Promise<any> {
  return (await res).json();
}
