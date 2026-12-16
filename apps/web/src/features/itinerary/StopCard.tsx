import type { CurrencyCode, Stop } from '@wayfare/shared';
import { formatMoney } from '@wayfare/shared';
import { cn } from '@wayfare/ui';
import { Clock, GripVertical, MapPin } from 'lucide-react';
import type { HTMLAttributes, Ref } from 'react';
import { KIND_ICONS, formatDuration } from './board';

export interface CardProps {
  stop: Stop;
  currency: CurrencyCode;
  color: string;
  onOpen?: () => void;
  canDrag: boolean;
  /** Props for the drag handle (listeners + attributes) and its ref. */
  handleProps?: HTMLAttributes<HTMLButtonElement>;
  handleRef?: Ref<HTMLButtonElement>;
  /** Visual state */
  ghost?: boolean;
  lifted?: boolean;
}

export function StopCardView({ stop, currency, color, onOpen, canDrag, handleProps, handleRef, ghost, lifted }: CardProps) {
  const Icon = KIND_ICONS[stop.kind];
  const duration = formatDuration(stop.durationMin);
  return (
    <div
      data-testid={`stop-card-${stop.id}`}
      className={cn(
        'group relative flex overflow-hidden rounded-xl border border-line bg-card transition-shadow',
        'shadow-[0_1px_0_rgba(31,27,22,0.04),0_6px_16px_-12px_rgba(31,27,22,0.35)] hover:shadow-[0_10px_24px_-14px_rgba(31,27,22,0.45)]',
        ghost && 'border-dashed border-ink/25 bg-sand/40 shadow-none [&>*]:invisible',
        lifted && 'rotate-[1.5deg] scale-[1.03] cursor-grabbing border-ink/20 shadow-[0_24px_48px_-16px_rgba(31,27,22,0.55)]',
      )}
      style={{ borderLeft: `4px solid ${color}` }}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${stop.title}`}
        className="min-w-0 flex-1 rounded-r-xl p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`, color }}>
            <Icon className="size-3.5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            {stop.startTime && <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{stop.startTime}</p>}
            <p className="font-semibold leading-snug text-ink">{stop.title}</p>
            {stop.placeName && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                <MapPin className="size-3 shrink-0" aria-hidden />
                <span className="truncate">{stop.placeName}</span>
              </p>
            )}
            {(duration || stop.costEstimateCents !== null) && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/70">
                {duration && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3" aria-hidden />
                    {duration}
                  </span>
                )}
                {stop.costEstimateCents !== null && <span className="rounded-md bg-sand/70 px-1.5 py-0.5 font-semibold">{formatMoney(stop.costEstimateCents, currency)}</span>}
              </div>
            )}
          </div>
        </div>
      </button>
      {canDrag && (
        <button
          type="button"
          ref={handleRef}
          aria-label={`Drag ${stop.title}`}
          title="Drag to move"
          className={cn(
            'flex w-7 shrink-0 cursor-grab touch-none items-center justify-center text-muted/50 transition-colors hover:bg-sand/50 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            lifted && 'cursor-grabbing text-ink',
          )}
          {...handleProps}
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

