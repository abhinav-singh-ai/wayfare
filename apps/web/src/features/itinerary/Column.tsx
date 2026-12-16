import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useDroppable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { dayDate, formatDay, type CurrencyCode, type Stop } from '@wayfare/shared';
import { cn } from '@wayfare/ui';
import { Plus } from 'lucide-react';
import { dayColor } from '../../lib/trips';
import { StopCardView } from './StopCard';
import { dayTotalMinutes } from './dayTotal';
import { colTestKey, formatDuration } from './board';

function SortableCard({ stop, currency, color, canEdit, onOpen }: { stop: Stop; currency: CurrencyCode; color: string; canEdit: boolean; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: stop.id, disabled: !canEdit });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}>
      <StopCardView
        stop={stop}
        currency={currency}
        color={color}
        canDrag={canEdit}
        onOpen={onOpen}
        handleRef={setActivatorNodeRef}
        handleProps={{ ...attributes, ...listeners }}
        ghost={isDragging}
      />
    </li>
  );
}

export interface ColumnProps {
  id: string;
  dayIndex: number | null;
  startDate: string;
  stops: Stop[];
  currency: CurrencyCode;
  canEdit: boolean;
  onOpen: (stop: Stop) => void;
  onAdd: () => void;
}

export function Column({ id, dayIndex, startDate, stops, currency, canEdit, onOpen, onAdd }: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !canEdit });
  const color = dayColor(dayIndex);
  const key = colTestKey(dayIndex);
  const totalMin = dayTotalMinutes(stops);
  const planned = formatDuration(totalMin);
  const title = dayIndex === null ? 'Unscheduled' : `Day ${dayIndex + 1}`;
  const subtitle = dayIndex === null ? 'Ideas without a day yet' : formatDay(dayDate(startDate, dayIndex));

  return (
    <section
      data-testid={`day-column-${key}`}
      aria-label={dayIndex === null ? 'Unscheduled stops' : `Day ${dayIndex + 1}, ${subtitle}`}
      className={cn(
        'flex w-[19rem] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-line bg-paper/70 transition-colors',
        dayIndex === null && 'border-dashed bg-sand/25',
        isOver && 'border-ink/30 bg-sand/40',
      )}
    >
      <div className="h-1.5" style={{ backgroundColor: color }} aria-hidden />
      <header className="px-4 pb-2 pt-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-xl leading-tight">{title}</h2>
          <span className="text-xs font-bold uppercase tracking-[0.1em]" style={{ color }}>
            {stops.length} {stops.length === 1 ? 'stop' : 'stops'}
          </span>
        </div>
        <p className="text-sm text-muted">
          {subtitle}
          {planned && <span> · {planned} planned</span>}
        </p>
      </header>

      <SortableContext items={stops.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="flex min-h-24 flex-1 flex-col gap-2.5 px-3 pb-2 pt-1">
          {stops.map((s) => (
            <SortableCard key={s.id} stop={s} currency={currency} color={color} canEdit={canEdit} onOpen={() => onOpen(s)} />
          ))}
          {stops.length === 0 && (
            <li
              className={cn(
                'flex flex-1 items-center justify-center rounded-xl border-2 border-dashed border-line px-3 py-6 text-center text-sm text-muted transition-colors',
                isOver && 'border-ink/30 bg-card text-ink',
              )}
            >
              {canEdit ? 'Drop a stop here' : 'Nothing planned'}
            </li>
          )}
        </ul>
      </SortableContext>

      {canEdit && (
        <button
          type="button"
          onClick={onAdd}
          data-testid={`add-stop-${key}`}
          className="mx-3 mb-3 mt-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-transparent py-2 text-sm font-semibold text-muted transition-colors hover:border-line hover:bg-card hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Plus className="size-4" aria-hidden /> Add stop
        </button>
      )}
    </section>
  );
}
