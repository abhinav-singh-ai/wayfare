import { formatDay, formatMoney, type BalancesResponse, type CurrencyCode, type Member } from '@wayfare/shared';
import { Avatar, Badge, Button, Card, cn } from '@wayfare/ui';
import { ArrowRight, Check } from 'lucide-react';

interface Props {
  data: BalancesResponse;
  members: Member[];
  currency: CurrencyCode;
  canEdit: boolean;
  onSettle: (t: BalancesResponse['transfers'][number]) => void;
}

export function BalancesCard({ data, members, currency, canEdit, onSettle }: Props) {
  const byId = new Map(members.map((m) => [m.id, m]));
  const name = (id: string) => byId.get(id)?.name.split(' ')[0] ?? 'Someone';
  const rows = members.map((m) => ({ member: m, net: data.balances.find((b) => b.userId === m.id)?.netCents ?? 0 }));
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.net)));

  return (
    <Card as="section" className="space-y-5 p-5" aria-label="Balances">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Balances</p>
        <h2 className="font-display text-2xl leading-tight">Who owes whom</h2>
      </div>

      <ul className="space-y-3">
        {rows.map(({ member, net }) => (
          <li key={member.id} data-testid={`balance-${member.id}`} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <Avatar name={member.name} color={member.avatarColor} size={24} />
                <span className="truncate font-semibold">{member.name}</span>
              </span>
              <span className={cn('shrink-0 font-semibold tabular-nums', net > 0 ? 'text-moss' : net < 0 ? 'text-accent' : 'text-muted')}>
                {net > 0 ? `gets back ${formatMoney(net, currency)}` : net < 0 ? `owes ${formatMoney(-net, currency)}` : 'settled'}
              </span>
            </div>
            <div
              role="img"
              aria-label={`${member.name} net balance ${formatMoney(net, currency)}`}
              className="relative h-2 rounded-full bg-sand/70"
            >
              <span className="absolute inset-y-[-2px] left-1/2 w-px bg-ink/30" aria-hidden />
              <span
                aria-hidden
                className={cn('absolute inset-y-0 rounded-full transition-[width] duration-500', net >= 0 ? 'left-1/2 bg-moss' : 'right-1/2 bg-accent')}
                style={{ width: `${(Math.abs(net) / maxAbs) * 50}%` }}
              />
            </div>
          </li>
        ))}
      </ul>

      <div className="space-y-2 border-t border-line pt-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Suggested payments</p>
        {data.transfers.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-moss">
            <Check className="size-4" aria-hidden /> Everyone is square.
          </p>
        ) : (
          <ul className="space-y-2">
            {data.transfers.map((t) => (
              <li
                key={`${t.fromUserId}-${t.toUserId}`}
                data-testid={`transfer-${t.fromUserId}-${t.toUserId}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sand/40 px-3 py-2"
              >
                <span className="flex items-center gap-1.5 text-sm">
                  <b>{name(t.fromUserId)}</b> pays <b>{name(t.toUserId)}</b>
                  <ArrowRight className="size-3.5 text-muted" aria-hidden />
                  <b className="tabular-nums">{formatMoney(t.amountCents, currency)}</b>
                </span>
                {canEdit && (
                  <Button size="sm" variant="secondary" onClick={() => onSettle(t)} aria-label={`Settle up: ${name(t.fromUserId)} pays ${name(t.toUserId)} ${formatMoney(t.amountCents, currency)}`}>
                    Settle up
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {data.settlements.length > 0 && (
        <div className="space-y-1.5 border-t border-line pt-4">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
            Recent settlements <Badge>{data.settlements.length}</Badge>
          </p>
          <ul className="space-y-1 text-xs text-muted">
            {data.settlements.slice(0, 5).map((s) => (
              <li key={s.id} className="flex justify-between gap-2">
                <span>
                  {name(s.fromUserId)} paid {name(s.toUserId)}
                </span>
                <span className="tabular-nums">
                  {formatMoney(s.amountCents, currency)} · {formatDay(s.createdAt.slice(0, 10), { day: 'numeric', month: 'short' })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
