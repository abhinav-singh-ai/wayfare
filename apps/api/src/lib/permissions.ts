import type { Context } from 'hono';
import { ROLE_RANK, type Member, type Role, type Trip, type TripWithMembers } from '@wayfare/shared';
import type { Db } from '../db';
import type { AppEnv } from '../env';
import { forbidden, notFound } from './http';

export interface Membership {
  trip: Trip;
  role: Role;
}

export function getTrip(db: Db, tripId: string): Trip | null {
  const row = db.prepare('SELECT id, name, destination, startDate, endDate, currency, coverColor, notes, ownerId, createdAt FROM trips WHERE id = ?').get(tripId) as
    | Trip
    | undefined;
  return row ? { ...row } : null;
}

export function getRole(db: Db, tripId: string, userId: string): Role | null {
  const row = db.prepare('SELECT role FROM tripMembers WHERE tripId = ? AND userId = ?').get(tripId, userId) as { role: Role } | undefined;
  return row?.role ?? null;
}

/**
 * Load the trip and check the current user has at least `minRole` on it.
 * Non-members get 404 (we don't reveal the trip exists); members below the role get 403.
 */
export function requireTripRole(db: Db, c: Context<AppEnv>, tripId: string, minRole: Role): Membership {
  const trip = getTrip(db, tripId);
  const role = trip ? getRole(db, tripId, c.get('user').id) : null;
  if (!trip || !role) throw notFound('Trip not found');
  if (ROLE_RANK[role] < ROLE_RANK[minRole]) {
    throw forbidden(minRole === 'owner' ? 'Only the trip owner can do that' : 'Viewers cannot make changes');
  }
  return { trip, role };
}

/** Find which trip a child row belongs to, then check the role. For routes like PATCH /stops/:stopId. */
export function requireRoleForChild(
  db: Db,
  c: Context<AppEnv>,
  table: 'stops' | 'expenses' | 'packingItems' | 'invites',
  id: string,
  minRole: Role,
): Membership {
  const row = db.prepare(`SELECT tripId FROM ${table} WHERE id = ?`).get(id) as { tripId: string } | undefined;
  if (!row) throw notFound();
  return requireTripRole(db, c, row.tripId, minRole);
}

export function listMembers(db: Db, tripId: string): Member[] {
  const rows = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.avatarColor, m.role, m.joinedAt
       FROM tripMembers m JOIN users u ON u.id = m.userId
       WHERE m.tripId = ?
       ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END, m.joinedAt`,
    )
    .all(tripId) as unknown as Member[];
  return rows.map((r) => ({ ...r }));
}

export function tripWithMembers(db: Db, trip: Trip, role: Role): TripWithMembers {
  return { ...trip, role, members: listMembers(db, trip.id) };
}
