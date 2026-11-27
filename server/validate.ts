import type { z } from 'zod';
import { ERROR_CODES } from '../shared/api';
import { HttpError } from './errors';

/** Parses with zod or throws `422 VALIDATION` with the first issue message. */
export function parseOr422<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const message = result.error.issues[0]?.message ?? 'Dados inválidos.';
    throw new HttpError(422, ERROR_CODES.VALIDATION, message);
  }
  return result.data;
}

export async function readJson(req: { json: () => Promise<unknown> }): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, ERROR_CODES.VALIDATION, 'JSON inválido.');
  }
}
