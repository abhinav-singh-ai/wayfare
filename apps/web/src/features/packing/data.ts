import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PackingCategory, PackingItem } from '@wayfare/shared';
import { useToast } from '@wayfare/ui';
import { api } from '../../lib/api';
import { useMutationWithToast } from '../../lib/useMutationWithToast';

export interface PackingData {
  items: PackingItem[];
}

export interface NewPackingItem {
  label: string;
  category: PackingCategory;
  assigneeId: string | null;
  quantity: number;
}

export type ItemPatch = Partial<Pick<PackingItem, 'label' | 'category' | 'assigneeId' | 'quantity' | 'checked'>>;

export const packingKey = (tripId: string) => ['trip', tripId, 'packing'] as const;

export function usePacking(tripId: string) {
  return useQuery({
    queryKey: packingKey(tripId),
    queryFn: () => api.get<PackingData>(`/trips/${tripId}/packing`),
  });
}

/** Shared mutations for one trip's packing list. Optimistic where the user sees the change immediately. */
export function usePackingMutations(tripId: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = packingKey(tripId);

  const invalidate = () => qc.invalidateQueries({ queryKey: key });
  const settled = { invalidate: [key], invalidateOn: 'settled', awaitInvalidation: true } as const;

  const setItems = (update: (items: PackingItem[]) => PackingItem[]) =>
    qc.setQueryData<PackingData>(key, (data) => (data ? { items: update(data.items) } : data));

  /** Cancel in-flight reads, snapshot the cache and apply a local change. Returns the snapshot for rollback. */
  const optimistic = async (update: (items: PackingItem[]) => PackingItem[]) => {
    await qc.cancelQueries({ queryKey: key });
    const previous = qc.getQueryData<PackingData>(key);
    setItems(update);
    return { previous };
  };

  const rollback = (context: { previous?: PackingData } | undefined) => {
    if (context?.previous) qc.setQueryData(key, context.previous);
  };

  const setChecked = useMutationWithToast({
    ...settled,
    mutationFn: ({ id, checked }: { id: string; checked: boolean }) => api.patch<{ item: PackingItem }>(`/packing/${id}`, { checked }),
    onMutate: ({ id, checked }) => optimistic((items) => items.map((i) => (i.id === id ? { ...i, checked } : i))),
    onError: (_err, _vars, context) => rollback(context),
    errorToast: () => ({ title: 'Could not update that item', description: 'Your change was reverted.', tone: 'error' }),
  });

  const add = useMutationWithToast({
    mutationFn: (input: NewPackingItem) => api.post<{ item: PackingItem }>(`/trips/${tripId}/packing`, input),
    invalidate: [key],
    awaitInvalidation: true,
    errorToast: (err) => ({ title: 'Could not add that item', description: err.message, tone: 'error' }),
  });

  const remove = useMutationWithToast({
    ...settled,
    mutationFn: (id: string) => api.del(`/packing/${id}`),
    onMutate: (id) => optimistic((items) => items.filter((i) => i.id !== id)),
    onError: (_err, _vars, context) => rollback(context),
    errorToast: () => ({ title: 'Could not remove that item', tone: 'error' }),
  });

  /** Edit any of label, category, assignee, quantity. Optimistic; the caller decides how to report errors. */
  const update = useMutationWithToast({
    ...settled,
    mutationFn: ({ id, patch }: { id: string; patch: ItemPatch }) => api.patch<{ item: PackingItem }>(`/packing/${id}`, patch),
    onMutate: ({ id, patch }) => optimistic((items) => items.map((i) => (i.id === id ? { ...i, ...patch } : i))),
    onError: (_err, _vars, context) => rollback(context),
  });

  /** Persist a new full order for the trip. Positions are set to each id's index in `ids`. */
  const reorder = useMutationWithToast({
    ...settled,
    mutationFn: (ids: string[]) => api.post<{ items: PackingItem[] }>(`/trips/${tripId}/packing/reorder`, { ids }),
    onMutate: (ids) =>
      optimistic((items) => {
        const byId = new Map(items.map((i) => [i.id, i]));
        return ids.flatMap((id, position) => {
          const item = byId.get(id);
          return item ? [{ ...item, position }] : [];
        });
      }),
    onError: (_err, _vars, context) => rollback(context),
    errorToast: () => ({ title: 'Could not reorder the list', description: 'Your change was undone.', tone: 'error' }),
  });

  /** Re-create a deleted item at its old index. The new row gets a new id, so this is a fresh create plus a reorder. */
  const restore = async (item: PackingItem, index: number) => {
    try {
      const { item: created } = await api.post<{ item: PackingItem }>(`/trips/${tripId}/packing`, {
        label: item.label,
        category: item.category,
        assigneeId: item.assigneeId,
        quantity: item.quantity,
      });
      if (item.checked) await api.patch(`/packing/${created.id}`, { checked: true });
      const others = (qc.getQueryData<PackingData>(key)?.items ?? []).map((i) => i.id).filter((id) => id !== created.id);
      others.splice(Math.min(index, others.length), 0, created.id);
      await api.post(`/trips/${tripId}/packing/reorder`, { ids: others });
    } catch (err) {
      toast({ title: 'Could not restore that item', description: (err as Error).message, tone: 'error' });
    } finally {
      invalidate();
    }
  };

  return { setChecked, add, remove, restore, update, reorder, invalidate };
}
