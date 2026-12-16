import type { PresenceMessage, PresenceUser } from '@wayfare/shared';
import { useToast } from '@wayfare/ui';
import { useEffect, useRef, useState } from 'react';

const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30_000;

/** Exponential backoff with a little jitter: 1s, 2s, 4s … capped at 30s. */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt);
  return Math.round(base * (0.75 + random() * 0.5));
}

const firstName = (u: PresenceUser) => u.name.split(' ')[0] ?? u.name;

/**
 * Who else is on this trip right now, pushed from the server over a WebSocket.
 * Reconnects with backoff. Toasts when someone arrives or leaves; the snapshot sent on
 * (re)connect is silent so a flaky network does not spam "joined" toasts.
 */
export function usePresence(tripId: string | undefined, meId: string | undefined): { others: PresenceUser[]; connected: boolean } {
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const [users, setUsers] = useState<PresenceUser[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!tripId) return;
    let ws: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let stopped = false;

    const connect = () => {
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${scheme}://${location.host}/api/presence?tripId=${encodeURIComponent(tripId)}`);
      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
      };
      ws.onmessage = (ev) => {
        let msg: PresenceMessage;
        try {
          msg = JSON.parse(String(ev.data)) as PresenceMessage;
        } catch {
          return;
        }
        if (msg.type === 'snapshot') {
          setUsers(msg.users);
        } else if (msg.type === 'join') {
          setUsers((all) => (all.some((u) => u.id === msg.user.id) ? all : [...all, msg.user]));
          if (msg.user.id !== meId) toastRef.current({ title: `${firstName(msg.user)} joined`, tone: 'neutral', durationMs: 2500 });
        } else if (msg.type === 'leave') {
          setUsers((all) => all.filter((u) => u.id !== msg.user.id));
          if (msg.user.id !== meId) toastRef.current({ title: `${firstName(msg.user)} left`, tone: 'neutral', durationMs: 2500 });
        }
      };
      ws.onclose = () => {
        setConnected(false);
        // Nobody can vouch for the list while we are offline.
        setUsers([]);
        if (stopped) return;
        timer = setTimeout(connect, backoffDelay(attempt++));
      };
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      ws?.close();
      setUsers([]);
      setConnected(false);
    };
  }, [tripId, meId]);

  return { others: users.filter((u) => u.id !== meId), connected };
}
