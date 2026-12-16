import { useMutation, useQueryClient, type QueryKey, type UseMutationOptions } from '@tanstack/react-query';
import { useToast, type ToastOptions } from '@wayfare/ui';

export interface MutationWithToastOptions<TData, TVars, TContext = unknown>
  extends Omit<UseMutationOptions<TData, Error, TVars, TContext>, 'onSuccess' | 'onSettled' | 'onError'> {
  /** Query keys to invalidate. */
  invalidate?: readonly QueryKey[];
  /** When to invalidate: after a success (default) or once the mutation settles, success or not. */
  invalidateOn?: 'success' | 'settled';
  /** Keep the mutation pending until the invalidated queries have refetched. Off by default. */
  awaitInvalidation?: boolean;
  /** Toast shown on success. Return null to stay quiet. Omit for no toast. */
  successToast?: (data: TData, variables: TVars) => ToastOptions | null;
  /** Toast shown on failure. Return null to stay quiet. Omit for no toast (e.g. the form shows the error inline). */
  errorToast?: (error: Error, variables: TVars) => ToastOptions | null;
  /** Runs on failure before the error toast, e.g. to roll back an optimistic update. */
  onError?: (error: Error, variables: TVars, context: TContext | undefined) => void;
}

/**
 * `useMutation` plus the three things every feature was doing by hand: invalidate queries,
 * toast on success, toast on failure. Call-site callbacks passed to `mutate()` still run afterwards.
 */
export function useMutationWithToast<TData, TVars, TContext = unknown>(options: MutationWithToastOptions<TData, TVars, TContext>) {
  const { invalidate, invalidateOn = 'success', awaitInvalidation = false, successToast, errorToast, onError, ...rest } = options;
  const qc = useQueryClient();
  const toast = useToast();

  const runInvalidation = () => {
    const pending = Promise.all((invalidate ?? []).map((queryKey) => qc.invalidateQueries({ queryKey })));
    return awaitInvalidation ? pending : undefined;
  };

  return useMutation<TData, Error, TVars, TContext>({
    ...rest,
    onSuccess: async (data, variables) => {
      if (invalidateOn === 'success') await runInvalidation();
      const t = successToast?.(data, variables);
      if (t) toast(t);
    },
    onError: (error, variables, context) => {
      onError?.(error, variables, context);
      const t = errorToast?.(error, variables);
      if (t) toast(t);
    },
    onSettled: () => (invalidateOn === 'settled' ? runInvalidation() : undefined),
  });
}
