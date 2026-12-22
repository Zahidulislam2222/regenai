/** Request headers a client must not set itself: they name the buyer's address or a trace. */
const restrictedHeaders = new Set([
  'forwarded',
  'oxygen-buyer-ip',
  'x-shopify-client-ip',
  'x-shopify-client-ip-sig',
  'request-id',
  'x-request-id',
]);

export function isRestrictedHeader(name: string): boolean {
  const normalized = name.toLowerCase();
  return restrictedHeaders.has(normalized) || normalized.startsWith('x-forwarded-');
}

export function withoutRestrictedHeaders(request: Request): Request {
  const names = [...request.headers.keys()].filter(isRestrictedHeader);
  if (names.length === 0) return request;
  const headers = new Headers(request.headers);
  for (const name of names) headers.delete(name);
  return new Request(request, {headers});
}

/**
 * HTML, route data (`.data` / turbo-stream), anything setting a cookie and
 * anything without its own cache policy may carry per-visitor state, so shared
 * caches must not store it. Responses that explicitly choose a policy and set
 * no cookie (robots, sitemap) keep their own header.
 */
export function protectPrivateResponse(response: Response, pathname: string): Response {
  const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  let policy: string | null = null;
  if (contentType === 'text/html') {
    policy = 'private, no-store, no-transform';
  } else if (
    pathname.endsWith('.data')
    || contentType === 'text/x-script'
    || response.headers.has('set-cookie')
    || !response.headers.has('cache-control')
  ) {
    policy = 'private, no-store';
  }
  if (!policy) return response;
  const headers = new Headers(response.headers);
  headers.set('cache-control', policy);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
