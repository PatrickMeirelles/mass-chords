/** Bindings and vars available to the Pages Function (see wrangler.toml). */
export interface Env {
  DB: D1Database;
  SHEETS: R2Bucket;
  /** Cloudflare Turnstile secret (Pages secret). Required for sign-up outside dev mode. */
  TURNSTILE_SECRET?: string;
  /**
   * "dev" (only in .dev.vars) relaxes the session cookie for http://localhost and skips
   * Turnstile. It never bypasses authentication.
   */
  AUTH_MODE?: string;
  /**
   * PBKDF2 iterations for new hashes (default and max 100000). Lower it only if the
   * free plan's 10 ms CPU limit is hit (spec 0002 §7); old hashes keep working and
   * are upgraded on login when it is raised again. Tests use 1000.
   */
  PBKDF2_ITERATIONS?: string;
  /** Resend API key (Pages secret) for password-reset emails (spec 0002 §5.7). */
  RESEND_API_KEY?: string;
  /** Sender, e.g. "Cecília <nao-responda@example.com>" (Pages secret, kept out of git). */
  RESEND_FROM?: string;
}

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
}

export interface Variables {
  user: SessionUser;
  sessionHash: string;
}

export type AppEnv = { Bindings: Env; Variables: Variables };
