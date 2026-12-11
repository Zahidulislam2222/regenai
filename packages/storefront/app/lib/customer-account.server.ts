import type {StorefrontSettings} from './settings.server';

export function requireCustomerAccountEnabled(
  settings: Pick<StorefrontSettings, 'customerAccount'>,
): void {
  if (!settings.customerAccount.enabled) {
    throw new Response(null, {status: 404});
  }
}

export function requireSameOriginPost(request: Request, canonicalOrigin: string): void {
  if (request.method !== 'POST') {
    throw new Response('Method not allowed.', {status: 405, headers: {Allow: 'POST'}});
  }
  if (request.headers.get('Origin') !== canonicalOrigin) {
    throw new Response('Forbidden.', {status: 403});
  }
}

export type AccountOrder = {id: string; name: string; date: string; isoDate: string; status: string | null; total: string};
export type AccountOrders = {state: 'ok'; orders: AccountOrder[]} | {state: 'unavailable'};

type OrdersClient = {
  query: (document: string, options: {variables: {first: number}}) => Promise<{data?: unknown; errors?: unknown}>;
};

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

/** "PARTIALLY_REFUNDED" becomes "Partially refunded"; the value comes from Shopify's enum. */
function readableStatus(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[A-Z_]{1,40}$/.test(value)) return null;
  const words = value.toLowerCase().replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function toAccountOrder(value: unknown, locale: string): AccountOrder | null {
  const node = record(value);
  const price = record(node?.totalPrice);
  if (!node || !price || typeof node.id !== 'string' || typeof node.name !== 'string' ||
      typeof node.processedAt !== 'string' || typeof price.amount !== 'string' ||
      typeof price.currencyCode !== 'string') return null;
  const processed = new Date(node.processedAt);
  const amount = Number(price.amount);
  if (Number.isNaN(processed.getTime()) || !Number.isFinite(amount)) return null;
  let total: string;
  try {
    total = new Intl.NumberFormat(locale, {style: 'currency', currency: price.currencyCode}).format(amount);
  } catch {
    return null;
  }
  return {
    id: node.id,
    name: node.name,
    isoDate: processed.toISOString(),
    // The server does not know the customer's time zone, so the date is shown in
    // UTC and says so instead of silently showing a possibly different day.
    date: new Intl.DateTimeFormat(locale, {year: 'numeric', month: 'short', day: 'numeric',
      timeZone: 'UTC', timeZoneName: 'short'}).format(processed),
    status: readableStatus(node.financialStatus),
    total,
  };
}

/**
 * Reads the signed-in customer's most recent orders. Anything Shopify does not
 * return cleanly becomes an honest "unavailable" state; orders are never invented.
 * A Response thrown by the SDK (for example its sign-in redirect) is passed on.
 */
export async function listRecentOrders(
  customerAccount: OrdersClient,
  document: string,
  options: {first: number; locale: string; onFailure: () => void},
): Promise<AccountOrders> {
  let result;
  try {
    result = await customerAccount.query(document, {variables: {first: options.first}});
  } catch (error) {
    if (error instanceof Response) throw error;
    options.onFailure();
    return {state: 'unavailable'};
  }
  const nodes = record(record(record(result.data)?.customer)?.orders)?.nodes;
  if (result.errors || !Array.isArray(nodes)) {
    options.onFailure();
    return {state: 'unavailable'};
  }
  const orders = nodes.map((node) => toAccountOrder(node, options.locale));
  if (orders.some((order) => order === null)) {
    options.onFailure();
    return {state: 'unavailable'};
  }
  return {state: 'ok', orders: (orders as AccountOrder[]).slice(0, options.first)};
}
