import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ROLE_RANK, type CreateTripInput, type Member, type Role, type Stop, type TripWithMembers } from '@wayfare/shared';
import { createContext, useContext, type ReactNode } from 'react';
import { api } from './api';

/* Query keys. Features add their own under ['trip', tripId, '<feature>']. */
export const tripKeys = {
  all: ['trips'] as const,
  trip: (tripId: string) => ['trip', tripId] as const,
  stops: (tripId: string) => ['trip', tripId, 'stops'] as const,
};

export function useTrips() {
  return useQuery({ queryKey: tripKeys.all, queryFn: async () => (await api.get<{ trips: TripWithMembers[] }>('/trips')).trips });
}

export function useTrip(tripId: string) {
  return useQuery({ queryKey: tripKeys.trip(tripId), queryFn: async () => (await api.get<{ trip: TripWithMembers }>(`/trips/${tripId}`)).trip });
}

/** All stops for a trip, ordered by day then position, unscheduled last. Shared by itinerary, map and overview. */
export function useStops(tripId: string) {
  return useQuery({ queryKey: tripKeys.stops(tripId), queryFn: async () => (await api.get<{ stops: Stop[] }>(`/trips/${tripId}/stops`)).stops });
}

export function useCreateTrip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTripInput) => api.post<{ trip: TripWithMembers }>('/trips', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: tripKeys.all }),
  });
}

/* ---------- Trip context: available to every tab inside /trips/:tripId ---------- */

export interface TripContextValue {
  trip: TripWithMembers;
  role: Role;
  members: Member[];
  canEdit: boolean;
  isOwner: boolean;
  memberById: (id: string | null | undefined) => Member | undefined;
}

const TripContext = createContext<TripContextValue | null>(null);

export function TripProvider({ trip, children }: { trip: TripWithMembers; children: ReactNode }) {
  const value: TripContextValue = {
    trip,
    role: trip.role,
    members: trip.members,
    canEdit: ROLE_RANK[trip.role] >= ROLE_RANK.editor,
    isOwner: trip.role === 'owner',
    memberById: (id) => trip.members.find((m) => m.id === id),
  };
  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

export function useTripContext(): TripContextValue {
  const ctx = useContext(TripContext);
  if (!ctx) throw new Error('useTripContext must be used inside a trip route');
  return ctx;
}

/** CSS colour for a trip day (matches --color-day-N in index.css). */
export function dayColor(dayIndex: number | null): string {
  if (dayIndex === null) return 'var(--color-muted)';
  return `var(--color-day-${dayIndex % 8})`;
}
