import { dayDate, formatDay, STOP_KIND_LABELS, tripLength } from '@wayfare/shared';
import { Button, EmptyState, ErrorState, Skeleton, cn } from '@wayfare/ui';
import { MapPinOff, Map as MapIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { dayColor, useStops, useTripContext } from '../../lib/trips';
import { groupByDay, hasCoords, matchesFilter, orderInDay, formatTimeSpan, type LocatedStop, type MapFilter } from './helpers';
import { MapView, type FocusRequest } from './MapView';
import './map.css';

export default function MapPage() {
  const { tripId = '' } = useParams();
  const { trip } = useTripContext();
  const { data: stops, isLoading, error, refetch } = useStops(tripId);
  const [filter, setFilter] = useState<MapFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const itemRefs = useRef(new Map<string, HTMLElement>());

  const days = tripLength(trip.startDate, trip.endDate);
  const all = stops ?? [];
  const orders = useMemo(() => orderInDay(all), [all]);
  const located = useMemo(() => all.filter(hasCoords) as LocatedStop[], [all]);
  const unlocated = useMemo(() => all.filter((s) => !hasCoords(s)), [all]);
  const visibleLocated = useMemo(() => located.filter((s) => matchesFilter(s, filter)), [located, filter]);
  const groups = useMemo(() => groupByDay(visibleLocated), [visibleLocated]);
  const hasUnscheduled = located.some((s) => s.dayIndex === null);

  const countFor = (f: MapFilter) => located.filter((s) => matchesFilter(s, f)).length;

  // Drop a selection that is no longer visible after filtering.
  useEffect(() => {
    if (selectedId && !visibleLocated.some((s) => s.id === selectedId)) setSelectedId(null);
  }, [selectedId, visibleLocated]);

  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) itemRefs.current.get(id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);

  const pickFromList = (id: string) => {
    setSelectedId(id);
    setFocus((f) => ({ id, nonce: (f?.nonce ?? 0) + 1 }));
    document.querySelector('[data-testid="leaflet-map"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  if (isLoading) {
    return (
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]" data-testid="trip-map">
        <Skeleton className="h-[55vh] w-full lg:h-[70vh]" />
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div data-testid="trip-map">
        <ErrorState title="Could not load the map" message={(error as Error).message} onRetry={() => refetch()} />
      </div>
    );
  }

  if (located.length === 0) {
    return (
      <div data-testid="trip-map">
        <EmptyState
          icon={<MapIcon className="size-8" />}
          title="Nothing to map yet"
          body={all.length ? `${all.length} ${all.length === 1 ? 'stop has' : 'stops have'} no location.` : 'Add stops with a location in the itinerary and they will show up here.'}
          action={
            <Link to="../itinerary" className="text-sm font-bold text-accent hover:underline">
              Go to the itinerary →
            </Link>
          }
        />
      </div>
    );
  }

  const chip = (f: MapFilter, testId: string, label: string, color?: string) => {
    const active = filter === f;
    return (
      <button
        key={testId}
        type="button"
        data-testid={testId}
        aria-pressed={active}
        onClick={() => setFilter(f)}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
          active ? 'border-ink bg-ink text-white' : 'border-line bg-card text-ink hover:bg-sand',
        )}
      >
        {color && <span className="size-2.5 rounded-full" style={{ background: color }} />}
        {label}
        <span className={cn('font-semibold', active ? 'text-white/70' : 'text-muted')}>{countFor(f)}</span>
      </button>
    );
  };

  return (
    <div className="wf-map grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]" data-testid="trip-map">
      <div className="h-[55vh] overflow-hidden rounded-3xl border border-line shadow-sm lg:h-[70vh]">
        <MapView stops={visibleLocated} orders={orders} selectedId={selectedId} focus={focus} onSelect={select} startDate={trip.startDate} />
      </div>

      <aside className="flex min-h-0 flex-col gap-4 lg:h-[70vh]" aria-label="Stops on the map">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by day">
          {chip('all', 'map-filter-all', 'All')}
          {Array.from({ length: days }, (_, i) => chip(i, `map-filter-${i}`, `Day ${i + 1}`, dayColor(i)))}
          {hasUnscheduled && chip('unscheduled', 'map-filter-unscheduled', 'Unscheduled', dayColor(null))}
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
          {groups.length === 0 && <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">No stops with a location here.</p>}
          {groups.map((g) => (
            <section key={g.dayIndex ?? 'none'} aria-label={g.dayIndex === null ? 'Unscheduled' : `Day ${g.dayIndex + 1}`}>
              <h3 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold">
                <span className="size-3 rounded-full" style={{ background: dayColor(g.dayIndex) }} />
                {g.dayIndex === null ? 'Unscheduled' : `Day ${g.dayIndex + 1} · ${formatDay(dayDate(trip.startDate, g.dayIndex))}`}
              </h3>
              <ul className="space-y-2">
                {g.stops.map((s) => {
                  const selected = s.id === selectedId;
                  const span = formatTimeSpan(s);
                  return (
                    <li key={s.id} ref={(el) => void (el ? itemRefs.current.set(s.id, el) : itemRefs.current.delete(s.id))}>
                      <button
                        type="button"
                        data-testid={`map-stop-${s.id}`}
                        aria-current={selected || undefined}
                        onClick={() => pickFromList(s.id)}
                        className={cn(
                          'flex w-full items-start gap-3 rounded-2xl border bg-card p-3 text-left transition hover:border-ink/30 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                          selected ? 'border-ink shadow-md ring-1 ring-ink' : 'border-line',
                        )}
                      >
                        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: dayColor(s.dayIndex) }}>
                          {orders.get(s.id) ?? <span className="size-1.5 rounded-full bg-white" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                            {STOP_KIND_LABELS[s.kind]}
                            {span && ` · ${span}`}
                          </span>
                          <span className="block truncate font-semibold">{s.title}</span>
                          {s.placeName && <span className="block truncate text-xs text-muted">{s.placeName}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {unlocated.length > 0 && (
            <div className="rounded-2xl border border-dashed border-line bg-sand/40 p-3 text-sm" data-testid="map-no-location">
              <p className="flex items-center gap-2 font-semibold">
                <MapPinOff className="size-4 text-muted" />
                {unlocated.length} {unlocated.length === 1 ? 'stop has' : 'stops have'} no location
              </p>
              <ul className="mt-1.5 list-inside list-disc text-xs text-muted">
                {unlocated.map((s) => (
                  <li key={s.id}>{s.title}</li>
                ))}
              </ul>
              <Link to="../itinerary" className="mt-2 inline-block text-xs font-bold text-accent hover:underline">
                Add locations in the itinerary →
              </Link>
            </div>
          )}
        </div>
        {filter !== 'all' && (
          <Button variant="ghost" size="sm" onClick={() => setFilter('all')} className="self-start">
            Show all days
          </Button>
        )}
      </aside>
    </div>
  );
}
