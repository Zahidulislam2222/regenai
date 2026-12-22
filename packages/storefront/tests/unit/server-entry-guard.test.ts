// @vitest-environment node

import {beforeEach, describe, expect, it, vi} from 'vitest';

// The real entry loads the generated server build and Hydrogen; both are replaced
// so this test checks only the wiring in server.ts.
const handleRequest = vi.fn(async () => new Response('routed', {status: 200}));
const createRequestHandler = vi.fn(() => handleRequest);

vi.mock('virtual:react-router/server-build', () => ({}));
vi.mock('@shopify/hydrogen', () => ({createRequestHandler}));
vi.mock('~/lib/context', () => ({
  createHydrogenRouterContext: vi.fn(async () => ({
    settings: {mode: 'production', analytics: {enabled: false}},
    session: {isPending: false, commit: vi.fn()},
  })),
}));

const {default: entry} = await import('../../server');

const executionContext = {waitUntil: () => undefined};
const call = (path: string, method = 'GET') =>
  entry.fetch(new Request(`https://store.example${path}`, {method}), {} as Env, executionContext);

describe('server entry Shopify proxy guard wiring', () => {
  beforeEach(() => {
    handleRequest.mockClear();
    createRequestHandler.mockClear();
  });

  it.each(['/api/2026-04/graphql.json', '/api/unstable/graphql.json', '/api/mcp'])(
    'refuses %s before Hydrogen can relay it',
    async (path) => {
      const response = await call(path, 'POST');
      expect(response.status).toBe(404);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(handleRequest).not.toHaveBeenCalled();
    },
  );

  it('routes application paths through Hydrogen with tracking tied to analytics', async () => {
    const response = await call('/products/pulse-one');
    expect(response.status).toBe(200);
    expect(handleRequest).toHaveBeenCalledTimes(1);
    expect(createRequestHandler).toHaveBeenCalledWith(
      expect.objectContaining({collectTrackingInformation: false}),
    );
  });

  it('keeps private responses out of shared caches and hides hosting headers from the application', async () => {
    handleRequest.mockResolvedValueOnce(new Response('{}', {headers: {'Set-Cookie': 'cart=1', 'Cache-Control': 'public, max-age=60'}}));
    const response = await entry.fetch(new Request('https://store.example/cart.data',
      {headers: {'X-Forwarded-Host': 'evil.example', Accept: 'text/html'}}), {} as Env, executionContext);
    expect(response.headers.get('cache-control')).toMatch(/no-store/);
    const seen = (handleRequest.mock.calls[0] as unknown as [Request])[0];
    expect([seen.headers.get('x-forwarded-host'), seen.headers.get('accept')]).toEqual([null, 'text/html']);
  });

  it('returns an application 404 unchanged instead of looking up Shopify redirects', async () => {
    handleRequest.mockResolvedValueOnce(new Response('missing', {status: 404}));
    const response = await call('/products/unknown?return_to=/x');
    expect(response.status).toBe(404);
  });
});
