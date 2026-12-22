// @vitest-environment node
// Node's own Response keeps Set-Cookie readable; the browser-like test environment hides it.
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {ShopifyCatalogProduct} from '../../app/lib/shopify-catalog.server';

const owned = 'gid://shopify/ProductVariant/123';
const foreign = 'gid://shopify/ProductVariant/999';
const product: ShopifyCatalogProduct = {
  id: 'gid://shopify/Product/1', handle: 'regenai-concept-pulse',
  name: 'Pulse', description: '', kind: 'Recovery', availableForSale: true,
  image: {url: 'https://cdn.shopify.com/image.png', altText: null, width: 100, height: 100},
  images: [{url: 'https://cdn.shopify.com/image.png', altText: null, width: 100, height: 100}],
  options: [], complete: true,
  variants: [{id: owned, title: 'Standard', availableForSale: true,
    selectedOptions: [], price: {amount: '10.00', currencyCode: 'USD'}}],
};

vi.mock('~/lib/shopify-catalog.server', () => ({
  listShopifyProducts: vi.fn(async () => [product]),
}));

const {loader, action} = await import('../../app/routes/cart');

type Line = {id: string; quantity: number; merchandise: {id: string}};
const cartOf = (...lines: Line[]) => ({
  id: 'gid://shopify/Cart/c1', checkoutUrl: 'https://checkout.example.test/cart/c/c1',
  lines: {nodes: lines},
});
const line = (id: string, quantity: number, merchandiseId = owned): Line =>
  ({id, quantity, merchandise: {id: merchandiseId}});

function context(carts: unknown[], enabled = true, storedCartId: string | null = 'gid://shopify/Cart/c1') {
  const get = vi.fn();
  carts.forEach((cart) => cart instanceof Error ? get.mockRejectedValueOnce(cart) : get.mockResolvedValueOnce(cart));
  const written = {cart: {id: 'gid://shopify/Cart/c1'}};
  return {
    settings: {
      sandboxCheckoutEnabled: enabled,
      sandboxCart: {maxLineQuantity: 4, maxTotalQuantity: 5, maxLines: 2, maxNoteLength: 20},
      customerAccount: {enabled: false},
      catalog: {}, checkoutDomain: 'checkout.example.test', secureCookies: true,
    },
    storefront: {query: vi.fn()},
    customerAccount: {isLoggedIn: vi.fn().mockResolvedValue(false), query: vi.fn()},
    cart: {
      get,
      getCartId: vi.fn(() => storedCartId ?? undefined),
      create: vi.fn().mockResolvedValue({cart: {id: 'gid://shopify/Cart/new'}}),
      addLines: vi.fn().mockResolvedValue(written),
      updateLines: vi.fn().mockResolvedValue(written),
      removeLines: vi.fn().mockResolvedValue(written),
      updateNote: vi.fn().mockResolvedValue(written),
      updateBuyerIdentity: vi.fn().mockResolvedValue(written),
      setCartId: vi.fn(() => new Headers({'Set-Cookie': 'cart=c1'})),
    },
  };
}

const cartPage = new Request('https://store.example.test/cart');
const location = (response: Response) => [response.status, response.headers.get('Location')];

function post(action: string, inputs: unknown): Request {
  const body = new FormData();
  body.set('cartFormInput', JSON.stringify({action, inputs}));
  return {formData: async () => body} as unknown as Request;
}

async function thrown(task: Promise<unknown>): Promise<Response> {
  try {
    await task;
  } catch (error) {
    expect(error).toBeInstanceOf(Response);
    return error as Response;
  }
  throw new Error('Expected the route to throw a response.');
}

describe('sandbox cart route', () => {
  beforeEach(() => vi.clearAllMocks());

  it('stays closed when the sandbox is off', async () => {
    const closed = context([], false);
    expect(await loader({request: cartPage, context: closed} as never)).toEqual({enabled: false});
    const response = await thrown(action({context: closed, request: post('LinesAdd', {})} as never));
    expect(response.status).toBe(501);
    for (const call of [closed.cart.get, closed.cart.getCartId, closed.cart.create, closed.cart.addLines,
      closed.cart.updateLines, closed.cart.removeLines, closed.storefront.query]) {
      expect(call).not.toHaveBeenCalled();
    }
  });

  it('offers checkout only for an owned cart within limits', async () => {
    const ok = await loader({request: cartPage, context: context([cartOf(line('l1', 2))])} as never) as Record<string, unknown>;
    expect(ok.checkoutUrl).toBe('https://checkout.example.test/cart/c/c1');
    expect(ok.notice).toBeNull();

    const over = await loader({request: cartPage, context: context([cartOf(line('l1', 4), line('l2', 4))])} as never) as Record<string, unknown>;
    expect(over.checkoutUrl).toBeNull();
    expect(over.notice).toBe('over-limit');
    // The withheld address must not travel in the page data either.
    expect(JSON.stringify(over)).not.toContain('checkout.example.test');
    expect(JSON.stringify(ok)).toContain('checkout.example.test');
  });

  it('renders a cart with a foreign line, withholds checkout and names the line', async () => {
    const result = await loader({request: cartPage, context: context([cartOf(line('l1', 1), line('l2', 1, foreign))])} as never) as Record<string, unknown>;
    expect(result.checkoutUrl).toBeNull();
    expect(result.notice).toBe('foreign');
    expect(result.foreignLineIds).toEqual(['l2']);
    expect(JSON.stringify(result)).not.toContain('checkout.example.test');
  });

  it('clears the cookie when the stored cart cannot be read', async () => {
    const result = await loader({request: cartPage, context: context([{lines: {nodes: 'broken'}}])} as never) as
      {data: Record<string, unknown>; init: {headers: Record<string, string>}};
    expect(result.data.notice).toBe('reset');
    expect(result.data.cart).toBeNull();
    expect(result.init.headers['Set-Cookie']).toBe('cart=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure');

    const response = await thrown(action({context: context([{lines: {nodes: 'broken'}}]),
      request: post('LinesRemove', {lineIds: ['l1']})} as never));
    expect(location(response)).toEqual([303, '/cart?message=reset']);
    expect(response.headers.get('Set-Cookie')).toContain('Max-Age=0');
  });

  it('lets a foreign line be removed and refuses other changes until it is gone', async () => {
    const mixed = cartOf(line('l1', 1), line('l2', 1, foreign));
    const blocked = context([mixed]);
    const refused = await thrown(action({context: blocked,
      request: post('LinesAdd', {lines: [{merchandiseId: owned, quantity: 1}]})} as never));
    expect(location(refused)).toEqual([303, '/cart']);
    expect(blocked.cart.addLines).not.toHaveBeenCalled();

    const removing = context([mixed]);
    const done = await action({context: removing, request: post('LinesRemove', {lineIds: ['l2']})} as never) as Response;
    expect(done.status).toBe(302);
    expect(removing.cart.removeLines).toHaveBeenCalledWith(['l2']);
  });

  it('accepts a write that leaves the cart within limits', async () => {
    const calm = context([cartOf(line('l1', 1)), cartOf(line('l1', 2))]);
    const done = await action({context: calm,
      request: post('LinesAdd', {lines: [{merchandiseId: owned, quantity: 1}]})} as never) as Response;
    expect(done.status).toBe(302);
    expect(calm.cart.get).toHaveBeenNthCalledWith(2, {cartId: 'gid://shopify/Cart/c1'});
    expect(calm.cart.updateLines).not.toHaveBeenCalled();
    expect(calm.cart.removeLines).not.toHaveBeenCalled();
  });

  it('reverts its own add when a concurrent write pushed the cart over a limit', async () => {
    // Read: 2 in the cart, so adding 2 is valid. Another request adds 2 in
    // between, so Shopify ends with 6 against a line limit of 4.
    const raced = context([cartOf(line('l1', 2)), cartOf(line('l1', 6)), cartOf(line('l1', 6))]);
    const response = await thrown(action({context: raced,
      request: post('LinesAdd', {lines: [{merchandiseId: owned, quantity: 2}]})} as never));
    expect(location(response)).toEqual([303, '/cart?message=changed']);
    expect(raced.cart.addLines).toHaveBeenCalledOnce();
    expect(raced.cart.updateLines).toHaveBeenCalledWith([{id: 'l1', quantity: 4}], {cartId: 'gid://shopify/Cart/c1'});
    expect(response.headers.get('Set-Cookie')).toBe('cart=c1');
  });

  it('removes the line entirely when reverting an add that created it', async () => {
    const other = 'gid://shopify/ProductVariant/123';
    const raced = context([cartOf(), cartOf(line('l9', 1, other), line('a', 1, foreign)), cartOf(line('l9', 1, other))]);
    const response = await thrown(action({context: raced,
      request: post('LinesAdd', {lines: [{merchandiseId: owned, quantity: 1}]})} as never));
    expect(location(response)).toEqual([303, '/cart?message=changed']);
    expect(raced.cart.removeLines).toHaveBeenCalledWith(['l9'], {cartId: 'gid://shopify/Cart/c1'});
  });

  it('restores the previous quantity when a raced update breaks the total', async () => {
    const raced = context([cartOf(line('l1', 1), line('l2', 1)), cartOf(line('l1', 4), line('l2', 3))]);
    const response = await thrown(action({context: raced,
      request: post('LinesUpdate', {lines: [{id: 'l1', quantity: 4}]})} as never));
    expect(location(response)).toEqual([303, '/cart?message=changed']);
    expect(raced.cart.updateLines).toHaveBeenLastCalledWith([{id: 'l1', quantity: 1}], {cartId: 'gid://shopify/Cart/c1'});
  });

  it('does not claim an undo that failed or was refused', async () => {
    const outcomes = [() => Promise.reject(new Error('upstream')), () => Promise.resolve({userErrors: [{message: 'no'}]})];
    for (const outcome of outcomes) {
      const raced = context([cartOf(line('l1', 1), line('l2', 1)), cartOf(line('l1', 4), line('l2', 3))]);
      raced.cart.updateLines.mockResolvedValueOnce({cart: {id: 'gid://shopify/Cart/c1'}}).mockImplementationOnce(outcome);
      const response = await thrown(action({context: raced,
        request: post('LinesUpdate', {lines: [{id: 'l1', quantity: 4}]})} as never));
      expect(location(response)).toEqual([303, '/cart?message=unconfirmed']);
    }
  });

  it('explains a write whose answer was lost and keeps the cart reference', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const writes = [['addLines', 'LinesAdd', {lines: [{merchandiseId: owned, quantity: 1}]}],
      ['updateLines', 'LinesUpdate', {lines: [{id: 'l1', quantity: 2}]}],
      ['removeLines', 'LinesRemove', {lineIds: ['l1']}], ['updateNote', 'NoteUpdate', {note: 'Hi'}]] as const;
    for (const [method, intent, inputs] of writes) {
      const lost = context([cartOf(line('l1', 1))]);
      lost.cart[method].mockRejectedValueOnce(new Error('token secret'));
      const response = await thrown(action({context: lost, request: post(intent, inputs)} as never));
      expect(location(response)).toEqual([303, '/cart?message=unconfirmed']);
      expect(response.headers.get('Set-Cookie')).toBeNull();
    }
    expect(logged.mock.calls).toEqual(Array(4).fill(['[regenai] storefront.cart_write_unconfirmed']));
    logged.mockRestore();
  });

  it('keeps the cart reference when Shopify answers with a temporary error', async () => {
    const throttled = {errors: [{message: 'Throttled'}]};
    const reading = await thrown(loader({request: cartPage, context: context([throttled])} as never) as Promise<unknown>);
    expect(reading.status).toBe(502);
    expect(reading.headers.get('Set-Cookie')).toBeNull();

    const writing = context([throttled]);
    const response = await thrown(action({context: writing,
      request: post('LinesAdd', {lines: [{merchandiseId: owned, quantity: 1}]})} as never));
    expect(location(response)).toEqual([303, '/cart?message=failed']);
    expect(response.headers.get('Set-Cookie')).toBeNull();
    expect(writing.cart.addLines).not.toHaveBeenCalled();
  });

  it('drops a reference to a cart Shopify no longer holds and starts a fresh cart on add', async () => {
    const stale = await loader({request: cartPage, context: context([null])} as never) as
      {data: Record<string, unknown>; init: {headers: Record<string, string>}};
    expect(stale.data.notice).toBeNull();
    expect(stale.data.cart).toBeNull();
    expect(stale.init.headers['Set-Cookie']).toContain('Max-Age=0');

    // No stored reference at all: plain empty cart, nothing to clear.
    const fresh = await loader({request: cartPage, context: context([null], true, null)} as never) as Record<string, unknown>;
    expect(fresh.cart).toBeNull();
    expect(fresh.init).toBeUndefined();

    const adding = context([null, cartOf(line('l1', 1))]);
    const done = await action({context: adding,
      request: post('LinesAdd', {lines: [{merchandiseId: owned, quantity: 1}]})} as never) as Response;
    expect(done.status).toBe(302);
    expect(adding.cart.create).toHaveBeenCalledWith({lines: [{merchandiseId: owned, quantity: 1}]});
    expect(adding.cart.addLines).not.toHaveBeenCalled();
    expect(adding.cart.setCartId).toHaveBeenCalledWith('gid://shopify/Cart/new');

    const removing = context([null]);
    const refused = await thrown(action({context: removing,
      request: post('LinesRemove', {lineIds: ['l1']})} as never));
    expect(location(refused)).toEqual([303, '/cart?message=expired']);
    expect(refused.headers.get('Set-Cookie')).toContain('Max-Age=0');
    expect(removing.cart.removeLines).not.toHaveBeenCalled();
  });

  it('explains a refused change and ignores unknown message values', async () => {
    const page = (query: string) => loader({request: new Request(`https://store.example.test/cart${query}`),
      context: context([cartOf(line('l1', 1))])} as never);
    expect(await page('?message=changed')).toMatchObject({message: 'changed', notice: null,
      checkoutUrl: 'https://checkout.example.test/cart/c/c1'});
    expect(await page('?message=<script>')).toMatchObject({message: null});
  });

  it('adds to a first cart without a stored reference through the normal add', async () => {
    const first = context([null, cartOf(line('l1', 1))], true, null);
    const done = await action({context: first,
      request: post('LinesAdd', {lines: [{merchandiseId: owned, quantity: 1}]})} as never) as Response;
    expect(done.status).toBe(302);
    expect(first.cart.addLines).toHaveBeenCalledOnce();
    expect(first.cart.create).not.toHaveBeenCalled();
  });

  it('lets an over-limit cart be reduced step by step without reverting', async () => {
    // Line limit 4, total limit 5: the cart holds 4 + 4.
    const over = context([cartOf(line('l1', 4), line('l2', 4))]);
    const done = await action({context: over,
      request: post('LinesUpdate', {lines: [{id: 'l1', quantity: 3}]})} as never) as Response;
    expect(done.status).toBe(302);
    expect(over.cart.updateLines).toHaveBeenCalledTimes(1);
    expect(over.cart.updateLines).toHaveBeenCalledWith([{id: 'l1', quantity: 3}]);
    // A decrease needs no confirmation read and is never undone.
    expect(over.cart.get).toHaveBeenCalledTimes(1);
  });

  it('keeps the new cart reference when the confirming read fails', async () => {
    for (const second of [new Error('network'), {errors: [{message: 'Throttled'}]}, null]) {
      const unconfirmed = context([cartOf(line('l1', 1)), second]);
      const response = await thrown(action({context: unconfirmed,
        request: post('LinesAdd', {lines: [{merchandiseId: owned, quantity: 1}]})} as never));
      expect(location(response)).toEqual([303, '/cart?message=unconfirmed']);
      expect(response.headers.get('Set-Cookie')).toBe('cart=c1');
      expect(unconfirmed.cart.updateLines).not.toHaveBeenCalled();
      expect(unconfirmed.cart.removeLines).not.toHaveBeenCalled();
    }
  });
});

describe('cart and customer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  const me = 'gid://shopify/Customer/1';
  const guest = cartOf(line('l1', 1));
  const linkedTo = (id: string) => ({...guest, note: 'Private note',
    buyerIdentity: {email: 'person@example.test', customer: {id, email: 'person@example.test', firstName: 'Ada'}}});
  const signedIn = (carts: unknown[]) => {
    const value = context(carts);
    value.settings.customerAccount.enabled = true;
    value.customerAccount.isLoggedIn.mockResolvedValue(true);
    value.customerAccount.query.mockResolvedValue({data: {customer: {id: me}}});
    return value;
  };
  const open = (value: unknown) => loader({request: cartPage, context: value} as never);

  it('links a cart that was started before sign-in, once', async () => {
    const first = signedIn([guest, linkedTo(me)]);
    await open(first);
    expect(first.cart.updateBuyerIdentity).toHaveBeenCalledExactlyOnceWith({});
    const again = signedIn([linkedTo(me)]);
    expect(await open(again)).toMatchObject({cart: {id: guest.id}, notice: null});
    expect(again.cart.updateBuyerIdentity).not.toHaveBeenCalled();
  });

  it('never sends the customer identity to the page', async () => {
    const page = JSON.stringify(await open(signedIn([linkedTo(me)])));
    expect(page).toContain('Private note');
    for (const secret of ['person@example.test', 'Ada', me]) expect(page).not.toContain(secret);
  });

  it('forgets a cart that belongs to somebody else, signed in or not', async () => {
    const other = linkedTo('gid://shopify/Customer/2');
    const visitor = signedIn([other]);
    visitor.customerAccount.isLoggedIn.mockResolvedValue(false);
    const accountsOff = context([other]);
    for (const value of [signedIn([other]), visitor, accountsOff]) {
      const result = await open(value) as {data: Record<string, unknown>; init: {headers: Record<string, string>}};
      expect(result.data).toMatchObject({cart: null, checkoutUrl: null, message: 'private'});
      expect(JSON.stringify(result.data)).not.toContain('Private note');
      expect(result.init.headers['Set-Cookie']).toContain('Max-Age=0');
      expect(value.cart.updateBuyerIdentity).not.toHaveBeenCalled();
    }
  });

  it('changes nothing in another customer\'s cart and starts a new one on add', async () => {
    const other = linkedTo('gid://shopify/Customer/2');
    const removing = signedIn([other]);
    const refused = await thrown(action({context: removing, request: post('LinesRemove', {lineIds: ['l1']})} as never));
    expect(location(refused)).toEqual([303, '/cart?message=private']);
    expect(refused.headers.get('Set-Cookie')).toContain('Max-Age=0');
    expect(removing.cart.removeLines).not.toHaveBeenCalled();
    const adding = signedIn([other, guest]);
    await action({context: adding, request: post('LinesAdd', {lines: [{merchandiseId: owned, quantity: 1}]})} as never);
    expect(adding.cart.create).toHaveBeenCalledOnce();
    expect(adding.cart.addLines).not.toHaveBeenCalled();
  });

  it('shows nothing when the owner cannot be confirmed, and keeps the reference', async () => {
    for (const answer of [() => Promise.reject(new Error('x')), () => Promise.resolve({errors: [{}]})]) {
      const unsure = signedIn([linkedTo(me)]);
      unsure.customerAccount.query.mockImplementation(answer);
      const response = await thrown(open(unsure) as Promise<unknown>);
      expect(response.status).toBe(502);
      expect(response.headers.get('Set-Cookie')).toBeNull();
    }
  });

  it('changes nothing while the owner cannot be confirmed', async () => {
    const unsure = signedIn([linkedTo(me)]);
    unsure.customerAccount.query.mockRejectedValue(new Error('x'));
    const response = await thrown(action({context: unsure, request: post('LinesRemove', {lineIds: ['l1']})} as never));
    expect(location(response)).toEqual([303, '/cart?message=failed']);
    expect(unsure.cart.removeLines).not.toHaveBeenCalled();
  });

  it('recognises the same customer when the two Shopify APIs write the id differently', async () => {
    const visitor = signedIn([linkedTo(`${me}?source=cart`)]);
    expect(await open(visitor)).toMatchObject({cart: {id: guest.id}});
  });

  it('leaves a guest cart of a signed-out visitor alone', async () => {
    const visitor = signedIn([guest]);
    visitor.customerAccount.isLoggedIn.mockResolvedValue(false);
    await open(visitor);
    expect(visitor.cart.updateBuyerIdentity).not.toHaveBeenCalled();
  });

  it('still shows the cart when linking or reading it again fails', async () => {
    const refusals = [() => Promise.reject(new Error('token secret')),
      () => Promise.resolve({userErrors: [{message: 'no'}]})];
    for (const outcome of refusals) {
      const failing = signedIn([guest]);
      failing.cart.updateBuyerIdentity.mockImplementation(outcome);
      expect(await open(failing)).toMatchObject({cart: {id: guest.id}, notice: null});
    }
    for (const second of [{errors: [{message: 'Throttled'}]}, null, new Error('network')]) {
      expect(await open(signedIn([guest, second]))).toMatchObject({cart: {id: guest.id}, notice: null});
    }
    expect(vi.mocked(console.error).mock.calls).toEqual(Array(5).fill(['[regenai] storefront.cart_link_failed']));
  });
});

describe('gift note', () => {
  beforeEach(() => vi.clearAllMocks());

  it('stores a cleaned note on an existing cart', async () => {
    const value = context([cartOf(line('l1', 1))]);
    await action({request: post('NoteUpdate', {note: '  Happy\r\nbirthday\u0007 '}), context: value} as never);
    expect(value.cart.updateNote).toHaveBeenCalledWith('Happy\nbirthday');
  });

  it('refuses a long note, a wrong type and a missing cart', async () => {
    for (const note of ['x'.repeat(21), 7]) {
      const value = context([cartOf(line('l1', 1))]);
      expect((await thrown(action({request: post('NoteUpdate', {note}), context: value} as never))).status).toBe(400);
      expect(value.cart.updateNote).not.toHaveBeenCalled();
    }
    const none = context([null], true, null);
    expect(location(await thrown(action({request: post('NoteUpdate', {note: 'Hi'}), context: none} as never)))).toEqual([303, '/cart']);
  });
});
