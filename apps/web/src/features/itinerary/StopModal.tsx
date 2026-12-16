import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  STOP_KIND_LABELS,
  dayDate,
  formatDay,
  formatMoney,
  minorUnitDigits,
  parseMoneyInput,
  tripLength,
  type CreateStopInput,
  type Place,
  type Stop,
  type StopKind,
} from '@wayfare/shared';
import { Button, ConfirmDialog, Field, Input, Modal, Select, Textarea, useToast } from '@wayfare/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, api } from '../../lib/api';
import { tripKeys, useTripContext } from '../../lib/trips';
import { KIND_ICONS, formatDuration } from './board';
import { PlaceSearch } from './PlaceSearch';

interface FormState {
  title: string;
  kind: StopKind;
  dayIndex: string; // '' = unscheduled
  placeName: string;
  lat: string;
  lng: string;
  startTime: string;
  durationMin: string;
  cost: string;
  notes: string;
}

function toForm(stop: Stop | null, dayIndex: number | null, currency: Parameters<typeof minorUnitDigits>[0]): FormState {
  return {
    title: stop?.title ?? '',
    kind: stop?.kind ?? 'sight',
    dayIndex: (stop ? stop.dayIndex : dayIndex) === null ? '' : String(stop ? stop.dayIndex : dayIndex),
    placeName: stop?.placeName ?? '',
    lat: stop?.lat?.toString() ?? '',
    lng: stop?.lng?.toString() ?? '',
    startTime: stop?.startTime ?? '',
    durationMin: stop?.durationMin?.toString() ?? '',
    cost: stop?.costEstimateCents != null ? (stop.costEstimateCents / 10 ** minorUnitDigits(currency)).toString() : '',
    notes: stop?.notes ?? '',
  };
}

export interface StopModalProps {
  open: boolean;
  onClose: () => void;
  /** Stop being edited; null when adding. */
  stop: Stop | null;
  /** Day preselected when adding. */
  defaultDay: number | null;
}

export function StopModal({ open, onClose, stop, defaultDay }: StopModalProps) {
  const { trip, canEdit } = useTripContext();
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState<FormState>(() => toForm(stop, defaultDay, trip.currency));
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const days = tripLength(trip.startDate, trip.endDate);

  useEffect(() => {
    if (open) {
      setForm(toForm(stop, defaultDay, trip.currency));
      setLocalErrors({});
      save.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stop?.id, defaultDay]);

  const refresh = () => qc.invalidateQueries({ queryKey: tripKeys.stops(trip.id) });

  const save = useMutation({
    mutationFn: (body: CreateStopInput) => (stop ? api.patch<{ stop: Stop }>(`/stops/${stop.id}`, body) : api.post<{ stop: Stop }>(`/trips/${trip.id}/stops`, body)),
    onSuccess: ({ stop: saved }) => {
      toast({ title: stop ? 'Stop updated' : 'Stop added', description: saved.title, tone: 'success' });
      refresh();
      onClose();
    },
  });

  const remove = useMutation({
    mutationFn: () => api.del(`/stops/${stop!.id}`),
    onSuccess: () => {
      toast({ title: 'Stop deleted', description: stop!.title, tone: 'success' });
      refresh();
      setConfirmDelete(false);
      onClose();
    },
    onError: (e) => {
      setConfirmDelete(false);
      toast({ title: 'Could not delete stop', description: e.message, tone: 'error' });
    },
  });

  const fillFromPlace = (p: Place) =>
    setForm((f) => ({ ...f, title: p.name, kind: p.kind, placeName: `${p.name}, ${p.city}`, lat: p.lat.toString(), lng: p.lng.toString() }));

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const apiFields = save.error instanceof ApiError ? save.error.fields : {};
  const errors = { ...apiFields, ...localErrors };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const num = (s: string) => (s.trim() === '' ? null : Number(s));
    const lat = num(form.lat);
    const lng = num(form.lng);
    const dur = num(form.durationMin);
    if (lat !== null && Number.isNaN(lat)) errs.lat = 'Enter a number';
    if (lng !== null && Number.isNaN(lng)) errs.lng = 'Enter a number';
    if ((lat === null) !== (lng === null)) errs[lat === null ? 'lat' : 'lng'] = 'Add both latitude and longitude';
    if (dur !== null && (Number.isNaN(dur) || !Number.isInteger(dur))) errs.durationMin = 'Whole minutes only';
    let cost: number | null = null;
    if (form.cost.trim() !== '') {
      cost = parseMoneyInput(form.cost, trip.currency);
      if (cost === null) errs.costEstimateCents = 'Enter an amount like 12.50';
    }
    setLocalErrors(errs);
    if (Object.keys(errs).length) return;
    save.mutate({
      title: form.title,
      kind: form.kind,
      dayIndex: form.dayIndex === '' ? null : Number(form.dayIndex),
      placeName: form.placeName,
      lat,
      lng,
      startTime: form.startTime || null,
      durationMin: dur,
      costEstimateCents: cost,
      notes: form.notes,
    });
  };

  if (!canEdit) {
    return <DetailsModal open={open} onClose={onClose} stop={stop} />;
  }

  return (
    <>
      <Modal
        open={open && !confirmDelete}
        onClose={onClose}
        title={stop ? 'Edit stop' : 'Add a stop'}
        description={stop ? undefined : 'Add it to a day, or leave it unscheduled for now.'}
        testId="stop-modal"
        footer={
          <>
            {stop && (
              <Button variant="ghost" className="mr-auto text-danger hover:bg-danger/10" onClick={() => setConfirmDelete(true)} data-testid="delete-stop">
                Delete
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="stop-form" loading={save.isPending} data-testid="save-stop">
              {stop ? 'Save changes' : 'Add stop'}
            </Button>
          </>
        }
      >
        <form id="stop-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
          {!stop && <PlaceSearch onPick={fillFromPlace} />}
          <Field label="Title" error={errors.title} className="sm:col-span-2">
            {(p) => <Input {...p} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Time Out Market" autoFocus={!!stop} />}
          </Field>
          <Field label="Kind" error={errors.kind}>
            {(p) => (
              <Select {...p} value={form.kind} onChange={(e) => set('kind', e.target.value as StopKind)}>
                {(Object.keys(STOP_KIND_LABELS) as StopKind[]).map((k) => (
                  <option key={k} value={k}>
                    {STOP_KIND_LABELS[k]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Day" error={errors.dayIndex}>
            {(p) => (
              <Select {...p} value={form.dayIndex} onChange={(e) => set('dayIndex', e.target.value)}>
                <option value="">Unscheduled</option>
                {Array.from({ length: days }, (_, i) => (
                  <option key={i} value={i}>
                    Day {i + 1} · {formatDay(dayDate(trip.startDate, i))}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Place name" error={errors.placeName} className="sm:col-span-2">
            {(p) => <Input {...p} value={form.placeName} onChange={(e) => set('placeName', e.target.value)} placeholder="Av. da Liberdade 12" />}
          </Field>
          <Field label="Latitude" error={errors.lat} hint="Optional, shows on the map">
            {(p) => <Input {...p} inputMode="decimal" value={form.lat} onChange={(e) => set('lat', e.target.value)} placeholder="38.7223" />}
          </Field>
          <Field label="Longitude" error={errors.lng}>
            {(p) => <Input {...p} inputMode="decimal" value={form.lng} onChange={(e) => set('lng', e.target.value)} placeholder="-9.1393" />}
          </Field>
          <Field label="Start time" error={errors.startTime}>
            {(p) => <Input {...p} type="time" value={form.startTime} onChange={(e) => set('startTime', e.target.value)} />}
          </Field>
          <Field label="Duration (minutes)" error={errors.durationMin}>
            {(p) => <Input {...p} inputMode="numeric" value={form.durationMin} onChange={(e) => set('durationMin', e.target.value)} placeholder="90" />}
          </Field>
          <Field label={`Cost estimate (${trip.currency})`} error={errors.costEstimateCents} className="sm:col-span-2">
            {(p) => <Input {...p} inputMode="decimal" value={form.cost} onChange={(e) => set('cost', e.target.value)} placeholder="0.00" />}
          </Field>
          <Field label="Notes" error={errors.notes} className="sm:col-span-2">
            {(p) => <Textarea {...p} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Book ahead, bring cash…" />}
          </Field>
          {save.error && !Object.keys(apiFields).length && (
            <p role="alert" className="text-sm text-danger sm:col-span-2">
              {save.error.message}
            </p>
          )}
        </form>
      </Modal>
      <ConfirmDialog
        open={open && confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
        title="Delete this stop?"
        body={stop ? `“${stop.title}” will be removed from the itinerary for everyone.` : undefined}
        confirmLabel="Delete stop"
        danger
        loading={remove.isPending}
      />
    </>
  );
}

function DetailsModal({ open, onClose, stop }: { open: boolean; onClose: () => void; stop: Stop | null }) {
  const { trip } = useTripContext();
  if (!stop) return <Modal open={false} onClose={onClose} title="Stop">{null}</Modal>;
  const Icon = KIND_ICONS[stop.kind];
  const rows: [string, string | null][] = [
    ['Day', stop.dayIndex === null ? 'Unscheduled' : `Day ${stop.dayIndex + 1} · ${formatDay(dayDate(trip.startDate, stop.dayIndex))}`],
    ['Kind', STOP_KIND_LABELS[stop.kind]],
    ['Place', stop.placeName || null],
    ['Starts', stop.startTime],
    ['Duration', formatDuration(stop.durationMin)],
    ['Cost estimate', stop.costEstimateCents === null ? null : formatMoney(stop.costEstimateCents, trip.currency)],
    ['Notes', stop.notes || null],
  ];
  return (
    <Modal open={open} onClose={onClose} title={stop.title} testId="stop-details" footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <p className="mb-4 inline-flex items-center gap-2 text-sm text-muted">
        <Icon className="size-4" aria-hidden /> View only: you can see this trip but not change it.
      </p>
      <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-3 text-sm">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">{k}</dt>
              <dd className="whitespace-pre-wrap">{v}</dd>
            </div>
          ))}
      </dl>
    </Modal>
  );
}
