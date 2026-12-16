import { Hono } from 'hono';
import {
  RATES_PER_USD,
  convertCents,
  createExpenseSchema,
  formatMoney,
  minorUnitDigits,
  createSettlementSchema,
  type Balance,
  type BalancesResponse,
  type CurrencyCode,
  type Expense,
  type ExpenseShare,
  type Settlement,
  type SuggestedTransfer,
  type Trip,
} from '@wayfare/shared';
import { newId, nowIso, tx, type Db } from '../db';
import type { AppEnv } from '../env';
import { badRequest, parseBody } from '../lib/http';
import { listMembers, requireRoleForChild, requireTripRole } from '../lib/permissions';

// Expenses, balances, settlements and the fixed currency rate table.
// Money is integer minor units. `amountCents` and shares are in the trip currency.

type ExpenseRow = Omit<Expense, 'shares'>;
type ExpenseInput = ReturnType<typeof createExpenseSchema.parse>;

const EXPENSE_COLUMNS =
  'id, tripId, title, amountCents, originalAmountCents, originalCurrency, category, paidBy, spentOn, splitType, createdBy, createdAt';

function loadExpenses(db: Db, tripId: string, onlyId?: string): Expense[] {
  const rows = db
    .prepare(
      `SELECT ${EXPENSE_COLUMNS} FROM expenses WHERE tripId = ? ${onlyId ? 'AND id = ?' : ''}
       ORDER BY spentOn DESC, createdAt DESC, id DESC`,
    )
    .all(...(onlyId ? [tripId, onlyId] : [tripId])) as unknown as ExpenseRow[];
  const shareRows = db
    .prepare('SELECT s.expenseId, s.userId, s.shareCents FROM expenseShares s JOIN expenses e ON e.id = s.expenseId WHERE e.tripId = ? ORDER BY s.rowid')
    .all(tripId) as unknown as (ExpenseShare & { expenseId: string })[];
  const byExpense = new Map<string, ExpenseShare[]>();
  for (const s of shareRows) {
    const list = byExpense.get(s.expenseId) ?? [];
    list.push({ userId: s.userId, shareCents: s.shareCents });
    byExpense.set(s.expenseId, list);
  }
  return rows.map((r) => ({ ...r, shares: byExpense.get(r.id) ?? [] }));
}

/** Work out the stored shares (trip currency) for a request, validating membership and custom totals. */
function computeShares(input: ExpenseInput, trip: Trip, memberIds: Set<string>, amountCents: number): ExpenseShare[] {
  if (!memberIds.has(input.paidBy)) throw badRequest('The payer must be a member of this trip', { fields: { paidBy: 'Pick a trip member' } });

  if (input.splitType === 'equal') {
    const ids = [...new Set(input.participants ?? [])];
    if (ids.length === 0) throw badRequest('Choose who shares this expense', { fields: { participants: 'Choose who shares this expense' } });
    if (ids.some((id) => !memberIds.has(id))) {
      throw badRequest('Everyone sharing an expense must be a member of this trip', { fields: { participants: 'Only trip members can share an expense' } });
    }
    const each = Math.floor(amountCents / ids.length);
    return ids.map((userId) => ({ userId, shareCents: each }));
  }

  const custom = input.customShares ?? [];
  const ids = custom.map((s) => s.userId);
  if (new Set(ids).size !== ids.length) throw badRequest('Each person can only appear once in a custom split', { fields: { customShares: 'Duplicate person in split' } });
  if (ids.some((id) => !memberIds.has(id))) {
    throw badRequest('Everyone sharing an expense must be a member of this trip', { fields: { customShares: 'Only trip members can share an expense' } });
  }
  const total = custom.reduce((sum, s) => sum + s.shareCents, 0);
  if (total !== input.originalAmountCents) {
    const diff = input.originalAmountCents - total;
    const msg = `Custom shares must add up to the expense amount (${formatMoney(Math.abs(diff), input.originalCurrency)} ${diff > 0 ? 'left to assign' : 'over'})`;
    throw badRequest(msg, { fields: { customShares: msg } });
  }
  const shares = custom.map((s) => ({ userId: s.userId, shareCents: convertCents(s.shareCents, input.originalCurrency, trip.currency) }));
  // Rounding can drift by a cent or two; put the difference on the largest share.
  const drift = amountCents - shares.reduce((sum, s) => sum + s.shareCents, 0);
  if (drift !== 0) {
    let largest = 0;
    shares.forEach((s, i) => {
      if (s.shareCents > shares[largest]!.shareCents) largest = i;
    });
    shares[largest]!.shareCents += drift;
  }
  return shares;
}

function writeShares(db: Db, expenseId: string, shares: ExpenseShare[]) {
  const ins = db.prepare('INSERT INTO expenseShares (expenseId, userId, shareCents) VALUES (?, ?, ?)');
  for (const s of shares) ins.run(expenseId, s.userId, s.shareCents);
}

/** Greedy settle-up: the largest debtor pays the largest creditor until everyone is square. */
export function suggestTransfers(balances: Pick<Balance, 'userId' | 'netCents'>[]): SuggestedTransfer[] {
  const debtors = balances.filter((b) => b.netCents < 0).map((b) => ({ id: b.userId, left: -b.netCents }));
  const creditors = balances.filter((b) => b.netCents > 0).map((b) => ({ id: b.userId, left: b.netCents }));
  const transfers: SuggestedTransfer[] = [];
  const largest = <T extends { left: number }>(xs: T[]) => xs.reduce<T | null>((best, x) => (x.left > 0 && (!best || x.left > best.left) ? x : best), null);
  for (;;) {
    const d = largest(debtors);
    const c = largest(creditors);
    if (!d || !c) break;
    const amount = Math.min(d.left, c.left);
    transfers.push({ fromUserId: d.id, toUserId: c.id, amountCents: amount });
    d.left -= amount;
    c.left -= amount;
  }
  return transfers;
}

/** Quote a CSV field when it contains a comma, quote or line break. */
export function csvField(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Minor units to a plain decimal string in the currency's own precision (no symbol, no grouping). */
function decimal(cents: number, currency: CurrencyCode): string {
  const digits = minorUnitDigits(currency);
  return (cents / 10 ** digits).toFixed(digits);
}

function slugify(name: string): string {
  return (
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'trip'
  );
}

export function expenseRoutes(db: Db) {
  const r = new Hono<AppEnv>();

  r.get('/rates', (c) => c.json({ base: 'USD' as const, rates: RATES_PER_USD }));

  r.get('/trips/:tripId/expenses', (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'viewer');
    return c.json({ expenses: loadExpenses(db, trip.id) });
  });

  r.get('/trips/:tripId/expenses.csv', (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'viewer');
    const members = listMembers(db, trip.id);
    // One share column per member, named after their first name. Repeated first names get a numeric suffix.
    const seen = new Map<string, number>();
    const shareColumns = members.map((m) => {
      const first = slugify(m.name.trim().split(/\s+/)[0] ?? '').replace(/-/g, '_');
      const n = (seen.get(first) ?? 0) + 1;
      seen.set(first, n);
      return { userId: m.id, header: `share_${n === 1 ? first : `${first}_${n}`}` };
    });
    const names = new Map(members.map((m) => [m.id, m.name]));
    const header = ['date', 'title', 'category', 'paid_by', 'amount', 'currency', 'original_amount', 'original_currency', 'split_type', ...shareColumns.map((s) => s.header)];
    const lines = [header.join(',')];
    for (const e of loadExpenses(db, trip.id).reverse()) {
      const shareByUser = new Map(e.shares.map((s) => [s.userId, s.shareCents]));
      lines.push(
        [
          e.spentOn,
          e.title,
          e.category,
          names.get(e.paidBy) ?? e.paidBy,
          decimal(e.amountCents, trip.currency),
          trip.currency,
          decimal(e.originalAmountCents, e.originalCurrency),
          e.originalCurrency,
          e.splitType,
          ...shareColumns.map((s) => decimal(shareByUser.get(s.userId) ?? 0, trip.currency)),
        ]
          .map(csvField)
          .join(','),
      );
    }
    return new Response(lines.join('\r\n') + '\r\n', {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${slugify(trip.name)}-expenses.csv"`,
      },
    });
  });

  r.post('/trips/:tripId/expenses', async (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'editor');
    const input = await parseBody(c, createExpenseSchema);
    const memberIds = new Set(listMembers(db, trip.id).map((m) => m.id));
    const amountCents = convertCents(input.originalAmountCents, input.originalCurrency as CurrencyCode, trip.currency);
    const shares = computeShares(input, trip, memberIds, amountCents);
    const id = newId('exp');
    tx(db, () => {
      db.prepare(
        `INSERT INTO expenses (${EXPENSE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, trip.id, input.title, amountCents, input.originalAmountCents, input.originalCurrency, input.category, input.paidBy, input.spentOn, input.splitType, c.get('user').id, nowIso());
      writeShares(db, id, shares);
    });
    return c.json({ expense: loadExpenses(db, trip.id, id)[0] }, 201);
  });

  r.patch('/expenses/:id', async (c) => {
    const id = c.req.param('id');
    const { trip } = requireRoleForChild(db, c, 'expenses', id, 'editor');
    const input = await parseBody(c, createExpenseSchema);
    const memberIds = new Set(listMembers(db, trip.id).map((m) => m.id));
    const amountCents = convertCents(input.originalAmountCents, input.originalCurrency as CurrencyCode, trip.currency);
    const shares = computeShares(input, trip, memberIds, amountCents);
    tx(db, () => {
      db.prepare(
        `UPDATE expenses SET title = ?, amountCents = ?, originalAmountCents = ?, originalCurrency = ?, category = ?, paidBy = ?, spentOn = ?, splitType = ? WHERE id = ?`,
      ).run(input.title, amountCents, input.originalAmountCents, input.originalCurrency, input.category, input.paidBy, input.spentOn, input.splitType, id);
      db.prepare('DELETE FROM expenseShares WHERE expenseId = ?').run(id);
      writeShares(db, id, shares);
    });
    return c.json({ expense: loadExpenses(db, trip.id, id)[0] });
  });

  r.delete('/expenses/:id', (c) => {
    const id = c.req.param('id');
    requireRoleForChild(db, c, 'expenses', id, 'editor');
    tx(db, () => {
      db.prepare('DELETE FROM expenseShares WHERE expenseId = ?').run(id);
      db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    });
    return c.json({ ok: true });
  });

  r.get('/trips/:tripId/balances', (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'viewer');
    const members = listMembers(db, trip.id);
    const paid = new Map<string, number>();
    const owed = new Map<string, number>();
    const net = new Map<string, number>();
    for (const m of members) {
      paid.set(m.id, 0);
      owed.set(m.id, 0);
      net.set(m.id, 0);
    }
    for (const e of loadExpenses(db, trip.id)) {
      paid.set(e.paidBy, (paid.get(e.paidBy) ?? 0) + e.amountCents);
      for (const s of e.shares) owed.set(s.userId, (owed.get(s.userId) ?? 0) + s.shareCents);
    }
    const settlements = db
      .prepare('SELECT id, tripId, fromUserId, toUserId, amountCents, createdAt FROM settlements WHERE tripId = ? ORDER BY createdAt DESC, rowid DESC')
      .all(trip.id) as unknown as Settlement[];
    for (const id of paid.keys()) net.set(id, (paid.get(id) ?? 0) - (owed.get(id) ?? 0));
    for (const s of settlements) {
      net.set(s.fromUserId, (net.get(s.fromUserId) ?? 0) + s.amountCents);
      net.set(s.toUserId, (net.get(s.toUserId) ?? 0) - s.amountCents);
    }
    const balances: Balance[] = [...new Set([...paid.keys(), ...owed.keys(), ...net.keys()])].map((userId) => ({
      userId,
      paidCents: paid.get(userId) ?? 0,
      owedCents: owed.get(userId) ?? 0,
      netCents: net.get(userId) ?? 0,
    }));
    const body: BalancesResponse = { balances, transfers: suggestTransfers(balances), settlements: settlements.map((s) => ({ ...s })) };
    return c.json(body);
  });

  r.post('/trips/:tripId/settlements', async (c) => {
    const { trip } = requireTripRole(db, c, c.req.param('tripId'), 'editor');
    const input = await parseBody(c, createSettlementSchema);
    const memberIds = new Set(listMembers(db, trip.id).map((m) => m.id));
    if (input.fromUserId === input.toUserId) throw badRequest('Choose two different people', { fields: { toUserId: 'Choose two different people' } });
    if (!memberIds.has(input.fromUserId) || !memberIds.has(input.toUserId)) {
      throw badRequest('Both people must be members of this trip', { fields: { toUserId: 'Both people must be trip members' } });
    }
    const settlement: Settlement = { id: newId('set'), tripId: trip.id, ...input, createdAt: nowIso() };
    db.prepare('INSERT INTO settlements (id, tripId, fromUserId, toUserId, amountCents, createdAt) VALUES (?, ?, ?, ?, ?, ?)').run(
      settlement.id,
      trip.id,
      input.fromUserId,
      input.toUserId,
      input.amountCents,
      settlement.createdAt,
    );
    return c.json({ settlement }, 201);
  });

  return r;
}
