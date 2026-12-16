import {
  CURRENCY_CODES,
  EXPENSE_CATEGORY_LABELS,
  convertCents,
  formatMoney,
  minorUnitDigits,
  parseMoneyInput,
  splitEqually,
  todayIso,
  type CreateExpenseInput,
  type CurrencyCode,
  type Expense,
  type ExpenseCategory,
  type Member,
  type Trip,
} from '@wayfare/shared';
import { Avatar, Button, ConfirmDialog, Field, Input, Modal, Select, SegmentedControl, cn, useToast } from '@wayfare/ui';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../../lib/api';
import { useDeleteExpense, useSaveExpense } from './hooks';
import { CATEGORY_ORDER } from './meta';

function clampDate(date: string, start: string, end: string) {
  return date < start ? start : date > end ? end : date;
}

/** Amount in minor units -> the string a person would type. */
function toInput(cents: number, currency: CurrencyCode) {
  return (cents / 10 ** minorUnitDigits(currency)).toFixed(minorUnitDigits(currency));
}

/** Shares are stored in the trip currency; turn them back into the expense's original currency for editing. */
function originalShares(expense: Expense, tripCurrency: CurrencyCode) {
  if (expense.originalCurrency === tripCurrency) return expense.shares.map((s) => ({ ...s }));
  const shares = expense.shares.map((s) => ({ userId: s.userId, shareCents: convertCents(s.shareCents, tripCurrency, expense.originalCurrency) }));
  const drift = expense.originalAmountCents - shares.reduce((a, s) => a + s.shareCents, 0);
  if (shares.length && drift) {
    const big = shares.reduce((bi, s, i) => (s.shareCents > shares[bi]!.shareCents ? i : bi), 0);
    shares[big]!.shareCents += drift;
  }
  return shares;
}

interface Props {
  open: boolean;
  onClose: () => void;
  trip: Trip;
  members: Member[];
  expense?: Expense | null;
  canDelete?: boolean;
}

export function ExpenseModal(props: Props) {
  const { open, onClose, expense } = props;
  return (
    <Modal open={open} onClose={onClose} title={expense ? 'Edit expense' : 'Add expense'} size="lg" testId="expense-modal">
      {open && <ExpenseFormBody key={expense?.id ?? 'new'} {...props} />}
    </Modal>
  );
}

function ExpenseFormBody({ onClose, trip, members, expense, canDelete }: Props) {
  const toast = useToast();
  const del = useDeleteExpense(trip.id);
  const [confirming, setConfirming] = useState(false);
  const save = useSaveExpense(trip.id, expense?.id);
  const tripCur = trip.currency;

  const [title, setTitle] = useState(expense?.title ?? '');
  const [currency, setCurrency] = useState<CurrencyCode>(expense?.originalCurrency ?? tripCur);
  const [amount, setAmount] = useState(expense ? toInput(expense.originalAmountCents, expense.originalCurrency) : '');
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'food');
  const [paidBy, setPaidBy] = useState(expense?.paidBy ?? members[0]?.id ?? '');
  const [spentOn, setSpentOn] = useState(expense?.spentOn ?? clampDate(todayIso(), trip.startDate, trip.endDate));
  const [splitType, setSplitType] = useState<'equal' | 'custom'>(expense?.splitType ?? 'equal');
  const [participants, setParticipants] = useState<string[]>(expense ? expense.shares.map((s) => s.userId) : members.map((m) => m.id));
  const [custom, setCustom] = useState<Record<string, string>>(() =>
    expense?.splitType === 'custom'
      ? Object.fromEntries(originalShares(expense, tripCur).map((s) => [s.userId, toInput(s.shareCents, expense.originalCurrency)]))
      : {},
  );

  const originalCents = parseMoneyInput(amount, currency);
  const validAmount = originalCents !== null && originalCents > 0;
  const converted = validAmount ? convertCents(originalCents, currency, tripCur) : 0;
  const foreign = currency !== tripCur;

  const customCents = Object.fromEntries(members.map((m) => [m.id, parseMoneyInput(custom[m.id] ?? '', currency) ?? 0]));
  const assigned = Object.values(customCents).reduce((a, b) => a + b, 0);
  const left = validAmount ? originalCents - assigned : 0;

  const orderedParticipants = members.filter((m) => participants.includes(m.id));
  const equalShares = splitEqually(converted, orderedParticipants.length);

  const canSave =
    title.trim().length > 0 && validAmount && !save.isPending && (splitType === 'equal' ? orderedParticipants.length > 0 : left === 0 && assigned > 0);

  const fields = save.error instanceof ApiError ? save.error.fields : {};
  const generalError = save.error && Object.keys(fields).length === 0 ? save.error.message : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave || originalCents === null) return;
    const body: CreateExpenseInput = {
      title: title.trim(),
      originalAmountCents: originalCents,
      originalCurrency: currency,
      category,
      paidBy,
      spentOn,
      splitType,
      ...(splitType === 'equal'
        ? { participants: orderedParticipants.map((m) => m.id) }
        : { customShares: members.filter((m) => customCents[m.id]! > 0).map((m) => ({ userId: m.id, shareCents: customCents[m.id]! })) }),
    };
    save.mutate(body, {
      onSuccess: () => {
        toast({ title: expense ? 'Expense updated' : 'Expense added', description: body.title, tone: 'success' });
        onClose();
      },
    });
  };

  const toggle = (id: string) => setParticipants((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const fmtOrig = (c: number) => formatMoney(c, currency);

  return (
    <form data-testid="expense-form" onSubmit={submit} className="space-y-4" noValidate>
      <Field label="What was it for?" error={fields.title}>
        {(p) => <Input {...p} name="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Dinner at Taberna" autoFocus maxLength={100} />}
      </Field>

      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <Field label="Amount" error={fields.originalAmountCents ?? (amount && !validAmount ? 'Enter an amount like 12.50' : null)}>
          {(p) => <Input {...p} name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />}
        </Field>
        <Field label="Currency" error={fields.originalCurrency}>
          {(p) => (
            <Select {...p} name="currency" value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
              {CURRENCY_CODES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      {foreign && (
        <p className="-mt-2 rounded-lg bg-sky/10 px-3 py-2 text-xs font-medium text-sky" data-testid="converted-preview">
          {validAmount ? `${fmtOrig(originalCents)} ≈ ${formatMoney(converted, tripCur)}` : `Enter an amount to convert to ${tripCur}`} at the fixed trip rate
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Category" error={fields.category}>
          {(p) => (
            <Select {...p} value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
              {CATEGORY_ORDER.map((c) => (
                <option key={c} value={c}>
                  {EXPENSE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Paid by" error={fields.paidBy}>
          {(p) => (
            <Select {...p} value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Date" error={fields.spentOn}>
          {(p) => <Input {...p} type="date" value={spentOn} onChange={(e) => setSpentOn(e.target.value)} />}
        </Field>
      </div>

      <fieldset className="space-y-3 rounded-2xl border border-line bg-paper/50 p-4">
        <div className="flex items-center justify-between gap-3">
          <legend className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Split</legend>
          <SegmentedControl
            label="Split type"
            value={splitType}
            onChange={setSplitType}
            options={[
              { value: 'equal', label: 'Equal' },
              { value: 'custom', label: 'Custom' },
            ]}
          />
        </div>

        {splitType === 'equal' ? (
          <>
            <ul className="grid gap-2 sm:grid-cols-2" aria-label="Who shares this expense">
              {members.map((m) => {
                const on = participants.includes(m.id);
                const idx = orderedParticipants.findIndex((x) => x.id === m.id);
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(m.id)}
                      data-testid={`split-chip-${m.id}`}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-full border px-2.5 py-1.5 text-sm transition-colors',
                        on ? 'border-ink bg-ink text-paper' : 'border-line bg-card text-muted hover:border-ink/30',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Avatar name={m.name} color={m.avatarColor} size={22} className={on ? '' : 'opacity-50'} />
                        <span className="truncate font-semibold">{m.name.split(' ')[0]}</span>
                      </span>
                      <span className="tabular-nums text-xs">{on && validAmount ? formatMoney(equalShares[idx] ?? 0, tripCur) : '—'}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {fields.participants && (
              <p role="alert" className="text-xs font-medium text-danger">
                {fields.participants}
              </p>
            )}
            {orderedParticipants.length === 0 && <p className="text-xs text-danger">Choose at least one person.</p>}
          </>
        ) : (
          <>
            <ul className="space-y-2" aria-label="Custom amounts">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar name={m.name} color={m.avatarColor} size={24} />
                  <span className="flex-1 truncate text-sm font-semibold">{m.name}</span>
                  <Input
                    aria-label={`${m.name} share in ${currency}`}
                    inputMode="decimal"
                    className="w-28 text-right tabular-nums"
                    placeholder="0.00"
                    value={custom[m.id] ?? ''}
                    onChange={(e) => setCustom((c) => ({ ...c, [m.id]: e.target.value }))}
                  />
                </li>
              ))}
            </ul>
            <p
              data-testid="split-remaining"
              role="status"
              className={cn('text-sm font-semibold', !validAmount ? 'text-muted' : left === 0 ? 'text-moss' : left < 0 ? 'text-danger' : 'text-accent')}
            >
              {!validAmount ? 'Enter the amount first' : left === 0 ? 'Fully assigned' : left > 0 ? `${fmtOrig(left)} left to assign` : `${fmtOrig(-left)} over`}
            </p>
            {(fields.customShares || fields.participants) && (
              <p role="alert" className="text-xs font-medium text-danger">
                {fields.customShares ?? fields.participants}
              </p>
            )}
          </>
        )}
      </fieldset>

      {generalError && (
        <p role="alert" className="text-sm font-medium text-danger">
          {generalError}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
        {expense && canDelete && (
          <Button variant="ghost" className="mr-auto text-danger hover:bg-danger/10" onClick={() => setConfirming(true)} data-testid="expense-delete">
            Delete
          </Button>
        )}
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="accent" disabled={!canSave} loading={save.isPending} data-testid="expense-save">
          {expense ? 'Save changes' : 'Add expense'}
        </Button>
      </div>

      {expense && (
        <ConfirmDialog
          open={confirming}
          onClose={() => setConfirming(false)}
          loading={del.isPending}
          danger
          title="Delete this expense?"
          body={`“${expense.title}” will be removed and balances recalculated.`}
          confirmLabel="Delete expense"
          onConfirm={() =>
            del.mutate(expense.id, {
              onSuccess: () => {
                toast({ title: 'Expense deleted', description: expense.title, tone: 'success' });
                setConfirming(false);
                onClose();
              },
              onError: (e) => toast({ title: 'Could not delete', description: e.message, tone: 'error' }),
            })
          }
        />
      )}
    </form>
  );
}
