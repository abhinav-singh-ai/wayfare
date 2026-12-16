import { formatDay, type Invite, type Member } from '@wayfare/shared';
import { Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, IconButton, Input, Select, Skeleton, useToast } from '@wayfare/ui';
import { Copy, LogOut, MailPlus, Trash2, UserMinus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ApiError } from '../../lib/api';
import { useUser } from '../../lib/auth';
import { useTripContext } from '../../lib/trips';
import { useChangeRole, useCreateInvite, useInvites, useRemoveMember, useRevokeInvite } from './api';

const ROLE_TONE = { owner: 'accent', editor: 'sky', viewer: 'neutral' } as const;
const ROLE_BLURB = {
  owner: 'Runs the trip',
  editor: 'Can plan and edit',
  viewer: 'Can look, not touch',
} as const;

export default function PeoplePage() {
  const { trip, members, isOwner } = useTripContext();
  const me = useUser();

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]" data-testid="people-page">
      <section aria-labelledby="members-heading">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">The crew</p>
        <h2 id="members-heading" className="mb-4 font-display text-3xl">
          {members.length} {members.length === 1 ? 'traveller' : 'travellers'} on {trip.name}
        </h2>
        <ul className="space-y-3">
          {members.map((m) => (
            <MemberCard key={m.id} member={m} isMe={m.id === me.id} />
          ))}
        </ul>
      </section>

      {isOwner && (
        <aside className="space-y-6" aria-label="Invitations">
          <InviteCard />
          <PendingInvites />
        </aside>
      )}
    </div>
  );
}

/* ---------- Members ---------- */

function MemberCard({ member, isMe }: { member: Member; isMe: boolean }) {
  const { trip, isOwner } = useTripContext();
  const toast = useToast();
  const navigate = useNavigate();
  const changeRole = useChangeRole(trip.id);
  const remove = useRemoveMember(trip.id);
  const [confirming, setConfirming] = useState(false);

  const canManage = isOwner && member.role !== 'owner';
  const canLeave = !isOwner && isMe;
  const role = changeRole.isPending ? changeRole.variables.role : member.role;

  const onRole = (next: 'editor' | 'viewer') => {
    changeRole.mutate(
      { userId: member.id, role: next },
      {
        onSuccess: () => toast({ title: 'Role updated', description: `${member.name} is now ${next === 'editor' ? 'an editor' : 'a viewer'}`, tone: 'success' }),
        onError: (e) => toast({ title: 'Could not change role', description: e.message, tone: 'error' }),
      },
    );
  };

  const onRemove = () => {
    remove.mutate(member.id, {
      onSuccess: () => {
        setConfirming(false);
        if (isMe) {
          toast({ title: 'You left the trip', description: trip.name, tone: 'success' });
          navigate('/trips');
        } else {
          toast({ title: 'Removed from trip', description: member.name, tone: 'success' });
        }
      },
      onError: (e) => {
        setConfirming(false);
        toast({ title: 'Could not remove', description: e.message, tone: 'error' });
      },
    });
  };

  return (
    <li>
      <Card className="flex flex-wrap items-center gap-4 p-4" data-testid={`member-${member.id}`}>
        <Avatar name={member.name} color={member.avatarColor} size={44} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            <span className="truncate">{member.name}</span>
            {isMe && <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-paper">you</span>}
          </p>
          <p className="truncate text-sm text-muted">{member.email}</p>
          <p className="mt-0.5 text-xs text-muted">
            {ROLE_BLURB[member.role]} · joined {formatDay(member.joinedAt.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canManage ? (
            <>
              <Select
                aria-label={`Role for ${member.name}`}
                className="w-28"
                value={role}
                disabled={changeRole.isPending}
                onChange={(e) => onRole(e.target.value as 'editor' | 'viewer')}
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </Select>
              <IconButton label={`Remove ${member.name}`} onClick={() => setConfirming(true)}>
                <UserMinus className="size-4" />
              </IconButton>
            </>
          ) : (
            <Badge tone={ROLE_TONE[member.role]}>{member.role}</Badge>
          )}
          {canLeave && (
            <Button variant="secondary" size="sm" icon={<LogOut className="size-4" />} onClick={() => setConfirming(true)}>
              Leave trip
            </Button>
          )}
        </div>
      </Card>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={onRemove}
        loading={remove.isPending}
        danger
        title={isMe ? `Leave ${trip.name}?` : `Remove ${member.name}?`}
        confirmLabel={isMe ? 'Leave trip' : 'Remove'}
        body={
          isMe
            ? 'You will lose access to this trip until someone invites you again.'
            : `${member.name} will lose access to this trip. Their expenses and packing items stay put.`
        }
      />
    </li>
  );
}

/* ---------- Invite form ---------- */

function InviteCard() {
  const { trip } = useTripContext();
  const toast = useToast();
  const create = useCreateInvite(trip.id);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'editor' | 'viewer'>('editor');
  const [created, setCreated] = useState<Invite | null>(null);
  const fields = create.error instanceof ApiError ? create.error.fields : {};
  const emailError = fields.email ?? (create.error instanceof ApiError && create.error.status === 409 ? create.error.message : undefined);
  const otherError = create.error && !emailError && !Object.keys(fields).length ? create.error.message : undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(
      { email, role },
      {
        onSuccess: ({ invite }) => {
          setEmail('');
          setCreated(invite);
          toast({ title: 'Invite created', description: `Share the link with ${invite.email}`, tone: 'success' });
        },
      },
    );
  };

  return (
    <Card className="p-5">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Invite</p>
      <h3 className="mb-1 font-display text-2xl">Bring someone along</h3>
      <p className="mb-4 text-sm text-muted">We don't send email yet. You get a link to share however you like.</p>
      <form onSubmit={submit} className="space-y-3" data-testid="invite-form" noValidate>
        <Field label="Email" error={emailError}>
          {(p) => (
            <Input
              {...p}
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (create.error) create.reset();
              }}
              placeholder="friend@example.com"
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="Role" error={fields.role} hint={role === 'editor' ? 'Can add stops, expenses and packing items.' : 'Can see everything, change nothing.'}>
          {(p) => (
            <Select {...p} value={role} onChange={(e) => setRole(e.target.value as 'editor' | 'viewer')}>
              <option value="editor">Editor</option>
              <option value="viewer">Viewer</option>
            </Select>
          )}
        </Field>
        {otherError && (
          <p role="alert" className="text-sm text-danger">
            {otherError}
          </p>
        )}
        <Button type="submit" variant="accent" className="w-full" icon={<MailPlus className="size-4" />} loading={create.isPending}>
          Create invite link
        </Button>
      </form>
      {created && <LinkRow invite={created} />}
    </Card>
  );
}

function inviteUrl(token: string) {
  return `${location.origin}/invite/${token}`;
}

/** Copy button, falling back to a read-only input when the clipboard is unavailable. */
function useCopyLink() {
  const toast = useToast();
  const [fallback, setFallback] = useState<string | null>(null);
  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(inviteUrl(token));
      setFallback(null);
      toast({ title: 'Invite link copied', tone: 'success' });
    } catch {
      setFallback(token);
    }
  };
  return { copy, fallback };
}

function LinkRow({ invite }: { invite: Invite }) {
  const { copy, fallback } = useCopyLink();
  return (
    <div className="mt-4 rounded-xl border border-moss/30 bg-moss/10 p-3" data-testid="new-invite-link">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-moss">Link for {invite.email}</p>
      <div className="flex items-center gap-2">
        <Input readOnly aria-label="Invite link" value={inviteUrl(invite.token)} onFocus={(e) => e.currentTarget.select()} className="h-9 text-xs" />
        <Button size="sm" variant="secondary" icon={<Copy className="size-4" />} onClick={() => copy(invite.token)}>
          Copy
        </Button>
      </div>
      {fallback && <p className="mt-2 text-xs text-muted">Couldn't reach your clipboard. Select the link above and copy it by hand.</p>}
    </div>
  );
}

/* ---------- Pending invites ---------- */

function PendingInvites() {
  const { trip } = useTripContext();
  const { data: invites, isLoading, error, refetch } = useInvites(trip.id, true);

  return (
    <section aria-labelledby="pending-heading">
      <h3 id="pending-heading" className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
        Pending invites{invites ? ` (${invites.length})` : ''}
      </h3>
      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : error ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : invites?.length === 0 ? (
        <EmptyState className="py-8" title="No pending invites" body="Invites you create show up here until they are used." />
      ) : (
        <ul className="space-y-2">
          {invites?.map((i) => (
            <PendingInvite key={i.id} invite={i} tripId={trip.id} />
          ))}
        </ul>
      )}
    </section>
  );
}

function PendingInvite({ invite, tripId }: { invite: Invite; tripId: string }) {
  const toast = useToast();
  const revoke = useRevokeInvite(tripId);
  const { copy, fallback } = useCopyLink();
  return (
    <li>
      <Card className="p-3" data-testid={`pending-invite-${invite.id}`}>
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-semibold">{invite.email}</p>
          <Badge tone={invite.role === 'editor' ? 'sky' : 'neutral'}>{invite.role}</Badge>
        </div>
        <p className="text-xs text-muted">Sent {formatDay(invite.createdAt.slice(0, 10), { day: 'numeric', month: 'short' })}</p>
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="secondary" icon={<Copy className="size-4" />} onClick={() => copy(invite.token)}>
            Copy link
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Trash2 className="size-4" />}
            loading={revoke.isPending}
            onClick={() =>
              revoke.mutate(invite.id, {
                onSuccess: () => toast({ title: 'Invite revoked', description: invite.email }),
                onError: (e) => toast({ title: 'Could not revoke', description: e.message, tone: 'error' }),
              })
            }
          >
            Revoke
          </Button>
        </div>
        {fallback && <Input readOnly aria-label={`Invite link for ${invite.email}`} value={inviteUrl(invite.token)} onFocus={(e) => e.currentTarget.select()} className="mt-2 h-9 text-xs" />}
      </Card>
    </li>
  );
}
