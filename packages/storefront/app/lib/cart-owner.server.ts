import {CUSTOMER_ID_QUERY} from '~/graphql/customer-account/AccountToolsQueries';
import type {CustomerAccountSettings} from './settings.server';

type AccountReader = {
  isLoggedIn(): Promise<boolean>;
  query(document: string): Promise<{data?: unknown; errors?: unknown}>;
};

/** `foreign` is a cart linked to somebody who is not the signed-in visitor. */
export type CartOwner = 'guest' | 'own' | 'foreign' | 'unknown';

function field(value: unknown, name: string): unknown {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[name] : undefined;
}

/** Two Shopify APIs name the customer; only the number identifies the person. */
function customerNumber(id: unknown): string | null {
  return typeof id === 'string' ? /^gid:\/\/shopify\/Customer\/(\d+)(?:\?|$)/.exec(id)?.[1] ?? null : null;
}

/**
 * A linked cart carries a customer's identity, gift note and prefilled checkout.
 * A session can end without a sign-out, so the cart in this browser is compared
 * with the visitor on every use instead of trusting the cookie.
 */
export async function cartOwner(
  cart: unknown, account: AccountReader, settings: Pick<CustomerAccountSettings, 'enabled'>,
): Promise<CartOwner> {
  const linkedTo = field(field(field(cart, 'buyerIdentity'), 'customer'), 'id');
  if (!linkedTo) return 'guest';
  if (!settings.enabled) return 'foreign';
  try {
    if (!(await account.isLoggedIn())) return 'foreign';
    const result = await account.query(CUSTOMER_ID_QUERY);
    const visitor = result.errors ? null : customerNumber(field(field(result.data, 'customer'), 'id'));
    if (!visitor) return 'unknown';
    return visitor === customerNumber(linkedTo) ? 'own' : 'foreign';
  } catch {
    return 'unknown';
  }
}
