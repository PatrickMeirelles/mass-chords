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
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  RATE_LIMITED: 'RATE_LIMITED',
  CAPTCHA_FAILED: 'CAPTCHA_FAILED',
  QUOTA_EXCEEDED: 'QUOTA_EXCEEDED',
  RESET_TOKEN_INVALID: 'RESET_TOKEN_INVALID',
  INTERNAL: 'INTERNAL',
} as const;

// The /api/me response lives in shared/auth.ts (spec 0002).
export { meResponseSchema, type MeResponse } from './auth';
