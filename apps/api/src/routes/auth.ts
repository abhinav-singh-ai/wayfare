import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { COVER_COLORS, loginSchema, signupSchema, type User } from '@wayfare/shared';
import { newId, nowIso, type Db } from '../db';
import type { AppEnv } from '../env';
import { createSession, hashPassword, requireAuth, SESSION_COOKIE, SESSION_DAYS, verifyPassword } from '../lib/auth';
import { HttpError, parseBody } from '../lib/http';

export function authRoutes(db: Db) {
  const r = new Hono<AppEnv>();

  const startSession = (c: Context<AppEnv>, userId: string) => {
    const { token } = createSession(db, userId);
    setCookie(c, SESSION_COOKIE, token, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: SESSION_DAYS * 86_400 });
  };

  r.post('/auth/login', async (c) => {
    const { email, password } = await parseBody(c, loginSchema);
    const row = db.prepare('SELECT id, email, name, avatarColor, passwordHash FROM users WHERE email = ?').get(email) as
      | (User & { passwordHash: string })
      | undefined;
    if (!row || !verifyPassword(password, row.passwordHash)) {
      throw new HttpError(401, 'invalid_credentials', 'That email and password do not match');
    }
    startSession(c, row.id);
    const { passwordHash: _ignored, ...user } = row;
    return c.json({ user: { ...user } });
  });

  r.post('/auth/signup', async (c) => {
    const { email, name, password } = await parseBody(c, signupSchema);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(409, 'email_taken', 'An account with that email already exists');
    }
    const user: User = { id: newId('usr'), email, name, avatarColor: COVER_COLORS[Math.floor(Math.random() * COVER_COLORS.length)]! };
    db.prepare('INSERT INTO users (id, email, name, passwordHash, avatarColor, createdAt) VALUES (?, ?, ?, ?, ?, ?)').run(
      user.id,
      user.email,
      user.name,
      hashPassword(password),
      user.avatarColor,
      nowIso(),
    );
    startSession(c, user.id);
    return c.json({ user }, 201);
  });

  r.post('/auth/logout', (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  r.get('/auth/me', requireAuth(db), (c) => c.json({ user: c.get('user') }));

  return r;
}
