import { useQuery } from '@tanstack/react-query';
import { STOP_KIND_LABELS, type Place } from '@wayfare/shared';
import { Spinner, cn } from '@wayfare/ui';
import { Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type UIEvent } from 'react';
import { api } from '../../lib/api';
import { KIND_ICONS } from './board';

const DEBOUNCE_MS = 250;
const RESULT_LIMIT = 50;
const ROW_HEIGHT = 52;
const LIST_HEIGHT = 260;
const OVERSCAN = 3;

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/**
 * The slice of a fixed-row-height list that is actually in view, plus a little overscan.
 * Only these rows are rendered; the rest of the scroll height is a spacer.
 */
export function visibleRange(scrollTop: number, viewportHeight: number, rowHeight: number, total: number, overscan = OVERSCAN): [start: number, end: number] {
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const end = Math.min(total, Math.ceil((scrollTop + viewportHeight) / rowHeight) + overscan);
  return [start, end];
}

export function PlaceSearch({ onPick }: { onPick: (place: Place) => void }) {
  const id = useId();
  const listId = `${id}-list`;
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const q = useDebounced(text.trim(), DEBOUNCE_MS);
  const search = useQuery({
    queryKey: ['places', q],
    enabled: q.length > 0,
    staleTime: 60_000,
    queryFn: async () => (await api.get<{ places: Place[] }>(`/places?q=${encodeURIComponent(q)}&limit=${RESULT_LIMIT}`)).places,
    placeholderData: (previous) => previous,
  });

  const places = q.length > 0 ? (search.data ?? []) : [];
  const waiting = text.trim() !== q || search.isFetching;
  const showList = open && text.trim().length > 0;
  const height = Math.min(LIST_HEIGHT, Math.max(places.length, 1) * ROW_HEIGHT);
  const [start, end] = visibleRange(scrollTop, height, ROW_HEIGHT, places.length);

  // New results start at the top.
  useEffect(() => {
    setActive(0);
    setScrollTop(0);
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [q]);

  const pick = (place: Place) => {
    onPick(place);
    setText('');
    setOpen(false);
  };

  const reveal = (index: number) => {
    const el = listRef.current;
    if (!el) return;
    const top = index * ROW_HEIGHT;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ROW_HEIGHT > el.scrollTop + height) el.scrollTop = top + ROW_HEIGHT - height;
  };

  const move = (to: number) => {
    const next = Math.max(0, Math.min(places.length - 1, to));
    setActive(next);
    reveal(next);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      move(active + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      move(active - 1);
    } else if (e.key === 'Enter' && showList) {
      // Never submit the stop form from the search box.
      e.preventDefault();
      const place = places[active];
      if (place) pick(place);
    } else if (e.key === 'Escape' && showList) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div className="relative sm:col-span-2" data-testid="place-search">
      <label htmlFor={`${id}-input`} className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-muted">
        Search places
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          id={`${id}-input`}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && places[active] ? `${id}-opt-${active}` : undefined}
          autoComplete="off"
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          placeholder="Try “lis”, “market” or “Kyoto”"
          className="h-10 w-full rounded-xl border border-line bg-card pl-9 pr-9 text-sm text-ink placeholder:text-muted/70 transition-colors focus:border-ink/40 focus:outline-none focus:ring-2 focus:ring-accent/30"
        />
        {waiting && text.trim() !== '' && <Spinner className="absolute right-3 top-1/2 size-4 -translate-y-1/2" />}
      </div>
      <p className="mt-1.5 text-xs text-muted">Pick one to fill in the title, place and map position. You can still edit them.</p>

      {showList && (
        <div className="absolute left-0 right-0 top-[4.1rem] z-20 overflow-hidden rounded-xl border border-line bg-card shadow-lg" onMouseDown={(e) => e.preventDefault()}>
          {search.isError ? (
            <p role="alert" className="px-3 py-3 text-sm text-danger">
              Could not search places. {(search.error as Error).message}
            </p>
          ) : places.length === 0 ? (
            <p className="px-3 py-3 text-sm text-muted" aria-live="polite">
              {waiting ? 'Searching…' : `No places match “${q}”.`}
            </p>
          ) : (
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label="Matching places"
              data-testid="place-results"
              className="relative overflow-y-auto"
              style={{ height }}
              onScroll={(e: UIEvent<HTMLDivElement>) => setScrollTop(e.currentTarget.scrollTop)}
            >
              <div style={{ height: places.length * ROW_HEIGHT, position: 'relative' }}>
                {places.slice(start, end).map((p, i) => {
                  const index = start + i;
                  const Icon = KIND_ICONS[p.kind];
                  return (
                    <div
                      key={p.id}
                      id={`${id}-opt-${index}`}
                      role="option"
                      aria-selected={index === active}
                      aria-posinset={index + 1}
                      aria-setsize={places.length}
                      data-testid="place-option"
                      onClick={() => pick(p)}
                      onMouseMove={() => index !== active && setActive(index)}
                      className={cn('absolute inset-x-0 flex cursor-pointer items-center gap-3 px-3', index === active && 'bg-accent/10')}
                      style={{ top: index * ROW_HEIGHT, height: ROW_HEIGHT }}
                    >
                      <Icon className="size-4 shrink-0 text-muted" aria-label={STOP_KIND_LABELS[p.kind]} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{p.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {p.city}, {p.country}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {places.length > 0 && (
            <p className="border-t border-line px-3 py-1.5 text-[11px] text-muted" aria-live="polite">
              {places.length === RESULT_LIMIT ? `Showing the first ${RESULT_LIMIT}. Keep typing to narrow it down.` : `${places.length} place${places.length === 1 ? '' : 's'}`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
