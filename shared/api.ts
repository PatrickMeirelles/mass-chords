import { z } from 'zod';

/** Error envelope used by every API error response (spec 0001, §7). */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const ERROR_CODES = {
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  AUTH_MISCONFIGURED: 'AUTH_MISCONFIGURED',
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION: 'VALIDATION',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  NOT_A_PDF: 'NOT_A_PDF',
  SHEET_IN_USE: 'SHEET_IN_USE',
  VERSION_CONFLICT: 'VERSION_CONFLICT',
  UNKNOWN_SHEET: 'UNKNOWN_SHEET',
  INTERNAL: 'INTERNAL',
} as const;

export const meResponseSchema = z.object({
  email: z.email(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
