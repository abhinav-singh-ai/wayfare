import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { PresenceMessage } from '@wayfare/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { attachPresence } from '../src/ws/presence';
import { DEMO_TRIPS, DEMO_USERS, loginAs, makeTestApp } from './helpers';

let server: Server;
let port: number;
let presence: ReturnType<typeof attachPresence>;
let cookies: { maya: string; leo: string; priya: string };
const open: WebSocket[] = [];

beforeEach(async () => {
  const { app, db } = makeTestApp();
  server = createServer();
  presence = attachPresence(server, db, { pingMs: 60 });
  await new Promise<void>((r) => server.listen(0, r));
  port = (server.address() as AddressInfo).port;
  cookies = {
    maya: (await loginAs(app, DEMO_USERS.maya.email)).cookie,
    leo: (await loginAs(app, DEMO_USERS.leo.email)).cookie,
    priya: (await loginAs(app, DEMO_USERS.priya.email)).cookie,
  };
});

afterEach(async () => {
  for (const ws of open.splice(0)) ws.terminate();
  presence.close();
  await new Promise((r) => server.close(r));
});

/** Connect and collect messages. */
function connect(cookie: string | undefined, tripId: string = DEMO_TRIPS.lisbon, opts: { autoPong?: boolean } = {}) {
  const ws = new WebSocket(`ws://localhost:${port}/api/presence?tripId=${tripId}`, { headers: cookie ? { cookie } : {}, ...opts });
  open.push(ws);
  const messages: PresenceMessage[] = [];
  const waiters: (() => void)[] = [];
  ws.on('message', (d) => {
    messages.push(JSON.parse(String(d)));
    waiters.splice(0).forEach((w) => w());
  });
  const next = async (pred: (m: PresenceMessage) => boolean = () => true, ms = 1500): Promise<PresenceMessage> => {
    const deadline = Date.now() + ms;
    for (;;) {
      const i = messages.findIndex(pred);
      if (i >= 0) return messages.splice(i, 1)[0]!;
      if (Date.now() > deadline) throw new Error('timed out waiting for a message');
      await new Promise<void>((r) => {
        waiters.push(r);
        setTimeout(r, 50);
      });
    }
  };
  const opened = new Promise<void>((res, rej) => {
    ws.once('open', res);
    ws.once('error', rej);
    ws.once('unexpected-response', (_req, r) => rej(new Error(`HTTP ${r.statusCode}`)));
  });
  return { ws, next, opened, messages };
}

describe('presence websocket', () => {
  it('rejects a connection without a session', async () => {
    await expect(connect(undefined).opened).rejects.toThrow('HTTP 401');
  });

  it('answers 404 for a trip the user cannot see, like the REST API', async () => {
    await expect(connect(cookies.priya, 'trp_does_not_exist').opened).rejects.toThrow('HTTP 404');
  });

  it('sends a snapshot, then join and leave to the others', async () => {
    const maya = connect(cookies.maya);
    await maya.opened;
    expect(await maya.next()).toEqual({ type: 'snapshot', users: [expect.objectContaining({ id: 'usr_maya' })] });

    const leo = connect(cookies.leo);
    await leo.opened;
    const snap = await leo.next();
    expect(snap).toMatchObject({ type: 'snapshot' });
    expect((snap as Extract<PresenceMessage, { type: 'snapshot' }>).users.map((u) => u.id)).toEqual(['usr_maya', 'usr_leo']);
    expect(await maya.next()).toEqual({ type: 'join', user: expect.objectContaining({ id: 'usr_leo', name: 'Leo Okafor' }) });

    leo.ws.close();
    expect(await maya.next()).toEqual({ type: 'leave', user: expect.objectContaining({ id: 'usr_leo' }) });
    expect(presence.registry.users(DEMO_TRIPS.lisbon).map((u) => u.id)).toEqual(['usr_maya']);
  });

  it('does not tell a user about their own join, and does not repeat it for a second tab', async () => {
    const maya = connect(cookies.maya);
    await maya.opened;
    await maya.next();
    const leo1 = connect(cookies.leo);
    await leo1.opened;
    await maya.next((m) => m.type === 'join');
    const leo2 = connect(cookies.leo);
    await leo2.opened;
    await leo2.next(); // snapshot
    await new Promise((r) => setTimeout(r, 150));
    expect(maya.messages).toEqual([]); // no second join
    leo1.ws.close();
    await new Promise((r) => setTimeout(r, 150));
    expect(maya.messages).toEqual([]); // still here in the other tab
    leo2.ws.close();
    expect(await maya.next()).toMatchObject({ type: 'leave' });
  });

  it('drops a client that stops answering heartbeats', async () => {
    const maya = connect(cookies.maya);
    await maya.opened;
    await maya.next();
    const ghost = connect(cookies.leo, DEMO_TRIPS.lisbon, { autoPong: false });
    await ghost.opened;
    await maya.next((m) => m.type === 'join');
    // With a 60ms ping and no pong, the server terminates the ghost within a couple of beats.
    expect(await maya.next((m) => m.type === 'leave', 2000)).toMatchObject({ type: 'leave', user: { id: 'usr_leo' } });
    expect(presence.registry.users(DEMO_TRIPS.lisbon).map((u) => u.id)).toEqual(['usr_maya']);
  });
});
