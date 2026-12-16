import { useQuery } from '@tanstack/react-query';
import type { CreateInviteInput, Invite, Member } from '@wayfare/shared';
import { api } from '../../lib/api';
import { tripKeys } from '../../lib/trips';
import { useMutationWithToast } from '../../lib/useMutationWithToast';

export const inviteKeys = {
  list: (tripId: string) => ['trip', tripId, 'invites'] as const,
};

export function useInvites(tripId: string, enabled: boolean) {
  return useQuery({
    queryKey: inviteKeys.list(tripId),
    enabled,
    queryFn: async () => (await api.get<{ invites: Invite[] }>(`/trips/${tripId}/invites`)).invites,
  });
}

export function useCreateInvite(tripId: string) {
  return useMutationWithToast({
    mutationFn: (input: CreateInviteInput) => api.post<{ invite: Invite }>(`/trips/${tripId}/invites`, input),
    invalidate: [inviteKeys.list(tripId)],
    successToast: ({ invite }) => ({ title: 'Invite created', description: `Share the link with ${invite.email}`, tone: 'success' }),
  });
}

export function useRevokeInvite(tripId: string, invite: Invite) {
  return useMutationWithToast({
    mutationFn: (id: string) => api.del(`/invites/${id}`),
    invalidate: [inviteKeys.list(tripId)],
    successToast: () => ({ title: 'Invite revoked', description: invite.email }),
    errorToast: (e) => ({ title: 'Could not revoke', description: e.message, tone: 'error' }),
  });
}

export function useChangeRole(tripId: string, member: Member) {
  return useMutationWithToast({
    mutationFn: ({ userId, role }: { userId: string; role: 'editor' | 'viewer' }) =>
      api.patch<{ member: Member }>(`/trips/${tripId}/members/${userId}`, { role }),
    invalidate: [tripKeys.trip(tripId), tripKeys.all],
    successToast: (_data, { role }) => ({ title: 'Role updated', description: `${member.name} is now ${role === 'editor' ? 'an editor' : 'a viewer'}`, tone: 'success' }),
    errorToast: (e) => ({ title: 'Could not change role', description: e.message, tone: 'error' }),
  });
}

export function useRemoveMember(tripId: string, member: Member, { isMe, tripName }: { isMe: boolean; tripName: string }) {
  return useMutationWithToast({
    mutationFn: (userId: string) => api.del(`/trips/${tripId}/members/${userId}`),
    invalidate: [tripKeys.trip(tripId), tripKeys.all],
    successToast: () => (isMe ? { title: 'You left the trip', description: tripName, tone: 'success' } : { title: 'Removed from trip', description: member.name, tone: 'success' }),
    errorToast: (e) => ({ title: 'Could not remove', description: e.message, tone: 'error' }),
  });
}
