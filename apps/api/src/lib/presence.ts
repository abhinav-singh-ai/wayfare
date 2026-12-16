import type { PresenceUser } from '@wayfare/shared';

/**
 * Who is on which trip page, tracked per connection.
 * A person with two tabs open counts once: they "join" when their first connection arrives
 * and "leave" when their last one goes. Pure, no sockets, so it is easy to test.
 */

export interface PresenceEvent {
  type: 'join' | 'leave';
  tripId: string;
  user: PresenceUser;
}

interface Entry {
  user: PresenceUser;
  conns: Set<string>;
}

export class PresenceRegistry {
  private conns = new Map<string, { tripId: string; userId: string }>();
  private trips = new Map<string, Map<string, Entry>>();

  /** Register a connection on a trip. Re-using a connection id moves it, leaving its old trip first. */
  join(connId: string, tripId: string, user: PresenceUser): PresenceEvent[] {
    const events: PresenceEvent[] = [];
    if (this.conns.has(connId)) {
      const left = this.leave(connId);
      if (left) events.push(left);
    }
    let people = this.trips.get(tripId);
    if (!people) this.trips.set(tripId, (people = new Map()));
    const entry = people.get(user.id);
    if (entry) {
      entry.user = user; // keep name/colour fresh
      entry.conns.add(connId);
    } else {
      people.set(user.id, { user, conns: new Set([connId]) });
      events.push({ type: 'join', tripId, user });
    }
    this.conns.set(connId, { tripId, userId: user.id });
    return events;
  }

  /** Drop a connection. Returns a leave event only when it was that person's last one on the trip. */
  leave(connId: string): PresenceEvent | null {
    const at = this.conns.get(connId);
    if (!at) return null;
    this.conns.delete(connId);
    const people = this.trips.get(at.tripId);
    const entry = people?.get(at.userId);
    if (!people || !entry) return null;
    entry.conns.delete(connId);
    if (entry.conns.size > 0) return null;
    people.delete(at.userId);
    if (people.size === 0) this.trips.delete(at.tripId);
    return { type: 'leave', tripId: at.tripId, user: entry.user };
  }

  /** People currently on a trip, in the order they arrived. */
  users(tripId: string): PresenceUser[] {
    return [...(this.trips.get(tripId)?.values() ?? [])].map((e) => ({ ...e.user }));
  }

  /** Connection ids on a trip, for broadcasting. */
  connectionsOn(tripId: string): string[] {
    return [...(this.trips.get(tripId)?.values() ?? [])].flatMap((e) => [...e.conns]);
  }

  /** Number of open connections across all trips. */
  get size(): number {
    return this.conns.size;
  }
}
