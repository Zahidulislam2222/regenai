import {CartForm, type CartReturn} from '@shopify/hydrogen';
import {data, redirect, useLoaderData, type MetaFunction} from 'react-router';
import type {Route} from './+types/cart';
import {cartOwner} from '~/lib/cart-owner.server';
import {CartView} from '~/features/recovery/Experience';
import {ShopifySandboxCartView} from '~/features/recovery/ShopifySandboxCartView';
import {listShopifyProducts} from '~/lib/shopify-catalog.server';
import {
  cartMessage,
  expiredSandboxCartCookie,
  inspectSandboxCart,
  validateSandboxAdd,
  validateSandboxNote,
  validateSandboxRemove,
  validateSandboxUpdate,
  validatedSandboxCheckoutUrl,
  type CartMessage,
} from '~/lib/sandbox-cart.server';
import {logSafeError} from '~/lib/safe-logger.server';

export type SandboxCartNotice = 'reset' | 'foreign' | 'over-limit' | null;

export const meta: MetaFunction = () => [
  {title: 'Ordering — RegenAI'},
  {name: 'robots', content: 'noindex, nofollow'},
];

type Context = Route.LoaderArgs['context'];

const ownerOf = (context: Context, cart: unknown) =>
  cartOwner(cart, context.customerAccount as never, context.settings.customerAccount);

/**
 * Links a guest cart to the signed-in customer. The cart stays usable when
 * Shopify refuses or cannot be read again, so a failure is only logged.
 */
async function withCustomer(context: Context, cart: CartReturn | null): Promise<CartReturn | null> {
  if (!cart?.id || !context.settings.customerAccount.enabled) return cart;
  try {
    if (!(await context.customerAccount.isLoggedIn())) return cart;
    // Hydrogen adds the signed-in customer's token to every buyer identity it sends.
    const result = await context.cart.updateBuyerIdentity({});
    const linked = result.errors?.length || result.userErrors?.length ? null : await context.cart.get();
    if (linked?.id && !linked.errors) return linked;
  } catch { /* Logged below. */ }
  logSafeError('cartLinkFailed');
  return cart;
}

/** Back to the cart with a short explanation: an error page would hide the cart the visitor still has. */
function backToCart(message: CartMessage | null, headers?: HeadersInit): Response {
  return redirect(message ? `/cart?message=${message}` : '/cart', {status: 303, headers});
}

export async function loader({request, context}: Route.LoaderArgs) {
  if (!context.settings.sandboxCheckoutEnabled) return {enabled: false as const};
  const limits = context.settings.sandboxCart;
  const storedCartId = context.cart.getCartId();
  const stored = await context.cart.get();
  const owner = await ownerOf(context, stored);
  const cart = owner === 'guest' ? await withCustomer(context, stored) : stored;
  const products = await listShopifyProducts(
    (document, options) => context.storefront.query(document, options), context.settings.catalog);
  const state = inspectSandboxCart(cart, products, limits);
  const shared = {
    enabled: true as const,
    maxLineQuantity: limits.maxLineQuantity,
    maxTotalQuantity: limits.maxTotalQuantity,
    maxNoteLength: limits.maxNoteLength,
    message: cartMessage(request),
  };
  const empty = {...shared, cart: null, checkoutUrl: null, foreignLineIds: [] as string[]};
  const forgetCart = {headers: {'Set-Cookie': expiredSandboxCartCookie(context.settings.secureCookies)}};
  if (owner === 'foreign') return data({...empty, notice: null as SandboxCartNotice, message: 'private' as CartMessage}, forgetCart);
  if (state.state === 'upstream-error' || owner === 'unknown') {
    // Temporary: keep the stored reference so a retry can still find the cart.
    throw new Response('Shopify could not load the cart. Try again.', {status: 502});
  }
  if (state.state === 'unreadable') {
    // The stored cart cannot be understood, so drop the reference instead of
    // leaving the visitor with a page that fails until the cookie expires.
    return data({...empty, notice: 'reset' as SandboxCartNotice}, forgetCart);
  }
  if (state.state === 'absent') {
    // A stored reference to a cart Shopify no longer holds (expired or checked
    // out) is dropped quietly so the next add starts a fresh cart.
    return storedCartId
      ? data({...empty, notice: null as SandboxCartNotice}, forgetCart)
      : {...empty, notice: null as SandboxCartNotice};
  }
  // The page needs no customer identity, so none is sent to the browser.
  const {buyerIdentity: _identity, ...visible} = {...cart} as CartReturn;
  const notice: SandboxCartNotice = state.foreignLineIds.length > 0 ? 'foreign'
    : state.overLimit ? 'over-limit' : null;
  return {
    ...shared,
    // The cart object carries Shopify's checkout address too. When checkout is
    // withheld it is blanked here, so the address is not in the page data either.
    cart: (notice === null ? visible : {...visible, checkoutUrl: ''}) as CartReturn,
    // Checkout is offered only for a cart that is entirely owned and within limits.
    checkoutUrl: notice === null
      ? validatedSandboxCheckoutUrl(cart?.checkoutUrl, context.settings.checkoutDomain) : null,
    notice,
    foreignLineIds: state.foreignLineIds,
  };
}

export async function action({request, context}: Route.ActionArgs) {
  if (!context.settings.sandboxCheckoutEnabled) {
    throw new Response('Sandbox checkout is not enabled for this concept experience.', {status: 501});
  }
  const limits = context.settings.sandboxCart;
  const formData = await request.formData();
  let intent: string | undefined;
  let inputs: Record<string, unknown>;
  try {
    const parsed = CartForm.getFormInput(formData);
    intent = parsed.action;
    inputs = parsed.inputs as Record<string, unknown>;
  } catch {
    throw new Response('Invalid cart request.', {status: 400});
  }
  if (intent !== CartForm.ACTIONS.LinesAdd && intent !== CartForm.ACTIONS.LinesUpdate &&
      intent !== CartForm.ACTIONS.LinesRemove && intent !== CartForm.ACTIONS.NoteUpdate) {
    throw new Response('Unsupported sandbox cart action.', {status: 400});
  }
  const storedCartId = context.cart.getCartId();
  const stored = await context.cart.get();
  const owner = await ownerOf(context, stored);
  // Somebody else's cart is never read or changed: it counts as a cart that is gone.
  const fetched = owner === 'foreign' ? null : stored;
  const products = await listShopifyProducts(
    (document, options) => context.storefront.query(document, options), context.settings.catalog);
  const before = inspectSandboxCart(fetched, products, limits);
  const forgetCart = {'Set-Cookie': expiredSandboxCartCookie(context.settings.secureCookies)};
  if (before.state === 'upstream-error' || owner === 'unknown') throw backToCart('failed');
  if (before.state === 'unreadable') throw backToCart('reset', forgetCart);
  // The stored reference points at a cart Shopify no longer holds.
  const stale = before.state === 'absent' && Boolean(storedCartId);
  if (stale && intent !== CartForm.ACTIONS.LinesAdd) {
    throw backToCart(owner === 'foreign' ? 'private' : 'expired', forgetCart);
  }
  const current = before.state === 'ok' ? fetched : null;
  const currentLines = before.state === 'ok' ? before.lines : [];
  // A line from outside the owned catalog can always be removed; nothing else
  // is allowed until it is gone.
  if (before.state === 'ok' && before.foreignLineIds.length > 0 && intent !== CartForm.ACTIONS.LinesRemove) {
    throw backToCart(null); // The cart page names the item and explains what to do.
  }

  // The answer may be lost after Shopify saved the change, so nothing is claimed.
  const write = async <T,>(change: Promise<T>): Promise<T> => {
    try {
      return await change;
    } catch {
      logSafeError('cartWriteUnconfirmed');
      throw backToCart('unconfirmed');
    }
  };
  let result;
  // Set only for a write that raises a quantity; lowering one cannot break a limit.
  let revert: ((cartId: string) => Promise<unknown>) | null = null;
  if (intent === CartForm.ACTIONS.LinesAdd) {
    let lines: {merchandiseId: string; quantity: number}[];
    try {
      lines = validateSandboxAdd(inputs.lines, current, products, limits);
    } catch {
      throw new Response('Invalid or unavailable sandbox line.', {status: 400});
    }
    // A stale reference would make Shopify reject the add, so start a new cart.
    result = await write(stale ? context.cart.create({lines}) : context.cart.addLines(lines));
    const added = lines[0];
    revert = async (cartId) => {
      const latest = inspectSandboxCart(await context.cart.get({cartId}), products, limits);
      const line = latest.state === 'ok'
        ? latest.lines.find((item) => item.merchandiseId === added.merchandiseId) : undefined;
      if (!line) return;
      const quantity = line.quantity - added.quantity;
      return quantity > 0
        ? context.cart.updateLines([{id: line.id, quantity}], {cartId})
        : context.cart.removeLines([line.id], {cartId});
    };
  } else if (intent === CartForm.ACTIONS.LinesUpdate) {
    let lines: {id: string; quantity: number}[];
    try {
      lines = validateSandboxUpdate(inputs.lines, current, products, limits);
    } catch {
      throw new Response('Invalid sandbox line update.', {status: 400});
    }
    const previous = currentLines.find((line) => line.id === lines[0].id);
    result = await write(context.cart.updateLines(lines));
    if (previous && lines[0].quantity > previous.quantity) {
      revert = (cartId) => context.cart.updateLines([{id: previous.id, quantity: previous.quantity}], {cartId});
    }
  } else if (intent === CartForm.ACTIONS.NoteUpdate) {
    if (!current) throw backToCart(null);
    let note: string;
    try {
      note = validateSandboxNote(inputs.note, limits.maxNoteLength);
    } catch {
      throw new Response('Invalid gift note.', {status: 400});
    }
    result = await write(context.cart.updateNote(note));
  } else {
    let lineIds;
    try {
      lineIds = validateSandboxRemove(inputs.lineIds, current);
    } catch {
      throw new Response('Invalid sandbox line removal.', {status: 400});
    }
    result = await write(context.cart.removeLines(lineIds));
  }
  if (result.errors?.length || result.userErrors?.length || !result.cart?.id) {
    throw backToCart('failed');
  }
  const cartId = result.cart.id;
  const headers = context.cart.setCartId(cartId);

  // Validation ran against the cart as it was read. Another request may have
  // written in between, so check what Shopify now holds and undo this request's
  // own increase once if the cart broke a limit.
  if (revert) {
    let after;
    try {
      after = inspectSandboxCart(await context.cart.get({cartId}), products, limits);
    } catch {
      after = {state: 'upstream-error' as const};
    }
    if (after.state !== 'ok') {
      // The write succeeded but could not be confirmed. Keep the cart reference
      // so the visitor is not left with an orphaned cart; the cart page decides
      // whether checkout may be offered.
      throw backToCart('unconfirmed', headers);
    }
    if (after.foreignLineIds.length > 0 || after.overLimit) {
      let undone = false;
      try {
        const reverted = await revert(cartId) as {errors?: unknown[]; userErrors?: unknown[]} | undefined;
        undone = Boolean(reverted) && !reverted?.errors?.length && !reverted?.userErrors?.length;
      } catch { /* The cart page withholds checkout while the cart is over a limit. */ }
      throw backToCart(undone ? 'changed' : 'unconfirmed', headers);
    }
  }
  return redirect('/cart', {headers});
}

export default function CartRoute() {
  const result = useLoaderData<typeof loader>();
  return result.enabled ? <ShopifySandboxCartView cart={result.cart} checkoutUrl={result.checkoutUrl}
    maxLineQuantity={result.maxLineQuantity} maxTotalQuantity={result.maxTotalQuantity} maxNoteLength={result.maxNoteLength}
    notice={result.notice} message={result.message} foreignLineIds={result.foreignLineIds} /> : <CartView />;
}
