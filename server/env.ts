/** Bindings and vars available to the Pages Function (see wrangler.toml). */
export interface Env {
  DB: D1Database;
  SHEETS: R2Bucket;
  /** e.g. "myteam.cloudflareaccess.com" (with or without https://). */
  ACCESS_TEAM_DOMAIN?: string;
  /** Application Audience (AUD) tag of the Access application. */
  ACCESS_AUD?: string;
  /** Optional second allowlist, comma separated. */
  ALLOWED_EMAILS?: string;
  /** "dev" skips JWT verification. Only ever set in .dev.vars. */
  AUTH_MODE?: string;
}

export interface Variables {
  email: string;
}

export type AppEnv = { Bindings: Env; Variables: Variables };
