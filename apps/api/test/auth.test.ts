import { describe, expect, it } from 'vitest';
import { json, makeTestApp } from './helpers';

function signup(app: ReturnType<typeof makeTestApp>['app'], body: unknown) {
  return app.request('/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

describe('signup', () => {
  it('creates an account and sets a working session cookie', async () => {
    const { app } = makeTestApp();
    const res = await signup(app, { email: 'new@example.com', name: 'New Person', password: 'longenough1' });
    expect(res.status).toBe(201);
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
    expect(cookie).toMatch(/^wf_session=.+/);
    expect((await json(res)).user.name).toBe('New Person');
    const me = await app.request('/api/auth/me', { headers: { cookie } });
    expect(me.status).toBe(200);
    expect((await json(me)).user.email).toBe('new@example.com');
  });

  it('rejects a duplicate email with 409, ignoring case', async () => {
    const { app } = makeTestApp();
    const res = await signup(app, { email: 'MAYA@wayfare.dev', name: 'Impostor', password: 'longenough1' });
    expect(res.status).toBe(409);
    expect((await json(res)).error.code).toBe('email_taken');
  });

  it('rejects a short password with a field error', async () => {
    const { app } = makeTestApp();
    const res = await signup(app, { email: 'short@example.com', name: 'Short', password: 'abc' });
    expect(res.status).toBe(400);
    expect((await json(res)).error.details.fields.password).toBeTruthy();
  });

  it('normalises the email to lowercase and trims it', async () => {
    const { app } = makeTestApp();
    const res = await signup(app, { email: '  Mixed.Case@Example.COM ', name: 'Mixed', password: 'longenough1' });
    expect(res.status).toBe(201);
    expect((await json(res)).user.email).toBe('mixed.case@example.com');
    const login = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'MIXED.case@example.com', password: 'longenough1' }),
    });
    expect(login.status).toBe(200);
  });
});
