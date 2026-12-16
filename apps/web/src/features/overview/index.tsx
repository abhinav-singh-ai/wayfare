import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import {
  STOP_KIND_LABELS,
  dayDate,
  daysBetween,
  formatDateRange,
  formatDay,
  formatMoney,
  TRIP_NOTES_MAX,
  todayIso,
  type Member,
  type Stop,
  type TripSummary,
  type TripWithMembers,
} from '@wayfare/shared';
import { Avatar, Badge, Button, Card, ErrorState, Field, ProgressBar, Skeleton, Textarea, cn, useToast } from '@wayfare/ui';
import { ArrowRight, Backpack, CalendarDays, Check, MapPin, Pencil, Receipt, Users, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { api, ApiError } from '../../lib/api';
import { tripKeys, useTripContext } from '../../lib/trips';
import { WeatherStrip } from './WeatherStrip';

// Owner: Overview feature. Route: /trips/:tripId (index). See docs/AGENTS.md.

const ROLE_TONE = { owner: 'accent', editor: 'sky', viewer: 'neutral' } as const;

type SummaryQuery = UseQueryResult<TripSummary, Error>;

function useSummary(tripId: string): SummaryQuery {
  return useQuery({
    queryKey: ['trip', tripId, 'summary'],
    queryFn: async () => (await api.get<{ summary: TripSummary }>(`/trips/${tripId}/summary`)).summary,
  });
}

export default function OverviewPage() {
  const { trip, members, canEdit } = useTripContext();
  const summary = useSummary(trip.id);

  return (
    <div className="space-y-10">
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Countdown trip={trip} query={summary} />
        <UpNext trip={trip} query={summary} />
      </div>

      <StatTiles tripId={trip.id} currency={trip.currency} query={summary} />

      <WeatherStrip tripId={trip.id} />

      <TripNotes trip={trip} canEdit={canEdit} />

      <WhosComing members={members} />
    </div>
  );
}

/* ---------- Countdown hero ---------- */

function Countdown({ trip, query }: { trip: TripWithMembers; query: SummaryQuery }) {
  if (query.isLoading) return <Skeleton className="h-64 rounded-3xl" />;
  if (query.error) return <ErrorState title="Could not load the countdown" message={query.error.message} onRetry={() => query.refetch()} />;
  const summary = query.data;
  if (!summary) return null;

  const today = todayIso();
  const dates = formatDateRange(trip.startDate, trip.endDate);

  let eyebrow: string;
  let hero: ReactNode;
  let unit: ReactNode;

  const n = Math.ceil((new Date(trip.startDate).getTime() - Date.now()) / 86_400_000);
  if (n > 0) {
    eyebrow = 'Countdown';
    hero = <span className="tabular-nums">{n}</span>;
    unit = n === 1 ? 'day to go' : 'days to go';
  } else if (trip.endDate >= today) {
    const dayNumber = Math.min(Math.max(daysBetween(trip.startDate, today) + 1, 1), summary.durationDays);
    eyebrow = 'Under way';
    hero = `Day ${dayNumber}`;
    unit = `of ${summary.durationDays} days`;
  } else {
    eyebrow = 'All done';
    hero = (
      <span className="inline-flex items-center gap-3">
        Trip complete
        <Check className="size-8 text-moss-light" aria-hidden />
      </span>
    );
    unit = null;
  }

  return (
    <div data-testid="countdown" className="relative flex min-h-64 flex-col justify-between overflow-hidden rounded-3xl bg-ink p-6 text-paper shadow-[0_18px_40px_-24px_rgba(31,27,22,0.6)] sm:p-8">
      <svg className="pointer-events-none absolute -right-16 -top-16 size-64 opacity-[0.08]" viewBox="0 0 200 200" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <circle key={i} cx="100" cy="100" r={30 + i * 22} fill="none" stroke="currentColor" strokeWidth="1" />
        ))}
      </svg>
      <div className="relative space-y-1">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-light">{eyebrow}</p>
        <p className="font-display text-6xl leading-[0.95] tracking-tight sm:text-8xl">{hero}</p>
        {unit && <p className="text-base font-medium text-paper/80">{unit}</p>}
      </div>
      <p className="relative mt-8 text-sm text-paper/70">{dates}</p>
    </div>
  );
}

/* ---------- Up next ---------- */

function UpNext({ trip, query }: { trip: TripWithMembers; query: SummaryQuery }) {
  if (query.isLoading) return <Skeleton className="h-64 rounded-3xl" />;
  if (query.error) return <ErrorState title="Could not load the next stop" message={query.error.message} onRetry={() => query.refetch()} />;
  const stop = query.data?.nextStop ?? null;
  const itinerary = `/trips/${trip.id}/itinerary`;

  return (
    <Card data-testid="next-stop" className="flex flex-col justify-between gap-6 rounded-3xl p-6 sm:p-8">
      <div className="space-y-4">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Up next</p>
        {stop ? <StopDetails trip={trip} stop={stop} /> : <p className="font-display text-2xl leading-tight">Nothing scheduled yet</p>}
        {!stop && <p className="text-sm text-muted">Stops with a day show up here once they are on the itinerary.</p>}
      </div>
      <Link to={itinerary} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
        {stop ? 'Open the itinerary' : 'Plan the itinerary'}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </Card>
  );
}

function StopDetails({ trip, stop }: { trip: TripWithMembers; stop: Stop }) {
  const day = stop.dayIndex === null ? null : dayDate(trip.startDate, stop.dayIndex);
  return (
    <>
      <h3 className="font-display text-3xl leading-tight">{stop.title}</h3>
      <div className="flex flex-col gap-2 text-sm text-ink/80">
        <p className="flex items-center gap-2">
          <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
          <span>
            {day ? formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' }) : 'Unscheduled'}
            {stop.startTime && <span className="text-muted"> · {stop.startTime}</span>}
          </span>
        </p>
        {stop.placeName && (
          <p className="flex items-center gap-2">
            <MapPin className="size-4 shrink-0 text-muted" aria-hidden />
            <span>{stop.placeName}</span>
          </p>
        )}
      </div>
      <Badge tone="neutral">{STOP_KIND_LABELS[stop.kind]}</Badge>
    </>
  );
}

/* ---------- Stat tiles ---------- */

function StatTiles({ tripId, currency, query }: { tripId: string; currency: TripWithMembers['currency']; query: SummaryQuery }) {
  if (query.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36" />
        ))}
      </div>
    );
  }
  if (query.error) return <ErrorState title="Could not load the trip stats" message={query.error.message} onRetry={() => query.refetch()} />;
  const s = query.data;
  if (!s) return null;

  const packedPct = s.packingCount === 0 ? 0 : Math.round((s.packedCount / s.packingCount) * 100);
  const base = `/trips/${tripId}`;

  return (
    <section aria-labelledby="overview-stats" className="space-y-3">
      <h2 id="overview-stats" className="sr-only">
        Trip at a glance
      </h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <li>
          <StatTile testId="stat-stops" to={`${base}/itinerary`} icon={CalendarDays} label="Stops planned" value={String(s.stopCount)}>
            <span className="block text-xs text-muted">{s.unscheduledCount === 0 ? 'All scheduled' : `${s.unscheduledCount} unscheduled`}</span>
          </StatTile>
        </li>
        <li>
          <StatTile testId="stat-spent" to={`${base}/expenses`} icon={Receipt} label="Spent" value={formatMoney(s.totalSpentCents, currency)}>
            <span className="block text-xs text-muted">Total so far, in {currency}</span>
          </StatTile>
        </li>
        <li>
          <StatTile testId="stat-packed" to={`${base}/packing`} icon={Backpack} label="Packed" value={`${packedPct}%`}>
            <ProgressBar value={s.packedCount} max={Math.max(s.packingCount, 1)} label="Packing progress" />
            <span className="block text-xs text-muted">
              {s.packedCount} of {s.packingCount} items
            </span>
          </StatTile>
        </li>
        <li>
          <StatTile testId="stat-people" to={`${base}/people`} icon={Users} label="Travellers" value={String(s.memberCount)}>
            <span className="block text-xs text-muted">{s.memberCount === 1 ? 'Just you so far' : 'Planning together'}</span>
          </StatTile>
        </li>
      </ul>
    </section>
  );
}

function StatTile({
  to,
  testId,
  icon: Icon,
  label,
  value,
  children,
}: {
  to: string;
  testId: string;
  icon: LucideIcon;
  label: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      data-testid={testId}
      className="group flex h-full flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-[0_1px_0_rgba(31,27,22,0.04)] transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-ink/25 sm:p-5"
    >
      <span className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
        {label}
        <Icon className={cn('size-4 shrink-0 text-accent transition-transform duration-200 group-hover:scale-110')} aria-hidden />
      </span>
      <span className="font-display text-3xl leading-none sm:text-4xl">{value}</span>
      <span className="mt-auto flex flex-col gap-2">{children}</span>
    </Link>
  );
}

/* ---------- Who's coming ---------- */

function WhosComing({ members }: { members: Member[] }) {
  return (
    <section aria-labelledby="overview-people" className="space-y-3">
      <h2 id="overview-people" className="text-xs font-bold uppercase tracking-[0.14em] text-muted">
        Who&apos;s coming
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3 pr-4">
            <Avatar name={m.name} color={m.avatarColor} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{m.name}</p>
              <p className="truncate text-xs text-muted">{m.email}</p>
            </div>
            <Badge tone={ROLE_TONE[m.role]}>{m.role}</Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- Trip notes ---------- */

function TripNotes({ trip, canEdit }: { trip: TripWithMembers; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const notes = trip.notes ?? '';

  return (
    <section aria-labelledby="overview-notes" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="overview-notes" className="text-xs font-bold uppercase tracking-[0.14em] text-muted">
          Trip notes
        </h2>
        {canEdit && !editing && (
          <Button variant="secondary" size="sm" icon={<Pencil className="size-3.5" aria-hidden />} onClick={() => setEditing(true)} data-testid="notes-edit">
            Edit
          </Button>
        )}
      </div>
      <Card data-testid="trip-notes" className="p-5 sm:p-6">
        {editing ? (
          <NotesEditor tripId={trip.id} initial={notes} onDone={() => setEditing(false)} />
        ) : notes.trim() ? (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink/90" data-testid="notes-text">
            {notes}
          </p>
        ) : (
          <p className="text-sm text-muted" data-testid="notes-empty">
            {canEdit ? 'No notes yet. Add the things everyone should know: the flat door code, who is bringing the speaker, the plan if it rains.' : 'No notes yet.'}
          </p>
        )}
      </Card>
    </section>
  );
}

function NotesEditor({ tripId, initial, onDone }: { tripId: string; initial: string; onDone: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [value, setValue] = useState(initial);
  const save = useMutation({
    mutationFn: (notes: string) => api.patch<{ trip: TripWithMembers }>(`/trips/${tripId}`, { notes }),
    onSuccess: () => {
      toast({ title: 'Notes saved', tone: 'success' });
      qc.invalidateQueries({ queryKey: tripKeys.trip(tripId) });
      qc.invalidateQueries({ queryKey: tripKeys.all });
      onDone();
    },
  });
  const error = save.error instanceof ApiError ? (save.error.fields.notes ?? save.error.message) : save.error?.message;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(value);
  };

  return (
    <form onSubmit={submit} className="space-y-3" data-testid="notes-form">
      <Field label="Trip notes" error={error}>
        {(p) => <Textarea {...p} value={value} onChange={(e) => setValue(e.target.value)} rows={6} maxLength={TRIP_NOTES_MAX} autoFocus />}
      </Field>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs tabular-nums text-muted">
          {value.length} / {TRIP_NOTES_MAX}
        </span>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onDone} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending} disabled={value === initial}>
            Save notes
          </Button>
        </div>
      </div>
    </form>
  );
}
