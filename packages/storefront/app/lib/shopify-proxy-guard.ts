/**
 * Hydrogen's request handler forwards two Shopify paths to Shopify before any
 * application route runs: the Storefront API endpoint and the storefront MCP
 * endpoint. This storefront calls Shopify server-side, so neither relay is
 * needed, and leaving them open would let any client bypass route-level gates
 * such as the closed cart. Both are refused unconditionally. Enabling Shopify
 * analytics consent later needs the same-origin Storefront API path; reopening
 * it is a recorded decision (see ADR-022), not a configuration flag.
 * The path shapes are Hydrogen protocol constants, not deployment configuration.
 */
const STOREFRONT_API_PROXY_PATH = /^\/api\/[^/]+\/graphql\.json$/i;
const STOREFRONT_MCP_PROXY_PATH = /^\/api\/mcp(?:\/.*)?$/i;

export function isBlockedShopifyProxyPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/{2,}/g, '/');
  return STOREFRONT_API_PROXY_PATH.test(normalized) || STOREFRONT_MCP_PROXY_PATH.test(normalized);
}

export function blockedShopifyProxyResponse(): Response {
  return new Response('Not found', {
    status: 404,
    headers: {'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store'},
  });
}
