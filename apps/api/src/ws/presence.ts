import { randomUUID } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import type { PresenceMessage, PresenceUser, User } from '@wayfare/shared';
import { WebSocket, WebSocketServer } from 'ws';
import type { Db } from '../db';
import { SESSION_COOKIE, userForToken } from '../lib/auth';
import { getRole } from '../lib/permissions';
import { PresenceRegistry, type PresenceEvent } from '../lib/presence';

export const PRESENCE_PATH = '/api/presence';
const DEFAULT_PING_MS = 20_000;

export interface PresenceOptions {
  /** How often to ping every socket. A socket that missed the previous ping is dropped. */
  pingMs?: number;
  registry?: PresenceRegistry;
}

function cookieValue(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

function reject(socket: Duplex, status: number, text: string) {
  socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
}

const toPresenceUser = (u: User): PresenceUser => ({ id: u.id, name: u.name, avatarColor: u.avatarColor });

/**
 * WebSocket endpoint `GET /api/presence?tripId=…`, authenticated with the `wf_session` cookie.
 * On connect the client gets a snapshot of who is on the trip; afterwards it gets `join` / `leave` messages.
 */
export function attachPresence(server: Server, db: Db, { pingMs = DEFAULT_PING_MS, registry = new PresenceRegistry() }: PresenceOptions = {}) {
  const wss = new WebSocketServer({ noServer: true });
  const sockets = new Map<string, WebSocket>();
  const alive = new WeakSet<WebSocket>();

  const send = (ws: WebSocket, msg: PresenceMessage) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  };

  const broadcast = (event: PresenceEvent, exceptConn?: string) => {
    for (const id of registry.connectionsOn(event.tripId)) {
      const ws = sockets.get(id);
      if (ws && id !== exceptConn) send(ws, { type: event.type, user: event.user });
    }
  };

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== PRESENCE_PATH) return;

    const user = userForToken(db, cookieValue(req.headers.cookie, SESSION_COOKIE));
    if (!user) return reject(socket, 401, 'Unauthorized');
    const tripId = url.searchParams.get('tripId') ?? '';
    // Same rule as the REST API: non-members cannot tell the trip exists.
    if (!tripId || !getRole(db, tripId, user.id)) return reject(socket, 404, 'Not Found');

    wss.handleUpgrade(req, socket, head, (ws) => {
      const connId = randomUUID();
      sockets.set(connId, ws);
      alive.add(ws);
      ws.on('pong', () => alive.add(ws));

      const events = registry.join(connId, tripId, toPresenceUser(user));
      send(ws, { type: 'snapshot', users: registry.users(tripId) });
      for (const e of events) broadcast(e, connId);

      ws.on('close', () => {
        if (!sockets.delete(connId)) return;
        const left = registry.leave(connId);
        if (left) broadcast(left);
      });
      ws.on('error', () => ws.terminate());
    });
  });

  // Heartbeat: ping everyone; drop sockets that never answered the last ping (closed tabs, dead networks).
  const timer = setInterval(() => {
    for (const ws of sockets.values()) {
      if (!alive.has(ws)) {
        ws.terminate();
        continue;
      }
      alive.delete(ws);
      ws.ping();
    }
  }, pingMs);
  timer.unref();

  return {
    registry,
    close() {
      clearInterval(timer);
      for (const ws of sockets.values()) ws.terminate();
      wss.close();
    },
  };
}
