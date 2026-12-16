import { COVER_COLORS, CURRENCY_CODES, addDays, daysBetween, formatDateRange, todayIso, type CreateTripInput, type CurrencyCode, type Template, type TripWithMembers } from '@wayfare/shared';
import { AvatarStack, Badge, Button, EmptyState, ErrorState, Field, Input, Modal, Select, Skeleton, cn, useToast } from '@wayfare/ui';
import { Plus, Plane } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../lib/api';
import { useUser } from '../lib/auth';
import { useStartFromTemplate, useTemplates } from '../lib/templates';
import { useCreateTrip, useTrips } from '../lib/trips';

export function TripsPage() {
  const user = useUser();
  const { data: trips, isLoading, error, refetch } = useTrips();
  const [creating, setCreating] = useState(false);
  const today = todayIso();
  const upcoming = trips?.filter((t) => t.endDate >= today) ?? [];
  const past = trips?.filter((t) => t.endDate < today) ?? [];

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Hi {user.name.split(' ')[0]}</p>
          <h1 className="font-display text-4xl sm:text-5xl">Your trips</h1>
        </div>
        <Button variant="accent" icon={<Plus className="size-4" />} onClick={() => setCreating(true)} data-testid="new-trip">
          New trip
        </Button>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : trips?.length === 0 ? (
        <EmptyState
          icon={<Plane className="size-8" />}
          title="No trips yet"
          body="Create your first trip, then invite the people you're travelling with."
          action={<Button onClick={() => setCreating(true)}>Plan a trip</Button>}
        />
      ) : (
        <div className="space-y-10">
          <TripGrid title="Upcoming" trips={upcoming} today={today} />
          {past.length > 0 && <TripGrid title="Past trips" trips={past} today={today} muted />}
        </div>
      )}

      <CreateTripModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function TripGrid({ title, trips, today, muted }: { title: string; trips: TripWithMembers[]; today: string; muted?: boolean }) {
  if (trips.length === 0) return null;
  return (
    <section aria-labelledby={`h-${title}`}>
      <h2 id={`h-${title}`} className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-muted">
        {title}
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {trips.map((t) => (
          <li key={t.id}>
            <TripCard trip={t} today={today} muted={muted} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function TripCard({ trip, today, muted }: { trip: TripWithMembers; today: string; muted?: boolean }) {
  const until = daysBetween(today, trip.startDate);
  const status = until > 0 ? `in ${until} day${until === 1 ? '' : 's'}` : trip.endDate >= today ? 'happening now' : 'completed';
  return (
    <Link
      to={`/trips/${trip.id}`}
      data-testid={`trip-card-${trip.id}`}
      className={cn(
        'group block overflow-hidden rounded-3xl border border-line bg-card transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-24px_rgba(31,27,22,0.45)]',
        muted && 'opacity-80 hover:opacity-100',
      )}
    >
      <div className="relative h-28 overflow-hidden" style={{ backgroundColor: trip.coverColor }}>
        <svg className="absolute inset-0 h-full w-full opacity-25 transition-transform duration-500 group-hover:scale-110" viewBox="0 0 300 110" preserveAspectRatio="none" aria-hidden>
          {Array.from({ length: 7 }, (_, i) => (
            <path key={i} d={`M-10 ${18 + i * 14} C 70 ${i * 12}, 140 ${50 + i * 10}, 310 ${20 + i * 13}`} fill="none" stroke="white" />
          ))}
        </svg>
        <span className="absolute left-4 top-4 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-ink">{status}</span>
      </div>
      <div className="space-y-3 p-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{trip.destination}</p>
          <h3 className="font-display text-2xl leading-tight">{trip.name}</h3>
          <p className="text-sm text-muted">{formatDateRange(trip.startDate, trip.endDate)}</p>
        </div>
        <div className="flex items-center justify-between">
          <AvatarStack people={trip.members} size={26} />
          <Badge tone={trip.role === 'owner' ? 'accent' : trip.role === 'editor' ? 'sky' : 'neutral'}>{trip.role}</Badge>
        </div>
      </div>
    </Link>
  );
}

function CreateTripModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateTrip();
  const startFrom = useStartFromTemplate();
  const templates = useTemplates();
  const navigate = useNavigate();
  const toast = useToast();
  const [templateId, setTemplateId] = useState('');
  const template: Template | null = templates.data?.find((t) => t.id === templateId) ?? null;
  const defaultStart = addDays(todayIso(), 30);
  const [form, setForm] = useState<CreateTripInput>({
    name: '',
    destination: '',
    startDate: defaultStart,
    endDate: addDays(defaultStart, 4),
    currency: 'EUR',
    coverColor: COVER_COLORS[0],
  });
  const error = create.error ?? startFrom.error;
  const fields = error instanceof ApiError ? error.fields : {};
  const pending = create.isPending || startFrom.isPending;
  const set = <K extends keyof CreateTripInput>(k: K, v: CreateTripInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  // A template fixes the trip's length, so the end date follows the start date.
  const endDate = template ? addDays(form.startDate, template.dayCount - 1) : form.endDate;

  const pickTemplate = (id: string) => {
    setTemplateId(id);
    const t = templates.data?.find((x) => x.id === id);
    if (t) setForm((f) => ({ ...f, name: t.name, destination: t.destination, currency: t.currency, coverColor: t.coverColor }));
  };

  const done = (trip: TripWithMembers, description: string) => {
    toast({ title: 'Trip created', description, tone: 'success' });
    onClose();
    navigate(`/trips/${trip.id}`);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (template) {
      const { name, destination, startDate, currency, coverColor } = form;
      startFrom.mutate(
        { templateId: template.id, name, destination, startDate, currency, coverColor },
        { onSuccess: ({ trip, stopCount }) => done(trip, `${trip.name} · ${stopCount} ${stopCount === 1 ? 'stop' : 'stops'} from your template`) },
      );
      return;
    }
    create.mutate(form, { onSuccess: ({ trip }) => done(trip, trip.name) });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Plan a new trip"
      description="You can change all of this later."
      testId="create-trip-modal"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="create-trip-form" loading={pending}>
            Create trip
          </Button>
        </>
      }
    >
      <form id="create-trip-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        {templates.data && templates.data.length > 0 && (
          <Field
            label="Start from a template"
            className="sm:col-span-2"
            hint={template ? `Copies ${template.stopCount} ${template.stopCount === 1 ? 'stop' : 'stops'} over ${template.dayCount} ${template.dayCount === 1 ? 'day' : 'days'}. Dates follow your start date.` : 'Optional. Reuse the itinerary of a trip you saved.'}
          >
            {(p) => (
              <Select {...p} value={templateId} onChange={(e) => pickTemplate(e.target.value)} data-testid="template-select">
                <option value="">Blank trip</option>
                {templates.data.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.dayCount} {t.dayCount === 1 ? 'day' : 'days'}, {t.stopCount} {t.stopCount === 1 ? 'stop' : 'stops'}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Trip name" error={fields.name} className="sm:col-span-2">
          {(p) => <Input {...p} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Summer in Sicily" autoFocus />}
        </Field>
        <Field label="Destination" error={fields.destination} className="sm:col-span-2">
          {(p) => <Input {...p} value={form.destination} onChange={(e) => set('destination', e.target.value)} placeholder="Palermo, Italy" />}
        </Field>
        <Field label="Start" error={fields.startDate}>
          {(p) => <Input {...p} type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} />}
        </Field>
        <Field label="End" error={fields.endDate}>
          {(p) => <Input {...p} type="date" value={endDate} disabled={!!template} onChange={(e) => set('endDate', e.target.value)} />}
        </Field>
        <Field label="Currency" error={fields.currency}>
          {(p) => (
            <Select {...p} value={form.currency} onChange={(e) => set('currency', e.target.value as CurrencyCode)}>
              {CURRENCY_CODES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Cover</legend>
          <div className="flex flex-wrap gap-1.5">
            {COVER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Cover colour ${c}`}
                aria-pressed={form.coverColor === c}
                onClick={() => set('coverColor', c)}
                className={cn('size-7 rounded-full ring-offset-2 ring-offset-card transition', form.coverColor === c && 'ring-2 ring-ink')}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </fieldset>
        {error && !Object.keys(fields).length && (
          <p role="alert" className="text-sm text-danger sm:col-span-2">
            {error.message}
          </p>
        )}
      </form>
    </Modal>
  );
}
