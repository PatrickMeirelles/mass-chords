import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: ['shared/**/*.test.ts', 'src/**/*.test.{ts,tsx}', 'server/**/*.test.ts', 'config-tests/**/*.test.ts'],
        },
      },
      {
        plugins: [
          cloudflareTest(async () => ({
            // Bindings are declared here (not read from wrangler.toml) so tests never
            // depend on deploy-time values. Each test file gets isolated D1/R2 storage.
            config: false,
            miniflare: {
              compatibilityDate: '2026-11-01',
              d1Databases: ['DB', 'DB_UPGRADE'],
              r2Buckets: ['SHEETS'],
              bindings: { TEST_MIGRATIONS: await readD1Migrations('migrations') },
            },
          })),
        ],
        test: {
          name: 'workers',
          include: ['test/**/*.test.ts'],
          setupFiles: ['test/apply-migrations.ts'],
        },
      },
    ],
  },
});
