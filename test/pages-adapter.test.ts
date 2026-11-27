import { describe, expect, it } from 'vitest';
import { onRequest } from '../functions/api/[[route]]';
import { apiRequest, createUser, resetDb, testEnv } from './helpers';

describe('Pages Functions adapter', () => {
  it('delegates /api/* to the Hono app (with the session cookie)', async () => {
    await resetDb();
    const user = await createUser('adapter@example.com');
    const context = {
      request: apiRequest('/api/me', { headers: { Cookie: user.cookie } }),
      env: testEnv(),
      waitUntil: () => {},
      passThroughOnException: () => {},
    } as unknown as Parameters<typeof onRequest>[0];
    const res = await onRequest(context);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: user.id, email: 'adapter@example.com' });
  });
});
