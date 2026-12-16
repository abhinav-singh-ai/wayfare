import { EXPENSE_CATEGORY_LABELS, formatDay, formatMoney, type BalancesResponse, type Expense, type ExpenseCategory } from '@wayfare/shared';
import { Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Select, Skeleton, cn, useToast } from '@wayfare/ui';
import { Plus, Receipt } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useUser } from '../../lib/auth';
import { useTripContext } from '../../lib/trips';
import { BalancesCard } from './BalancesCard';
import { CategoryChart, DayChart } from './Charts';
import { ExpenseModal } from './ExpenseForm';
import { useBalances, useCreateSettlement, useExpenses } from './hooks';
import { CATEGORY_COLORS, CATEGORY_ICONS, CATEGORY_ORDER } from './meta';

export default function ExpensesPage() {
  const { trip, members, canEdit, memberById } = useTripContext();
  const me = useUser();
  const toast = useToast();
  const expensesQ = useExpenses(trip.id);
  const balancesQ = useBalances(trip.id);
  const settle = useCreateSettlement(trip.id);

  const [category, setCategory] = useState<ExpenseCategory | 'all'>('all');
  const [person, setPerson] = useState<string>('all');
  const [editing, setEditing] = useState<Expense | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [settling, setSettling] = useState<BalancesResponse['transfers'][number] | null>(null);

  const expenses = expensesQ.data;
  const cur = trip.currency;

  const groups = useMemo(() => {
    const filtered = (expenses ?? []).filter(
      (e) => (category === 'all' || e.category === category) && (person === 'all' || e.paidBy === person || e.shares.some((s) => s.userId === person)),
    );
    const byDate = new Map<string, Expense[]>();
    for (const e of filtered) byDate.set(e.spentOn, [...(byDate.get(e.spentOn) ?? []), e]);
    return { filtered, days: [...byDate.entries()] };
  }, [expenses, category, person]);

  if (expensesQ.isLoading || balancesQ.isLoading) return <PageSkeleton />;
  if (expensesQ.error || balancesQ.error || !expenses || !balancesQ.data) {
    const err = (expensesQ.error ?? balancesQ.error) as Error | null;
    return (
      <ErrorState
        title="Could not load expenses"
        message={err?.message}
        onRetry={() => {
          void expensesQ.refetch();
          void balancesQ.refetch();
        }}
      />
    );
  }

  const balances = balancesQ.data;
  const total = expenses.reduce((s, e) => s + e.amountCents, 0);
  const myShare = expenses.reduce((s, e) => s + (e.shares.find((x) => x.userId === me.id)?.shareCents ?? 0), 0);
  const myNet = balances.balances.find((b) => b.userId === me.id)?.netCents ?? 0;
  const nameOf = (id: string) => memberById(id)?.name ?? 'Someone';
  const first = (id: string) => nameOf(id).split(' ')[0];

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (e: Expense) => {
    setEditing(e);
    setFormOpen(true);
  };

  const confirmSettle = () => {
    if (!settling) return;
    settle.mutate(
      { fromUserId: settling.fromUserId, toUserId: settling.toUserId, amountCents: settling.amountCents },
      {
        onSuccess: () => {
          toast({ title: 'Settled up', description: `${first(settling.fromUserId)} paid ${first(settling.toUserId)} ${formatMoney(settling.amountCents, cur)}`, tone: 'success' });
          setSettling(null);
        },
        onError: (e) => toast({ title: 'Could not record payment', description: e.message, tone: 'error' }),
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Expenses</p>
          <h2 className="font-display text-3xl leading-tight">Money, sorted</h2>
        </div>
        {canEdit && (
          <Button variant="accent" icon={<Plus className="size-4" />} onClick={openNew} data-testid="add-expense">
            Add expense
          </Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total spent">
          <span data-testid="expenses-total">{formatMoney(total, cur)}</span>
          <span className="text-sm font-medium text-muted">{expenses.length} expense{expenses.length === 1 ? '' : 's'}</span>
        </StatCard>
        <StatCard label="Your share">
          <span data-testid="expenses-your-share">{formatMoney(myShare, cur)}</span>
          <span className="text-sm font-medium text-muted">You paid {formatMoney(balances.balances.find((b) => b.userId === me.id)?.paidCents ?? 0, cur)}</span>
        </StatCard>
        <StatCard label="Your balance">
          <span data-testid="expenses-balance" className={cn(myNet > 0 ? 'text-moss' : myNet < 0 ? 'text-accent' : 'text-ink')}>
            {myNet > 0 ? `You're owed ${formatMoney(myNet, cur)}` : myNet < 0 ? `You owe ${formatMoney(-myNet, cur)}` : 'All square'}
          </span>
        </StatCard>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-label="Expense list" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select aria-label="Filter by category" className="w-auto min-w-40" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory | 'all')}>
              <option value="all">All categories</option>
              {CATEGORY_ORDER.map((c) => (
                <option key={c} value={c}>
                  {EXPENSE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
            <Select aria-label="Filter by person" className="w-auto min-w-40" value={person} onChange={(e) => setPerson(e.target.value)}>
              <option value="all">Everyone</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
            {(category !== 'all' || person !== 'all') && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setCategory('all');
                  setPerson('all');
                }}
              >
                Clear filters
              </Button>
            )}
          </div>

          {expenses.length === 0 ? (
            <EmptyState
              icon={<Receipt className="size-8" />}
              title="No expenses yet"
              body={canEdit ? 'Log the first thing someone paid for and Wayfare will keep track of who owes whom.' : 'Nothing has been logged on this trip yet.'}
              action={
                canEdit ? (
                  <Button variant="accent" icon={<Plus className="size-4" />} onClick={openNew}>
                    Add expense
                  </Button>
                ) : undefined
              }
            />
          ) : groups.filtered.length === 0 ? (
            <EmptyState title="Nothing matches" body="Try a different category or person." />
          ) : (
            <div className="space-y-5">
              {groups.days.map(([date, items]) => (
                <div key={date} className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{formatDay(date)}</h3>
                  <ul className="space-y-2">
                    {items.map((e) => {
                      const Icon = CATEGORY_ICONS[e.category];
                      const payer = memberById(e.paidBy);
                      const mine = e.shares.find((s) => s.userId === me.id)?.shareCents;
                      const foreign = e.originalCurrency !== cur;
                      const body = (
                        <>
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl text-white" style={{ backgroundColor: CATEGORY_COLORS[e.category] }}>
                            <Icon className="size-5" aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{e.title}</span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                              {payer && <Avatar name={payer.name} color={payer.avatarColor} size={18} className="ring-0" />}
                              Paid by {payer ? first(payer.id) : 'someone'}
                              <Badge>{e.splitType === 'equal' ? `split ${e.shares.length}` : 'custom split'}</Badge>
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block font-semibold tabular-nums">{formatMoney(e.amountCents, cur)}</span>
                            {foreign && (
                              <span className="block text-xs text-muted tabular-nums">
                                {formatMoney(e.originalAmountCents, e.originalCurrency)} → {formatMoney(e.amountCents, cur)}
                              </span>
                            )}
                            <span className="block text-xs text-muted tabular-nums">{mine !== undefined ? `Your share ${formatMoney(mine, cur)}` : 'Not in this split'}</span>
                          </span>
                        </>
                      );
                      const cls = 'flex w-full items-center gap-3 rounded-2xl border border-line bg-card p-3 text-left';
                      return (
                        <li key={e.id} data-testid={`expense-row-${e.id}`}>
                          {canEdit ? (
                            <button type="button" onClick={() => openEdit(e)} aria-label={`Edit ${e.title}`} className={cn(cls, 'transition-colors hover:border-ink/30 hover:bg-sand/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent')}>
                              {body}
                            </button>
                          ) : (
                            <div className={cls}>{body}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <BalancesCard data={balances} members={members} currency={cur} canEdit={canEdit} onSettle={setSettling} />
          <CategoryChart expenses={expenses} currency={cur} />
          <DayChart expenses={expenses} trip={trip} />
        </aside>
      </div>

      <ExpenseModal open={formOpen} onClose={() => setFormOpen(false)} trip={trip} members={members} expense={editing} canDelete={canEdit} />

      <ConfirmDialog
        open={!!settling}
        onClose={() => setSettling(null)}
        onConfirm={confirmSettle}
        loading={settle.isPending}
        title="Record this payment?"
        confirmLabel="Settle up"
        body={settling && `${nameOf(settling.fromUserId)} pays ${nameOf(settling.toUserId)} ${formatMoney(settling.amountCents, cur)}. This is logged as a settlement and balances update.`}
      />
    </div>
  );
}

function StatCard({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Card className="flex flex-col gap-1 p-5">
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{label}</p>
      <div className="flex flex-col font-display text-3xl leading-tight [&>span:first-child]:font-semibold">{children}</div>
    </Card>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading expenses">
      <Skeleton className="h-12 w-64" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    </div>
  );
}
