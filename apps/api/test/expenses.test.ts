import { describe, expect, it } from 'vitest';
import { DEMO_TRIPS, DEMO_USERS, json, loginAs, makeTestApp } from './helpers';

const T = DEMO_TRIPS.lisbon;
const U = { maya: DEMO_USERS.maya.id, leo: DEMO_USERS.leo.id, priya: DEMO_USERS.priya.id, sam: DEMO_USERS.sam.id };
const base = { title: 'Taxi', originalAmountCents: 10000, originalCurrency: 'EUR', category: 'transport', paidBy: U.maya, spentOn: '2027-01-10' };

async function setup(who: keyof typeof DEMO_USERS = 'maya') {
  const { app } = makeTestApp();
  return { app, client: await loginAs(app, DEMO_USERS[who].email) };
}

const sum = (xs: { shareCents: number }[]) => xs.reduce((a, b) => a + b.shareCents, 0);

describe('expenses', () => {
  it('lists seeded expenses newest first with shares', async () => {
    const { client } = await setup();
    const { expenses } = await json(client.get(`/trips/${T}/expenses`));
    expect(expenses).toHaveLength(9);
    const dates = expenses.map((e: { spentOn: string }) => e.spentOn);
    expect(dates).toEqual([...dates].sort().reverse());
    for (const e of expenses) expect(sum(e.shares)).toBe(e.amountCents);
  });

  it('splits equally between participants', async () => {
    const { client } = await setup();
    const res = await client.post(`/trips/${T}/expenses`, { ...base, originalAmountCents: 9000, participants: [U.maya, U.leo, U.priya] });
    expect(res.status).toBe(201);
    const { expense } = await json(res);
    expect(expense.amountCents).toBe(9000);
    expect(expense.shares.map((s: { shareCents: number }) => s.shareCents)).toEqual([3000, 3000, 3000]);
    expect(sum(expense.shares)).toBe(9000);
  });

  it('validates custom splits sum to the original amount', async () => {
    const { client } = await setup();
    const bad = await client.post(`/trips/${T}/expenses`, {
      ...base,
      splitType: 'custom',
      customShares: [{ userId: U.maya, shareCents: 6000 }, { userId: U.leo, shareCents: 3000 }],
    });
    expect(bad.status).toBe(400);
    expect((await json(bad)).error.message).toMatch(/add up/);
    const ok = await client.post(`/trips/${T}/expenses`, {
      ...base,
      splitType: 'custom',
      customShares: [{ userId: U.maya, shareCents: 6000 }, { userId: U.leo, shareCents: 4000 }],
    });
    expect(ok.status).toBe(201);
    expect((await json(ok)).expense.shares).toEqual([
      { userId: U.maya, shareCents: 6000 },
      { userId: U.leo, shareCents: 4000 },
    ]);
  });

  it('converts foreign currency and keeps custom shares summing to the total', async () => {
    const { client } = await setup();
    const res = await client.post(`/trips/${T}/expenses`, { ...base, originalAmountCents: 4500, originalCurrency: 'GBP', participants: [U.maya, U.leo, U.priya] });
    const { expense } = await json(res);
    expect(expense.amountCents).toBe(5241); // 45 GBP -> 52.41 EUR
    expect(expense.originalAmountCents).toBe(4500);
    expect(expense.originalCurrency).toBe('GBP');
    expect(sum(expense.shares)).toBe(5241);

    const custom = await json(
      client.post(`/trips/${T}/expenses`, {
        ...base,
        originalAmountCents: 1000,
        originalCurrency: 'GBP',
        splitType: 'custom',
        customShares: [{ userId: U.maya, shareCents: 333 }, { userId: U.leo, shareCents: 333 }, { userId: U.priya, shareCents: 334 }],
      }),
    );
    expect(sum(custom.expense.shares)).toBe(custom.expense.amountCents);
  });

  it('rejects non-member payers and participants', async () => {
    const { client } = await setup();
    const stranger = await client.post(`/trips/${T}/expenses`, { ...base, participants: [U.maya, 'usr_nobody'] });
    expect(stranger.status).toBe(400);
    const payer = await client.post(`/trips/${T}/expenses`, { ...base, paidBy: 'usr_nobody', participants: [U.maya] });
    expect(payer.status).toBe(400);
    const empty = await client.post(`/trips/${T}/expenses`, { ...base, title: '', participants: [U.maya] });
    expect(empty.status).toBe(400);
  });

  it('keeps viewers read-only', async () => {
    const { client: sam } = await setup('sam');
    expect((await sam.get(`/trips/${T}/expenses`)).status).toBe(200);
    expect((await sam.get(`/trips/${T}/balances`)).status).toBe(200);
    expect((await sam.post(`/trips/${T}/expenses`, { ...base, participants: [U.sam] })).status).toBe(403);
    expect((await sam.post(`/trips/${T}/settlements`, { fromUserId: U.sam, toUserId: U.maya, amountCents: 100 })).status).toBe(403);
    const { expenses } = await json(sam.get(`/trips/${T}/expenses`));
    expect((await sam.patch(`/expenses/${expenses[0].id}`, { ...base, participants: [U.sam] })).status).toBe(403);
    expect((await sam.del(`/expenses/${expenses[0].id}`)).status).toBe(403);
  });

  it('hides expenses from non-members', async () => {
    const { client: priya } = await setup('priya');
    expect((await priya.get(`/trips/${DEMO_TRIPS.bigsur}/expenses`)).status).toBe(404);
  });

  it('edits (full replace) and deletes', async () => {
    const { client } = await setup();
    const { expense } = await json(client.post(`/trips/${T}/expenses`, { ...base, participants: [U.maya, U.leo] }));
    const res = await client.patch(`/expenses/${expense.id}`, { ...base, title: 'Big taxi', originalAmountCents: 9000, participants: [U.leo, U.priya, U.sam] });
    expect(res.status).toBe(200);
    const edited = (await json(res)).expense;
    expect(edited.title).toBe('Big taxi');
    expect(edited.shares).toEqual([
      { userId: U.leo, shareCents: 3000 },
      { userId: U.priya, shareCents: 3000 },
      { userId: U.sam, shareCents: 3000 },
    ]);
    expect((await client.del(`/expenses/${expense.id}`)).status).toBe(200);
    const { expenses } = await json(client.get(`/trips/${T}/expenses`));
    expect(expenses.find((e: { id: string }) => e.id === expense.id)).toBeUndefined();
    expect((await client.del(`/expenses/${expense.id}`)).status).toBe(404);
  });
});

describe('balances and settlements', () => {
  it('nets sum to zero and suggested transfers settle everyone', async () => {
    const { client } = await setup();
    const { balances, transfers, settlements } = await json(client.get(`/trips/${T}/balances`));
    expect(balances).toHaveLength(4);
    expect(balances.reduce((a: number, b: { netCents: number }) => a + b.netCents, 0)).toBe(0);
    expect(settlements).toHaveLength(1);
    const net = new Map<string, number>(balances.map((b: { userId: string; netCents: number }) => [b.userId, b.netCents]));
    for (const t of transfers) {
      expect(t.amountCents).toBeGreaterThan(0);
      net.set(t.fromUserId, net.get(t.fromUserId)! + t.amountCents);
      net.set(t.toUserId, net.get(t.toUserId)! - t.amountCents);
    }
    for (const v of net.values()) expect(v).toBe(0);
  });

  it('computes paid, owed and net per member', async () => {
    const { client } = await setup();
    const { balances } = await json(client.get(`/trips/${T}/balances`));
    for (const b of balances) {
      expect(typeof b.paidCents).toBe('number');
      expect(typeof b.owedCents).toBe('number');
    }
    const leo = balances.find((b: { userId: string }) => b.userId === U.leo);
    const maya = balances.find((b: { userId: string }) => b.userId === U.maya);
    expect(leo.netCents).toBe(leo.paidCents - leo.owedCents + 5000);
    expect(maya.netCents).toBe(maya.paidCents - maya.owedCents - 5000);
  });

  it('a settlement raises the sender and lowers the receiver', async () => {
    const { client } = await setup();
    const before = (await json(client.get(`/trips/${T}/balances`))).balances;
    const res = await client.post(`/trips/${T}/settlements`, { fromUserId: U.priya, toUserId: U.maya, amountCents: 1234 });
    expect(res.status).toBe(201);
    expect((await json(res)).settlement.amountCents).toBe(1234);
    const after = await json(client.get(`/trips/${T}/balances`));
    const get = (bs: { userId: string; netCents: number }[], id: string) => bs.find((b) => b.userId === id)!.netCents;
    expect(get(after.balances, U.priya)).toBe(get(before, U.priya) + 1234);
    expect(get(after.balances, U.maya)).toBe(get(before, U.maya) - 1234);
    expect(after.settlements[0].amountCents).toBe(1234);
    expect(after.balances.reduce((a: number, b: { netCents: number }) => a + b.netCents, 0)).toBe(0);
  });

  it('validates settlements', async () => {
    const { client } = await setup();
    expect((await client.post(`/trips/${T}/settlements`, { fromUserId: U.maya, toUserId: U.maya, amountCents: 100 })).status).toBe(400);
    expect((await client.post(`/trips/${T}/settlements`, { fromUserId: U.maya, toUserId: 'usr_nobody', amountCents: 100 })).status).toBe(400);
    expect((await client.post(`/trips/${T}/settlements`, { fromUserId: U.maya, toUserId: U.leo, amountCents: 0 })).status).toBe(400);
  });
});

describe('rates', () => {
  it('returns the fixed table to any logged-in user', async () => {
    const { app, client } = await setup('sam');
    const body = await json(client.get('/rates'));
    expect(body.base).toBe('USD');
    expect(body.rates.EUR).toBe(0.92);
    expect((await app.request('/api/rates')).status).toBe(401);
  });
});

describe('equal split rounding', () => {
  it('gives leftover cents to the first participants so shares sum to the total', async () => {
    const { client } = await setup();
    const res = await client.post(`/trips/${T}/expenses`, { ...base, originalAmountCents: 10000, participants: [U.maya, U.leo, U.priya] });
    expect(res.status).toBe(201);
    const { expense } = await json(res);
    expect(expense.shares.map((s: { shareCents: number }) => s.shareCents)).toEqual([3334, 3333, 3333]);
    expect(sum(expense.shares)).toBe(10000);
  });

  it('balances net to exactly zero after settling the suggested transfers', async () => {
    const { client } = await setup();
    await client.post(`/trips/${T}/expenses`, { ...base, originalAmountCents: 10000, participants: [U.maya, U.leo, U.priya] });
    const { balances, transfers } = await json(client.get(`/trips/${T}/balances`));
    for (const t of transfers) {
      expect((await client.post(`/trips/${T}/settlements`, t)).status).toBe(201);
    }
    const after = await json(client.get(`/trips/${T}/balances`));
    for (const b of after.balances) expect(b.netCents).toBe(0);
    expect(after.transfers).toEqual([]);
    expect(balances.reduce((a: number, b: { netCents: number }) => a + b.netCents, 0)).toBe(0);
  });
});
