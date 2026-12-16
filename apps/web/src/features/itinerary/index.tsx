import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { tripLength, type Stop } from '@wayfare/shared';
import { EmptyState, ErrorState, Skeleton, useToast } from '@wayfare/ui';
import { CalendarDays } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../lib/api';
import { dayColor, tripKeys, useStops, useTripContext } from '../../lib/trips';
import { Column } from './Column';
import { StopCardView } from './StopCard';
import { StopModal } from './StopModal';
import { applyBoard, buildBoard, colDay, colId, diffMoves, findColumn, type Board } from './board';

type ModalState = { stop: Stop | null; day: number | null } | null;

export default function ItineraryPage() {
  const { trip, canEdit } = useTripContext();
  const { data: stops, isLoading, error, refetch } = useStops(trip.id);
  const qc = useQueryClient();
  const toast = useToast();
  const days = tripLength(trip.startDate, trip.endDate);

  const serverBoard = useMemo(() => buildBoard(stops ?? [], days), [stops, days]);
  const [draft, setDraft] = useState<Board | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const board = draft ?? serverBoard;
  const byId = useMemo(() => new Map((stops ?? []).map((s) => [s.id, s])), [stops]);

  // Press N (no modifiers) to add a stop to the first day. Ignored while typing or when a dialog is open.
  useEffect(() => {
    if (!canEdit) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'n' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      setModal({ stop: null, day: 0 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canEdit]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const reorder = useMutation({
    mutationFn: (moves: { id: string; dayIndex: number | null; position: number }[]) => api.post<{ stops: Stop[] }>(`/trips/${trip.id}/stops/reorder`, { moves }),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: tripKeys.stops(trip.id) });
      return { previous: qc.getQueryData<Stop[]>(tripKeys.stops(trip.id)) };
    },
    onError: (e, _moves, ctx) => {
      if (ctx?.previous) qc.setQueryData(tripKeys.stops(trip.id), ctx.previous);
      toast({ title: 'Could not move that stop', description: `${e.message}. Your change was undone.`, tone: 'error' });
    },
    onSuccess: (res) => qc.setQueryData(tripKeys.stops(trip.id), res.stops),
    onSettled: () => qc.invalidateQueries({ queryKey: tripKeys.stops(trip.id) }),
  });

  const onDragStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id));
    setDraft(serverBoard);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    setDraft((d) => {
      if (!d) return d;
      const from = findColumn(d, String(active.id));
      const to = findColumn(d, String(over.id));
      if (!from || !to || from === to) return d;
      const target = d[to]!;
      let index: number;
      if (String(over.id) in d) {
        index = target.length;
      } else {
        const overIndex = target.indexOf(String(over.id));
        const t = active.rect.current.translated;
        const below = !!t && t.top > over.rect.top + over.rect.height / 2;
        index = overIndex + (below ? 1 : 0);
      }
      return { ...d, [from]: d[from]!.filter((id) => id !== active.id), [to]: [...target.slice(0, index), String(active.id), ...target.slice(index)] };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    let next = draft;
    if (next && over) {
      const from = findColumn(next, String(active.id));
      const to = findColumn(next, String(over.id));
      if (from && to && from === to) {
        const oldIndex = next[from]!.indexOf(String(active.id));
        const newIndex = String(over.id) in next ? next[from]!.length - 1 : next[from]!.indexOf(String(over.id));
        if (oldIndex !== newIndex && newIndex >= 0) next = { ...next, [from]: arrayMove(next[from]!, oldIndex, newIndex) };
      }
    }
    const moves = next ? diffMoves(serverBoard, next) : [];
    if (next && moves.length && stops) {
      // Optimistic: write the new layout into the shared cache in the same tick the draft is dropped.
      qc.setQueryData(tripKeys.stops(trip.id), applyBoard(stops, next));
      reorder.mutate(moves);
    }
    setDraft(null);
  };

  const onDragCancel = () => {
    setActiveId(null);
    setDraft(null);
  };

  const columns = [...Array.from({ length: days }, (_, i) => i as number | null), null];
  const active = activeId ? byId.get(activeId) : undefined;
  const activeCol = activeId ? findColumn(board, activeId) : undefined;
  const activeDay = activeCol ? colDay(activeCol) : null;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Itinerary</p>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-3xl">Plan the days</h2>
            {canEdit && (
              <p className="inline-flex items-center gap-1.5 text-xs text-muted" data-testid="add-stop-hint">
                Press <kbd className="rounded border border-line bg-card px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink">N</kbd> to add a stop
              </p>
            )}
          </div>
        </div>
        <p className="max-w-sm text-sm text-muted">
          {canEdit ? 'Drag stops between days, or focus a grip and press Space to move one with the keyboard.' : 'You can view this itinerary but not change it.'}
        </p>
      </div>

      {isLoading ? (
        <div className="flex gap-4 overflow-hidden" data-testid="itinerary-loading">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="w-[19rem] shrink-0 space-y-3 rounded-2xl border border-line p-4">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState title="Could not load the itinerary" message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <>
          {stops?.length === 0 && (
            <EmptyState
              className="mb-4"
              icon={<CalendarDays className="size-8" />}
              title="Nothing planned yet"
              body={canEdit ? 'Add your first stop to any day below, or park ideas in Unscheduled.' : 'No stops have been added to this trip yet.'}
            />
          )}
          <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={onDragCancel}>
            <div data-testid="itinerary-board" className="-mx-4 flex snap-x items-start gap-4 overflow-x-auto px-4 pb-6 sm:-mx-6 sm:px-6">
              {columns.map((d) => {
                const id = colId(d);
                const list = (board[id] ?? []).map((sid) => byId.get(sid)).filter((s): s is Stop => !!s);
                return (
                  <Column
                    key={id}
                    id={id}
                    dayIndex={d}
                    startDate={trip.startDate}
                    stops={list}
                    currency={trip.currency}
                    canEdit={canEdit}
                    onOpen={(stop) => setModal({ stop, day: stop.dayIndex })}
                    onAdd={() => setModal({ stop: null, day: d })}
                  />
                );
              })}
            </div>
            <DragOverlay dropAnimation={{ duration: 180 }}>
              {active && <StopCardView stop={active} currency={trip.currency} color={dayColor(activeDay)} canDrag lifted />}
            </DragOverlay>
          </DndContext>
        </>
      )}

      <StopModal open={modal !== null} onClose={() => setModal(null)} stop={modal?.stop ?? null} defaultDay={modal?.day ?? null} />
    </div>
  );
}

