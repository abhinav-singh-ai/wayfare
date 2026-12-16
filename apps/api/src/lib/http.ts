import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { z } from 'zod';

export class HttpError extends Error {
  constructor(
    public status: ContentfulStatusCode,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = 'Not found') => new HttpError(404, 'not_found', what);
export const forbidden = (why = 'You do not have access to do that') => new HttpError(403, 'forbidden', why);
export const badRequest = (why: string, details?: unknown) => new HttpError(400, 'bad_request', why, details);
export const unauthorized = () => new HttpError(401, 'unauthorized', 'Please log in');

/** Parse and validate the JSON body. Throws a 400 with field errors when invalid. */
export async function parseBody<S extends z.ZodType>(c: Context, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw badRequest('Body must be JSON');
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      fields[key] ??= issue.message;
    }
    throw badRequest(Object.values(fields)[0] ?? 'Invalid request', { fields });
  }
  return result.data;
}
