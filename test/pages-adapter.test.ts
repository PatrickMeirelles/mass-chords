import { describe, expect, it } from 'vitest';
import { onRequest } from '../functions/api/[[route]]';
import { apiRequest, testEnv } from './helpers';

describe('Pages Functions adapter', () => {
  it('delegates /api/* to the Hono app', async () => {
    const context = {
      request: apiRequest('/api/me'),
      env: testEnv({ AUTH_MODE: 'dev' }),
      waitUntil: () => {},
      passThroughOnException: () => {},
    } as unknown as Parameters<typeof onRequest>[0];
    const res = await onRequest(context);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: 'dev@localhost.test' });
  });
});
