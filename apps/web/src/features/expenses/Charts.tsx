import { EXPENSE_CATEGORY_LABELS, formatMoney, tripLength, daysBetween, type CurrencyCode, type Expense, type Trip } from '@wayfare/shared';
import { Card } from '@wayfare/ui';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CATEGORY_COLORS, CATEGORY_ORDER } from './meta';

const TOOLTIP_STYLE = { borderRadius: 12, border: '1px solid var(--color-line)', background: 'var(--color-card)', color: 'var(--color-ink)', fontSize: 12, boxShadow: 'none' };

export function CategoryChart({ expenses, currency }: { expenses: Expense[]; currency: CurrencyCode }) {
  const data = CATEGORY_ORDER.map((c) => ({
    key: c,
    name: EXPENSE_CATEGORY_LABELS[c],
    value: expenses.filter((e) => e.category === c).reduce((s, e) => s + e.amountCents, 0),
  })).filter((d) => d.value > 0);
  const total = data.reduce((s, d) => s + d.value, 0);

  return (
    <Card as="section" className="space-y-3 p-5" aria-label="Spend by category" data-testid="chart-category">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">By category</p>
        <h2 className="font-display text-2xl leading-tight">Where it went</h2>
      </div>
      {data.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Nothing to chart yet.</p>
      ) : (
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <div className="relative size-40 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius={50} outerRadius={74} paddingAngle={2} stroke="none">
                  {data.map((d) => (
                    <Cell key={d.key} fill={CATEGORY_COLORS[d.key]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => formatMoney(Number(v), currency)} contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="w-full flex-1 space-y-1.5 text-sm">
            {data.map((d) => (
              <li key={d.key} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[d.key] }} aria-hidden />
                  {d.name}
                  <span className="text-xs text-muted">{Math.round((d.value / total) * 100)}%</span>
                </span>
                <span className="font-semibold tabular-nums">{formatMoney(d.value, currency)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export function DayChart({ expenses, trip }: { expenses: Expense[]; trip: Trip }) {
  const days = tripLength(trip.startDate, trip.endDate);
  const buckets = Array.from({ length: days }, (_, i) => ({ label: `Day ${i + 1}`, value: 0 }));
  let before = 0;
  let after = 0;
  for (const e of expenses) {
    const idx = daysBetween(trip.startDate, e.spentOn);
    if (idx < 0) before += e.amountCents;
    else if (idx >= days) after += e.amountCents;
    else buckets[idx]!.value += e.amountCents;
  }
  const data = [...(before ? [{ label: 'Before', value: before }] : []), ...buckets, ...(after ? [{ label: 'After', value: after }] : [])];
  const empty = data.every((d) => d.value === 0);

  return (
    <Card as="section" className="space-y-3 p-5" aria-label="Spend by day" data-testid="chart-days">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">By day</p>
        <h2 className="font-display text-2xl leading-tight">Daily spend</h2>
      </div>
      {empty ? (
        <p className="py-6 text-center text-sm text-muted">Nothing to chart yet.</p>
      ) : (
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#E4DAC8' }} tick={{ fontSize: 11, fill: '#6B6258' }} interval={0} />
              <YAxis hide />
              <Tooltip cursor={{ fill: 'rgba(235,225,207,0.5)' }} formatter={(v) => [formatMoney(Number(v), trip.currency), 'Spent']} contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="value" fill="#C8553D" radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
