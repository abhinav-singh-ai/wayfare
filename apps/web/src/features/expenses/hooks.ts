import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BalancesResponse, CreateExpenseInput, CreateSettlementInput, Expense, Settlement } from '@wayfare/shared';
import { api } from '../../lib/api';

export const expenseKeys = {
  expenses: (tripId: string) => ['trip', tripId, 'expenses'] as const,
  balances: (tripId: string) => ['trip', tripId, 'balances'] as const,
};

export function useExpenses(tripId: string) {
  return useQuery({
    queryKey: expenseKeys.expenses(tripId),
    queryFn: async () => (await api.get<{ expenses: Expense[] }>(`/trips/${tripId}/expenses`)).expenses,
  });
}

export function useBalances(tripId: string) {
  return useQuery({
    queryKey: expenseKeys.balances(tripId),
    queryFn: () => api.get<BalancesResponse>(`/trips/${tripId}/balances`),
  });
}

function useInvalidate(tripId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: expenseKeys.expenses(tripId) }),
      qc.invalidateQueries({ queryKey: expenseKeys.balances(tripId) }),
      // The overview summary shows total spent.
      qc.invalidateQueries({ queryKey: ['trip', tripId, 'summary'] }),
    ]);
}

export function useSaveExpense(tripId: string, expenseId?: string) {
  const invalidate = useInvalidate(tripId);
  return useMutation({
    mutationFn: (input: CreateExpenseInput) =>
      expenseId ? api.patch<{ expense: Expense }>(`/expenses/${expenseId}`, input) : api.post<{ expense: Expense }>(`/trips/${tripId}/expenses`, input),
    onSuccess: invalidate,
  });
}

export function useDeleteExpense(tripId: string) {
  const invalidate = useInvalidate(tripId);
  return useMutation({ mutationFn: (id: string) => api.del(`/expenses/${id}`), onSuccess: invalidate });
}

export function useCreateSettlement(tripId: string) {
  const invalidate = useInvalidate(tripId);
  return useMutation({
    mutationFn: (input: CreateSettlementInput) => api.post<{ settlement: Settlement }>(`/trips/${tripId}/settlements`, input),
    onSuccess: invalidate,
  });
}
