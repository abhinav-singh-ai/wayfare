import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateInviteInput, Invite, Member } from '@wayfare/shared';
import { api } from '../../lib/api';
import { tripKeys } from '../../lib/trips';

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
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateInviteInput) => api.post<{ invite: Invite }>(`/trips/${tripId}/invites`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: inviteKeys.list(tripId) }),
  });
}

export function useRevokeInvite(tripId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/invites/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: inviteKeys.list(tripId) }),
  });
}

export function useChangeRole(tripId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: 'editor' | 'viewer' }) =>
      api.patch<{ member: Member }>(`/trips/${tripId}/members/${userId}`, { role }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tripKeys.trip(tripId) });
      qc.invalidateQueries({ queryKey: tripKeys.all });
    },
  });
}

export function useRemoveMember(tripId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api.del(`/trips/${tripId}/members/${userId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tripKeys.trip(tripId) });
      qc.invalidateQueries({ queryKey: tripKeys.all });
    },
  });
}
