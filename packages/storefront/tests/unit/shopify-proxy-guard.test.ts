// @vitest-environment node

import {describe, expect, it} from 'vitest';
import {
  blockedShopifyProxyResponse,
  isBlockedShopifyProxyPath,
} from '../../app/lib/shopify-proxy-guard';

describe('Shopify proxy guard', () => {
  it.each([
    '/api/2026-04/graphql.json',
    '/api/unstable/graphql.json',
    '/API/2026-04/GraphQL.JSON',
    '/api//2026-04/graphql.json',
  ])('blocks the Storefront API relay %s', (path) => {
    expect(isBlockedShopifyProxyPath(path)).toBe(true);
  });

  it.each(['/api/mcp', '/api/mcp/', '/api/mcp/tools', '/API/MCP'])(
    'blocks the storefront MCP relay %s',
    (path) => {
      expect(isBlockedShopifyProxyPath(path)).toBe(true);
    },
  );

  it.each(['/', '/cart', '/products/pulse-one', '/api', '/api/2026-04', '/apis/mcp', '/assistant/api/chat'])(
    'leaves application path %s to the router',
    (path) => {
      expect(isBlockedShopifyProxyPath(path)).toBe(false);
    },
  );

  it('answers a blocked relay with an uncached 404', async () => {
    const response = blockedShopifyProxyResponse();
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toBe('Not found');
  });
});
