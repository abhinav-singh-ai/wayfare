import { formatDateRange } from '@wayfare/shared';
import { AvatarStack, Badge, ErrorState, Skeleton, cn } from '@wayfare/ui';
import { ArrowLeft, CalendarDays, House, Luggage, Map as MapIcon, Settings, Users, Wallet, type LucideIcon } from 'lucide-react';
import { Link, NavLink, Outlet, useParams } from 'react-router';
import { ApiError } from '../lib/api';
import { TripProvider, useTrip } from '../lib/trips';

const TABS = [
  { to: '', label: 'Overview', end: true },
  { to: 'itinerary', label: 'Itinerary' },
  { to: 'map', label: 'Map' },
  { to: 'expenses', label: 'Expenses' },
  { to: 'packing', label: 'Packing' },
  { to: 'people', label: 'People' },
  { to: 'settings', label: 'Settings', ownerOnly: true },
];

const ROLE_TONE = { owner: 'accent', editor: 'sky', viewer: 'neutral' } as const;

/* Mobile bottom bar: the six main sections. Settings stays in the top area for owners. */
const MOBILE_TABS: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '', label: 'Overview', icon: House, end: true },
  { to: 'itinerary', label: 'Plan', icon: CalendarDays },
  { to: 'map', label: 'Map', icon: MapIcon },
  { to: 'expenses', label: 'Money', icon: Wallet },
  { to: 'packing', label: 'Pack', icon: Luggage },
  { to: 'people', label: 'People', icon: Users },
];

export function TripLayout() {
  const { tripId = '' } = useParams();
  const { data: trip, isLoading, error, refetch } = useTrip(tripId);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-10 w-2/3" />
      </div>
    );
  }

  if (error || !trip) {
    const missing = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-lg py-16">
        <ErrorState
          title={missing ? 'Trip not found' : 'Could not load this trip'}
          message={missing ? 'It may have been deleted, or you are not a member.' : (error as Error)?.message}
          onRetry={missing ? undefined : () => refetch()}
        />
        <Link to="/trips" className="mt-4 inline-block text-sm font-semibold text-accent hover:underline">
          ← Back to my trips
        </Link>
      </div>
    );
  }

  return (
    <TripProvider trip={trip}>
      <div className="relative mb-6 overflow-hidden rounded-3xl text-white" style={{ backgroundColor: trip.coverColor }} data-testid="trip-header">
        <TopoPattern />
        <div className="relative flex flex-col gap-5 p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <Link to="/trips" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-white/80 hover:text-white">
              <ArrowLeft className="size-4" /> All trips
            </Link>
            {trip.role === 'owner' && (
              <NavLink
                to="settings"
                aria-label="Trip settings"
                title="Trip settings"
                className={({ isActive }) =>
                  cn('inline-flex size-9 items-center justify-center rounded-full text-white/85 hover:bg-white/15 hover:text-white sm:hidden', isActive && 'bg-white/20 text-white')
                }
              >
                <Settings className="size-5" />
              </NavLink>
            )}
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/75">{trip.destination}</p>
              <h1 className="font-display text-4xl font-semibold leading-none sm:text-5xl">{trip.name}</h1>
              <p className="mt-2 text-sm font-medium text-white/85">{formatDateRange(trip.startDate, trip.endDate)}</p>
            </div>
            <div className="flex items-center gap-3">
              <Badge tone={ROLE_TONE[trip.role]} className="border-white/30 bg-white/15 text-white">
                {trip.role}
              </Badge>
              <AvatarStack people={trip.members} size={32} />
            </div>
          </div>
        </div>
      </div>

      <nav aria-label="Trip sections" className="-mx-4 mb-6 hidden overflow-x-auto px-4 sm:mx-0 sm:block sm:px-0">
        <ul className="flex min-w-max gap-1 border-b border-line">
          {TABS.filter((t) => !t.ownerOnly || trip.role === 'owner').map((t) => (
            <li key={t.label}>
              <NavLink
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  cn(
                    '-mb-px inline-block border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors',
                    isActive ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink',
                  )
                }
              >
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* Leave room for the fixed bottom tab bar on small screens. */}
      <div className="pb-[calc(5rem+env(safe-area-inset-bottom))] sm:pb-0">
        <Outlet />
      </div>

      <nav
        aria-label="Trip sections"
        data-testid="trip-tab-bar"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur sm:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <ul className="mx-auto grid max-w-md grid-cols-6">
          {MOBILE_TABS.map((t) => (
            <li key={t.label} className="min-w-0">
              <NavLink
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  cn(
                    'flex h-16 flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-semibold transition-colors',
                    isActive ? 'text-accent' : 'text-muted hover:text-ink',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <t.icon className={cn('size-5', isActive && 'stroke-[2.5]')} aria-hidden />
                    <span className="max-w-full truncate">{t.label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </TripProvider>
  );
}

/** Topographic contour lines over the cover colour. */
function TopoPattern() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-20" preserveAspectRatio="none" viewBox="0 0 400 160" aria-hidden>
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          d={`M-20 ${30 + i * 16} C 60 ${10 + i * 14}, 120 ${70 + i * 12}, 200 ${40 + i * 15} S 340 ${i * 18}, 420 ${50 + i * 13}`}
          fill="none"
          stroke="white"
          strokeWidth="1"
        />
      ))}
    </svg>
  );
}
