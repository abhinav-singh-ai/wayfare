import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Template, TripWithMembers, UseTemplateInput } from '@wayfare/shared';
import { api } from './api';
import { tripKeys } from './trips';

export const templateKeys = { all: ['templates'] as const };

/** My saved templates, newest first. */
export function useTemplates() {
  return useQuery({ queryKey: templateKeys.all, queryFn: async () => (await api.get<{ templates: Template[] }>('/templates')).templates });
}

/** Owner only: snapshot a trip's itinerary as a template. */
export function useSaveAsTemplate(tripId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api.post<{ template: Template }>(`/trips/${tripId}/save-as-template`, { name }),
    onSuccess: () => qc.invalidateQueries({ queryKey: templateKeys.all }),
  });
}

/** Create a new trip, with the template's stops, starting on `startDate`. */
export function useStartFromTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ templateId, ...input }: UseTemplateInput & { templateId: string }) =>
      api.post<{ trip: TripWithMembers; stopCount: number }>(`/templates/${templateId}/use`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: tripKeys.all }),
  });
}
