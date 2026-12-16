import { useQuery } from '@tanstack/react-query';
import type { BalancesResponse, CreateExpenseInput, CreateSettlementInput, Expense, Settlement } from '@wayfare/shared';
import { api } from '../../lib/api';
import { useMutationWithToast } from '../../lib/useMutationWithToast';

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

/** Everything a change to expenses or settlements can affect. */
const affected = (tripId: string) => [
  expenseKeys.expenses(tripId),
  expenseKeys.balances(tripId),
  // The overview summary shows total spent.
  ['trip', tripId, 'summary'],
];

export function useSaveExpense(tripId: string, expenseId?: string) {
  return useMutationWithToast({
    mutationFn: (input: CreateExpenseInput) =>
      expenseId ? api.patch<{ expense: Expense }>(`/expenses/${expenseId}`, input) : api.post<{ expense: Expense }>(`/trips/${tripId}/expenses`, input),
    invalidate: affected(tripId),
    awaitInvalidation: true,
    successToast: (_data, input) => ({ title: expenseId ? 'Expense updated' : 'Expense added', description: input.title, tone: 'success' }),
  });
}

export function useDeleteExpense(tripId: string, expense?: Pick<Expense, 'title'>) {
  return useMutationWithToast({
    mutationFn: (id: string) => api.del(`/expenses/${id}`),
    invalidate: affected(tripId),
    awaitInvalidation: true,
    successToast: () => ({ title: 'Expense deleted', description: expense?.title, tone: 'success' }),
    errorToast: (e) => ({ title: 'Could not delete', description: e.message, tone: 'error' }),
  });
}

/** `describe` builds the success toast's description from what was paid, e.g. "Maya paid Leo €20.00". */
export function useCreateSettlement(tripId: string, describe: (input: CreateSettlementInput) => string) {
  return useMutationWithToast({
    mutationFn: (input: CreateSettlementInput) => api.post<{ settlement: Settlement }>(`/trips/${tripId}/settlements`, input),
    invalidate: affected(tripId),
    awaitInvalidation: true,
    successToast: (_data, input) => ({ title: 'Settled up', description: describe(input), tone: 'success' }),
    errorToast: (e) => ({ title: 'Could not record payment', description: e.message, tone: 'error' }),
  });
}
