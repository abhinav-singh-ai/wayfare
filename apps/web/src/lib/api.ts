import type { ApiErrorBody } from '@wayfare/shared';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { fields?: Record<string, string> } & Record<string, unknown>,
  ) {
    super(message);
  }

  /** Field-level validation messages from a 400, keyed by field name. */
  get fields(): Record<string, string> {
    return this.details?.fields ?? {};
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'include',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let err: ApiErrorBody['error'] = { code: 'http_error', message: `Request failed (${res.status})` };
    try {
      err = ((await res.json()) as ApiErrorBody).error ?? err;
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, err.code, err.message, err.details as ApiError['details']);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Paths are relative to /api, e.g. api.get('/trips'). */
export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: <T = { ok: true }>(path: string) => request<T>('DELETE', path),
};
