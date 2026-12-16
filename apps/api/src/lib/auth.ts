import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { User } from '@wayfare/shared';
import type { Db } from '../db';
import { nowIso } from '../db';
import type { AppEnv } from '../env';
import { unauthorized } from './http';

export const SESSION_COOKIE = 'wf_session';
export const SESSION_DAYS = 30;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export function createSession(db: Db, userId: string): { token: string; expiresAt: string } {
  const token = randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
  db.prepare('INSERT INTO sessions (token, userId, expiresAt, createdAt) VALUES (?, ?, ?, ?)').run(token, userId, expiresAt, nowIso());
  return { token, expiresAt };
}

export function userForToken(db: Db, token: string | undefined): User | null {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.avatarColor FROM sessions s JOIN users u ON u.id = s.userId
       WHERE s.token = ? AND s.expiresAt > ?`,
    )
    .get(token, nowIso()) as User | undefined;
  return row ? { ...row } : null;
}

export function requireAuth(db: Db): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = userForToken(db, getCookie(c, SESSION_COOKIE));
    if (!user) throw unauthorized();
    c.set('user', user);
    await next();
  };
}

export function currentUser(c: Context<AppEnv>): User {
  return c.get('user');
}
