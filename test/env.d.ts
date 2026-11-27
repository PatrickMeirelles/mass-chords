import type { D1Migration } from '@cloudflare/vitest-plugin';
import type { Env } from '../server/env';

declare global {
  namespace Cloudflare {
    interface Env extends ProjectEnv {
      TEST_MIGRATIONS: D1Migration[];
      /** Separate database for the 0001 → 0002 upgrade test (no migrations applied up front). */
      DB_UPGRADE: D1Database;
    }
  }
}
type ProjectEnv = Env;
