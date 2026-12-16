import { useMutation, useQueryClient } from '@tanstack/react-query';
import { COVER_COLORS, CURRENCY_CODES, tripLength, type CurrencyCode, type TripWithMembers, type UpdateTripInput } from '@wayfare/shared';
import { Button, Card, EmptyState, ErrorState, Field, Input, Modal, Select, cn, useToast } from '@wayfare/ui';
import { AlertTriangle, BookmarkPlus, Lock, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { api, ApiError } from '../../lib/api';
import { useSaveAsTemplate } from '../../lib/templates';
import { tripKeys, useStops, useTripContext } from '../../lib/trips';

export default function SettingsPage() {
  const { trip, isOwner } = useTripContext();

  if (!isOwner) {
    return (
      <EmptyState
        icon={<Lock className="size-8" />}
        title="Only the trip owner can change settings"
        body="Ask the owner if the dates, destination or currency need updating. You can still see everything on the other tabs."
      />
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8" data-testid="settings-page">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Trip settings</p>
        <h2 className="font-display text-3xl">The details</h2>
      </div>
      {/* Keyed so the form resets to the saved values after a save. */}
      <SettingsForm key={`${trip.name}|${trip.destination}|${trip.startDate}|${trip.endDate}|${trip.currency}|${trip.coverColor}`} trip={trip} />
      <TemplateCard trip={trip} />
      <DangerZone trip={trip} />
    </div>
  );
}

type Form = Required<UpdateTripInput>;

function SettingsForm({ trip }: { trip: TripWithMembers }) {
  const toast = useToast();
  const qc = useQueryClient();
  const stops = useStops(trip.id);
  const [form, setForm] = useState<Form>({
    name: trip.name,
    destination: trip.destination,
    startDate: trip.startDate,
    endDate: trip.endDate,
    currency: trip.currency,
    coverColor: trip.coverColor,
  });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: (input: Form) => api.patch<{ trip: TripWithMembers }>(`/trips/${trip.id}`, input),
    onSuccess: () => {
      toast({ title: 'Settings saved', tone: 'success' });
      qc.invalidateQueries({ queryKey: tripKeys.trip(trip.id) });
      qc.invalidateQueries({ queryKey: tripKeys.all });
      qc.invalidateQueries({ queryKey: tripKeys.stops(trip.id) });
    },
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};

  const dirty = (Object.keys(form) as (keyof Form)[]).some((k) => form[k] !== trip[k]);
  const validDates = !!form.startDate && !!form.endDate && form.endDate >= form.startDate;
  const newLength = validDates ? tripLength(form.startDate, form.endDate) : null;
  const orphaned = newLength === null ? 0 : (stops.data ?? []).filter((s) => s.dayIndex !== null && s.dayIndex >= newLength).length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(form);
  };

  return (
    <Card className="p-6">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" data-testid="settings-form" noValidate>
        <Field label="Trip name" error={fields.name} className="sm:col-span-2">
          {(p) => <Input {...p} value={form.name} onChange={(e) => set('name', e.target.value)} />}
        </Field>
        <Field label="Destination" error={fields.destination} className="sm:col-span-2">
          {(p) => <Input {...p} value={form.destination} onChange={(e) => set('destination', e.target.value)} />}
        </Field>
        <Field label="Start" error={fields.startDate}>
          {(p) => <Input {...p} type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} />}
        </Field>
        <Field label="End" error={fields.endDate ?? (!validDates && form.startDate && form.endDate ? 'End date must be on or after the start date' : undefined)}>
          {(p) => <Input {...p} type="date" value={form.endDate} onChange={(e) => set('endDate', e.target.value)} />}
        </Field>
        <Field label="Currency" error={fields.currency} hint="Existing expenses keep their amounts.">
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
          <div className="flex flex-wrap gap-1.5 pt-1">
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

        {orphaned > 0 && (
          <div role="status" data-testid="shorten-warning" className="flex items-start gap-3 rounded-xl border border-day-3/50 bg-day-3/10 p-3 text-sm sm:col-span-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-day-3" aria-hidden />
            <p>
              <strong>
                {orphaned} {orphaned === 1 ? 'stop' : 'stops'} on removed days will move to Unscheduled
              </strong>
              . Nothing is deleted, you can drag them back onto a day later.
            </p>
          </div>
        )}
        {stops.error && <p className="text-xs text-muted sm:col-span-2">Couldn't check your itinerary for conflicts. You can still save.</p>}
        {save.error && !Object.keys(fields).length && (
          <p role="alert" className="text-sm text-danger sm:col-span-2">
            {save.error.message}
          </p>
        )}

        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button
            variant="ghost"
            disabled={!dirty || save.isPending}
            onClick={() => {
              setForm({ name: trip.name, destination: trip.destination, startDate: trip.startDate, endDate: trip.endDate, currency: trip.currency, coverColor: trip.coverColor });
              save.reset();
            }}
          >
            Reset
          </Button>
          <Button type="submit" variant="accent" loading={save.isPending} disabled={!dirty || !validDates}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* ---------- Save as template ---------- */

function TemplateCard({ trip }: { trip: TripWithMembers }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="template-heading">
      <Card className="p-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Reuse</p>
        <h3 id="template-heading" className="font-display text-2xl">
          Save as template
        </h3>
        <p className="mb-4 mt-1 text-sm text-muted">
          Keep this itinerary (days, stops, times and cost estimates) to start future trips from. Only you can see your templates. People, expenses and packing lists are not included.
        </p>
        <Button variant="secondary" icon={<BookmarkPlus className="size-4" />} onClick={() => setOpen(true)} data-testid="save-as-template">
          Save as template
        </Button>
      </Card>
      <SaveTemplateModal trip={trip} open={open} onClose={() => setOpen(false)} />
    </section>
  );
}

function SaveTemplateModal({ trip, open, onClose }: { trip: TripWithMembers; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const stops = useStops(trip.id);
  const save = useSaveAsTemplate(trip.id);
  const [name, setName] = useState(trip.name);
  const count = stops.data?.length;
  const fields = save.error instanceof ApiError ? save.error.fields : {};

  const close = () => {
    save.reset();
    setName(trip.name);
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    save.mutate(name, {
      onSuccess: ({ template }) => {
        toast({ title: 'Saved as template', description: `${template.name} · ${template.stopCount} ${template.stopCount === 1 ? 'stop' : 'stops'}`, tone: 'success' });
        close();
      },
    });
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="sm"
      title="Save as template"
      description={count === undefined ? undefined : `${tripLength(trip.startDate, trip.endDate)} days and ${count} ${count === 1 ? 'stop' : 'stops'} will be saved.`}
      testId="save-template-modal"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form="save-template-form" loading={save.isPending} disabled={!name.trim()} data-testid="confirm-save-template">
            Save template
          </Button>
        </>
      }
    >
      <form id="save-template-form" onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Template name" error={fields.name}>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />}
        </Field>
        {save.error && !Object.keys(fields).length && (
          <p role="alert" className="text-sm text-danger">
            {save.error.message}
          </p>
        )}
      </form>
    </Modal>
  );
}

/* ---------- Danger zone ---------- */

function DangerZone({ trip }: { trip: TripWithMembers }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="danger-heading">
      <Card className="border-danger/30 p-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-danger">Danger zone</p>
        <h3 id="danger-heading" className="font-display text-2xl">
          Delete this trip
        </h3>
        <p className="mb-4 mt-1 text-sm text-muted">
          Removes the itinerary, expenses, packing lists and invites for everyone on the trip. This can't be undone.
        </p>
        <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setOpen(true)} data-testid="delete-trip">
          Delete trip
        </Button>
      </Card>
      <DeleteTripModal trip={trip} open={open} onClose={() => setOpen(false)} />
    </section>
  );
}

function DeleteTripModal({ trip, open, onClose }: { trip: TripWithMembers; open: boolean; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: () => api.del(`/trips/${trip.id}`),
    onSuccess: () => {
      navigate('/trips');
      qc.removeQueries({ queryKey: tripKeys.trip(trip.id) });
      qc.invalidateQueries({ queryKey: tripKeys.all });
      toast({ title: 'Trip deleted', description: trip.name, tone: 'success' });
    },
  });
  const matches = typed.trim() === trip.name;
  const close = () => {
    setTyped('');
    del.reset();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="sm"
      title={`Delete ${trip.name}?`}
      testId="delete-trip-modal"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="danger" disabled={!matches} loading={del.isPending} onClick={() => del.mutate()} data-testid="confirm-delete-trip">
            Delete forever
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (matches) del.mutate();
        }}
        className="space-y-3"
      >
        <p className="text-sm text-ink/80">
          This permanently deletes the trip for all {trip.members.length} {trip.members.length === 1 ? 'member' : 'members'}.
        </p>
        <Field label={`Type "${trip.name}" to confirm`}>
          {(p) => <Input {...p} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus />}
        </Field>
        {del.error && <ErrorState title="Could not delete" message={del.error.message} />}
      </form>
    </Modal>
  );
}
