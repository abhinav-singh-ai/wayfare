import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDateRange, tripLength, type InvitePreview } from '@wayfare/shared';
import { Button, Card, ErrorState, Skeleton, useToast } from '@wayfare/ui';
import { CheckCircle2, Compass, LinkIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ApiError } from '../../lib/api';
import { tripKeys, useTrips } from '../../lib/trips';

export default function InvitePage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const trips = useTrips();
  const { data: invite, isLoading, error, refetch } = useQuery({
    queryKey: ['invite', token],
    retry: false,
    queryFn: () => api.get<InvitePreview>(`/invites/${token}`),
  });

  const accept = useMutation({
    mutationFn: () => api.post<{ tripId: string; alreadyMember?: boolean }>(`/invites/${token}/accept`),
    onSuccess: ({ tripId, alreadyMember }) => {
      qc.invalidateQueries({ queryKey: tripKeys.all });
      qc.invalidateQueries({ queryKey: tripKeys.trip(tripId) });
      qc.invalidateQueries({ queryKey: ['invite', token] });
      toast(
        alreadyMember
          ? { title: "You're already on this trip" }
          : { title: 'Welcome aboard', description: invite ? `You joined ${invite.trip.name}` : undefined, tone: 'success' },
      );
      navigate(`/trips/${tripId}`);
    },
  });

  if (isLoading) {
    return (
      <Shell>
        <Skeleton className="h-72 w-full rounded-3xl" />
      </Shell>
    );
  }

  if (error instanceof ApiError && error.status === 404) {
    return (
      <Shell>
        <Notice
          icon={<LinkIcon className="size-7" />}
          title="This invite link doesn't work"
          body="It may have been revoked, or the link was copied incompletely. Ask the trip owner to send a fresh one."
        />
      </Shell>
    );
  }

  if (error || !invite) {
    return (
      <Shell>
        <ErrorState title="Could not load this invite" message={(error as Error | null)?.message} onRetry={() => refetch()} />
      </Shell>
    );
  }

  const { trip } = invite;
  const memberOf = trips.data?.some((t) => t.id === trip.id);
  const acceptedGone = accept.error instanceof ApiError && accept.error.status === 410;
  const days = tripLength(trip.startDate, trip.endDate);

  if (memberOf) {
    return (
      <Shell>
        <Notice
          icon={<CheckCircle2 className="size-7" />}
          title="You're already on this trip"
          body={`You're already a member of ${trip.name}, so there's nothing to accept.`}
          action={
            <Link to={`/trips/${trip.id}`} className="font-semibold text-accent hover:underline" data-testid="open-trip">
              Open {trip.name} →
            </Link>
          }
        />
      </Shell>
    );
  }

  if (invite.acceptedAt || acceptedGone) {
    return (
      <Shell>
        <Notice
          icon={<LinkIcon className="size-7" />}
          title="This invite was already used"
          body={`Someone has already joined ${trip.name} with this link. Ask ${invite.invitedBy.name} for a new one.`}
          action={
            <Link to="/trips" className="font-semibold text-accent hover:underline">
              Go to my trips →
            </Link>
          }
        />
      </Shell>
    );
  }

  return (
    <Shell>
      <Card className="overflow-hidden rounded-3xl" data-testid="invite-card">
        <div className="relative h-32" style={{ backgroundColor: trip.coverColor }}>
          <svg className="absolute inset-0 h-full w-full opacity-25" viewBox="0 0 400 130" preserveAspectRatio="none" aria-hidden>
            {Array.from({ length: 8 }, (_, i) => (
              <path key={i} d={`M-20 ${20 + i * 14} C 70 ${i * 12}, 150 ${60 + i * 9}, 420 ${25 + i * 13}`} fill="none" stroke="white" />
            ))}
          </svg>
          <span className="absolute left-5 top-5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-ink">You're invited</span>
        </div>
        <div className="space-y-5 p-6 sm:p-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted">{trip.destination}</p>
            <h1 className="font-display text-4xl leading-tight">{trip.name}</h1>
            <p className="mt-1 text-sm text-muted">
              {formatDateRange(trip.startDate, trip.endDate)} · {days} {days === 1 ? 'day' : 'days'}
            </p>
          </div>
          <p className="text-base">
            <strong>{invite.invitedBy.name}</strong> invited you to join as {invite.role === 'editor' ? 'an' : 'a'} <strong>{invite.role}</strong>.{' '}
            <span className="text-muted">{invite.role === 'editor' ? 'You can plan stops, log expenses and pack.' : 'You can see everything, change nothing.'}</span>
          </p>
          {accept.error && !acceptedGone && (
            <p role="alert" className="text-sm text-danger">
              {accept.error.message}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" variant="accent" loading={accept.isPending} onClick={() => accept.mutate()} data-testid="join-trip">
              Join trip
            </Button>
            <Link to="/trips" className="text-sm font-semibold text-muted hover:text-ink">
              Not now
            </Link>
          </div>
        </div>
      </Card>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-xl py-6 sm:py-12">{children}</div>;
}

function Notice({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center gap-3 rounded-3xl p-10 text-center" data-testid="invite-notice">
      <div className="text-accent">{icon ?? <Compass />}</div>
      <h1 className="font-display text-3xl">{title}</h1>
      <p className="max-w-sm text-sm text-muted">{body}</p>
      {action}
    </Card>
  );
}
