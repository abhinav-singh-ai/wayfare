import { Hono } from 'hono';
import {
  createInviteSchema,
  tripLength,
  updateMemberSchema,
  updateTripSchema,
  type Invite,
  type InvitePreview,
  type Role,
} from '@wayfare/shared';
import { newId, nowIso, tx, type Db } from '../db';
import type { AppEnv } from '../env';
import { HttpError, badRequest, forbidden, notFound, parseBody } from '../lib/http';
import { getRole, getTrip, listMembers, requireRoleForChild, requireTripRole, tripWithMembers } from '../lib/permissions';

// Owner: People & settings feature. Mounted under /api in app.ts.
// Members, invites, and PATCH/DELETE of the trip itself.

const INVITE_COLUMNS = 'id, tripId, email, role, token, createdBy, createdAt, acceptedAt';

export function memberRoutes(db: Db) {
  const r = new Hono<AppEnv>();

  /* ---------- Trip settings ---------- */

  r.patch('/trips/:tripId', async (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'owner');
    const input = await parseBody(c, updateTripSchema);
    const merged = { ...trip, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) };
    if (merged.endDate < merged.startDate) {
      throw badRequest('End date must be on or after the start date', { fields: { endDate: 'End date must be on or after the start date' } });
    }
    const newLength = tripLength(merged.startDate, merged.endDate);
    tx(db, () => {
      db.prepare('UPDATE trips SET name = ?, destination = ?, startDate = ?, endDate = ?, currency = ?, coverColor = ? WHERE id = ?').run(
        merged.name,
        merged.destination,
        merged.startDate,
        merged.endDate,
        merged.currency,
        merged.coverColor,
        trip.id,
      );
      // Shorter trip: stops on removed days become unscheduled, appended after the existing unscheduled ones.
      const orphaned = db
        .prepare('SELECT id FROM stops WHERE tripId = ? AND dayIndex IS NOT NULL AND dayIndex >= ? ORDER BY dayIndex, position')
        .all(trip.id, newLength) as { id: string }[];
      if (orphaned.length) {
        const max = db.prepare('SELECT MAX(position) AS p FROM stops WHERE tripId = ? AND dayIndex IS NULL').get(trip.id) as { p: number | null };
        let pos = (max.p ?? -1) + 1;
        const move = db.prepare('UPDATE stops SET dayIndex = NULL, position = ? WHERE id = ?');
        for (const s of orphaned) move.run(pos++, s.id);
      }
    });
    return c.json({ trip: tripWithMembers(db, getTrip(db, trip.id)!, 'owner') });
  });

  r.delete('/trips/:tripId', (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'owner');
    db.prepare('DELETE FROM trips WHERE id = ?').run(trip.id); // cascades to members, invites, stops, expenses, packing
    return c.json({ ok: true });
  });

  /** Copy a trip, its stops and its packing list (unchecked) into a new trip owned by the caller. */
  r.post('/trips/:tripId/duplicate', (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'owner');
    const user = c.get('user');
    const now = nowIso();
    const copyId = newId('trp');
    // Trip names are capped at 80 characters, so shorten the original to leave room for the suffix.
    const suffix = ' (copy)';
    const name = `${trip.name.slice(0, 80 - suffix.length).trimEnd()}${suffix}`;

    tx(db, () => {
      db.prepare(
        'INSERT INTO trips (id, name, destination, startDate, endDate, currency, coverColor, ownerId, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(copyId, name, trip.destination, trip.startDate, trip.endDate, trip.currency, trip.coverColor, user.id, now);
      db.prepare("INSERT INTO tripMembers (tripId, userId, role, joinedAt) VALUES (?, ?, 'owner', ?)").run(copyId, user.id, now);

      const stops = db
        .prepare(
          'SELECT dayIndex, position, title, kind, placeName, lat, lng, startTime, durationMin, notes, costEstimateCents FROM stops WHERE tripId = ? ORDER BY rowid',
        )
        .all(trip.id) as Record<string, string | number | null>[];
      const insertStop = db.prepare(
        `INSERT INTO stops (id, tripId, dayIndex, position, title, kind, placeName, lat, lng, startTime, durationMin, notes, costEstimateCents, createdBy, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const s of stops) {
        insertStop.run(newId('stp'), copyId, s.dayIndex!, s.position!, s.title!, s.kind!, s.placeName!, s.lat!, s.lng!, s.startTime!, s.durationMin!, s.notes!, s.costEstimateCents!, user.id, now);
      }

      const items = db
        .prepare('SELECT label, category, assigneeId, quantity, position FROM packingItems WHERE tripId = ? ORDER BY position, rowid')
        .all(trip.id) as { label: string; category: string; assigneeId: string | null; quantity: number; position: number }[];
      const insertItem = db.prepare(
        'INSERT INTO packingItems (id, tripId, label, category, assigneeId, quantity, checked, position, createdAt) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)',
      );
      for (const item of items) {
        // The copy only has one member so far: keep the caller's own items, make everyone else's shared.
        const assignee = item.assigneeId === user.id ? user.id : null;
        insertItem.run(newId('pck'), copyId, item.label, item.category, assignee, item.quantity, item.position, now);
      }
    });
    return c.json({ trip: tripWithMembers(db, getTrip(db, copyId)!, 'owner') }, 201);
  });

  /* ---------- Members ---------- */

  r.get('/trips/:tripId/members', (c) => {
    requireTripRole(db, c, c.req.param('tripId'), 'viewer');
    return c.json({ members: listMembers(db, c.req.param('tripId')) });
  });

  r.patch('/trips/:tripId/members/:userId', async (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'owner');
    const userId = c.req.param('userId');
    const { role } = await parseBody(c, updateMemberSchema);
    const current = getRole(db, trip.id, userId);
    if (!current) throw notFound('That person is not on this trip');
    if (current === 'owner') throw badRequest("The trip owner's role can't be changed");
    db.prepare('UPDATE tripMembers SET role = ? WHERE tripId = ? AND userId = ?').run(role, trip.id, userId);
    const member = listMembers(db, trip.id).find((m) => m.id === userId)!;
    return c.json({ member });
  });

  r.delete('/trips/:tripId/members/:userId', (c) => {
    const { trip, role } = requireTripRole(db, c, c.req.param('tripId'), 'viewer');
    const userId = c.req.param('userId');
    const me = c.get('user').id;
    const target = getRole(db, trip.id, userId);
    if (!target) throw notFound('That person is not on this trip');
    if (target === 'owner') throw badRequest(userId === me ? 'The owner can’t leave the trip. Delete the trip instead.' : "The trip owner can't be removed");
    if (role !== 'owner' && userId !== me) throw forbidden('Only the trip owner can remove other people');
    db.prepare('DELETE FROM tripMembers WHERE tripId = ? AND userId = ?').run(trip.id, userId);
    return c.json({ ok: true });
  });

  /* ---------- Invites (owner side) ---------- */

  r.get('/trips/:tripId/invites', (c) => {
    requireTripRole(db, c, c.req.param('tripId'), 'owner');
    const invites = db
      .prepare(`SELECT ${INVITE_COLUMNS} FROM invites WHERE tripId = ? AND acceptedAt IS NULL ORDER BY createdAt DESC, rowid DESC`)
      .all(c.req.param('tripId')) as unknown as Invite[];
    return c.json({ invites: invites.map((i) => ({ ...i })) });
  });

  r.post('/trips/:tripId/invites', async (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'owner');
    const input = await parseBody(c, createInviteSchema);
    const member = db
      .prepare('SELECT 1 AS x FROM tripMembers m JOIN users u ON u.id = m.userId WHERE m.tripId = ? AND lower(u.email) = ?')
      .get(trip.id, input.email);
    if (member) throw new HttpError(409, 'conflict', 'That person is already on this trip', { fields: { email: 'That person is already on this trip' } });
    const pending = db.prepare('SELECT 1 AS x FROM invites WHERE tripId = ? AND lower(email) = ? AND acceptedAt IS NULL').get(trip.id, input.email);
    if (pending) throw new HttpError(409, 'conflict', 'This email already has a pending invite', { fields: { email: 'This email already has a pending invite' } });
    const invite: Invite = {
      id: newId('inv'),
      tripId: trip.id,
      email: input.email,
      role: input.role,
      token: newId('tok', 16),
      createdBy: c.get('user').id,
      createdAt: nowIso(),
      acceptedAt: null,
    };
    db.prepare('INSERT INTO invites (id, tripId, email, role, token, createdBy, createdAt, acceptedAt) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)').run(
      invite.id,
      invite.tripId,
      invite.email,
      invite.role,
      invite.token,
      invite.createdBy,
      invite.createdAt,
    );
    return c.json({ invite }, 201);
  });

  r.delete('/invites/:id', (c) => {
    requireRoleForChild(db, c, 'invites', c.req.param('id'), 'owner');
    db.prepare('DELETE FROM invites WHERE id = ?').run(c.req.param('id'));
    return c.json({ ok: true });
  });

  /* ---------- Invites (invitee side) ---------- */

  r.get('/invites/:token', (c) => {
    const row = db
      .prepare(
        `SELECT i.token, i.role, i.email, i.acceptedAt, t.id AS tripId, t.name, t.destination, t.startDate, t.endDate, t.coverColor, u.name AS inviter
         FROM invites i JOIN trips t ON t.id = i.tripId JOIN users u ON u.id = i.createdBy
         WHERE i.token = ?`,
      )
      .get(c.req.param('token')) as
      | { token: string; role: Exclude<Role, 'owner'>; email: string; acceptedAt: string | null; tripId: string; name: string; destination: string; startDate: string; endDate: string; coverColor: string; inviter: string }
      | undefined;
    if (!row) throw notFound('This invite link is not valid');
    const preview: InvitePreview = {
      token: row.token,
      role: row.role,
      email: row.email,
      acceptedAt: row.acceptedAt,
      trip: { id: row.tripId, name: row.name, destination: row.destination, startDate: row.startDate, endDate: row.endDate, coverColor: row.coverColor },
      invitedBy: { name: row.inviter },
    };
    return c.json(preview);
  });

  r.post('/invites/:token/accept', (c) => {
    const invite = db.prepare(`SELECT ${INVITE_COLUMNS} FROM invites WHERE token = ?`).get(c.req.param('token')) as unknown as Invite | undefined;
    if (!invite) throw notFound('This invite link is not valid');
    if (invite.acceptedAt) throw new HttpError(410, 'gone', 'This invite has already been used');
    const userId = c.get('user').id;
    // The link works for whoever holds it: we deliberately do not require the logged-in
    // user's email to match invite.email (the email is only a label for the owner).
    if (getRole(db, invite.tripId, userId)) return c.json({ tripId: invite.tripId, alreadyMember: true });
    const now = nowIso();
    tx(db, () => {
      db.prepare('INSERT INTO tripMembers (tripId, userId, role, joinedAt) VALUES (?, ?, ?, ?)').run(invite.tripId, userId, invite.role, now);
      db.prepare('UPDATE invites SET acceptedAt = ? WHERE id = ?').run(now, invite.id);
    });
    return c.json({ tripId: invite.tripId });
  });

  return r;
}
