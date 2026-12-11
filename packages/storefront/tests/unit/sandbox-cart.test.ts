import {cartSetIdDefault} from '@shopify/hydrogen';
import {describe, expect, it} from 'vitest';
import type {ShopifyCatalogProduct} from '../../app/lib/shopify-catalog.server';
import {
  expiredSandboxCartCookie,
  inspectSandboxCart,
  sandboxCartIsOwned,
  validateSandboxAdd,
  validateSandboxRemove,
  validateSandboxUpdate,
  validatedSandboxCheckoutUrl,
} from '../../app/lib/sandbox-cart.server';

const variantId = 'gid://shopify/ProductVariant/123';
const product: ShopifyCatalogProduct = {
  id: 'gid://shopify/Product/1', handle: 'regenai-concept-pulse',
  name: 'Pulse', description: '', kind: 'Recovery', availableForSale: true,
  image: {url: 'https://cdn.shopify.com/image.png', altText: null, width: 100, height: 100},
  images: [{url: 'https://cdn.shopify.com/image.png', altText: null, width: 100, height: 100}],
  options: [], complete: true,
  variants: [{id: variantId, title: 'Standard', availableForSale: true,
    selectedOptions: [], price: {amount: '10.00', currencyCode: 'USD'}}],
};
const limits = {maxLineQuantity: 4, maxTotalQuantity: 5, maxLines: 2};
const cart = (id = variantId, quantity = 1) => ({lines: {nodes: [{id: 'line-1', quantity,
  merchandise: {id}}]}});

describe('local Shopify sandbox cart authorization', () => {
  it('permits only one available, owned variant and bounded quantity', () => {
    expect(validateSandboxAdd([{merchandiseId: variantId, quantity: 2}], null, [product], limits))
      .toEqual([{merchandiseId: variantId, quantity: 2}]);
    expect(() => validateSandboxAdd([{merchandiseId: 'gid://shopify/ProductVariant/999', quantity: 1}],
      null, [product], limits)).toThrow('unavailable');
    expect(() => validateSandboxAdd([{merchandiseId: variantId, quantity: 0}], null, [product], limits))
      .toThrow('Invalid');
    expect(() => validateSandboxAdd([{merchandiseId: variantId, quantity: 1, attributes: []}],
      null, [product], limits)).toThrow('Invalid');
    expect(() => validateSandboxAdd([{merchandiseId: variantId, quantity: 1},
      {merchandiseId: variantId, quantity: 1}], null, [product], limits)).toThrow('Invalid');
  });

  it('enforces existing line ownership and quantity caps', () => {
    expect(() => validateSandboxAdd([{merchandiseId: variantId, quantity: 1}],
      cart('gid://shopify/ProductVariant/999'), [product], limits)).toThrow('non-sandbox');
    expect(() => validateSandboxAdd([{merchandiseId: variantId, quantity: 2}],
      cart(variantId, 3), [product], limits)).toThrow('line quantity');
    expect(() => validateSandboxAdd([{merchandiseId: variantId, quantity: 1}],
      cart(variantId, 5), [product], limits)).toThrow('line quantity');
    expect(sandboxCartIsOwned(cart(), [product])).toBe(true);
    expect(sandboxCartIsOwned(cart('gid://shopify/ProductVariant/999'), [product])).toBe(false);
    const soldOut = {...product, variants: [{...product.variants[0], availableForSale: false}]};
    expect(sandboxCartIsOwned(cart(), [soldOut])).toBe(true);
    expect(() => validateSandboxAdd([{merchandiseId: variantId, quantity: 1}],
      null, [soldOut], limits)).toThrow('unavailable');
  });

  it('removes only a line in the current cart', () => {
    expect(validateSandboxRemove(['line-1'], cart())).toEqual(['line-1']);
    expect(() => validateSandboxRemove(['line-2'], cart())).toThrow('Unknown');
    expect(() => validateSandboxRemove(['line-1', 'line-2'], cart())).toThrow('Invalid');
  });

  it('updates only an owned line within line and total quantity limits', () => {
    const secondVariant = 'gid://shopify/ProductVariant/124';
    const second = {...product, id: 'gid://shopify/Product/2',
      variants: [{...product.variants[0], id: secondVariant}]};
    const twoLineCart = {lines: {nodes: [
      {id: 'line-1', quantity: 2, merchandise: {id: variantId}},
      {id: 'line-2', quantity: 2, merchandise: {id: secondVariant}},
    ]}};
    expect(validateSandboxUpdate([{id: 'line-1', quantity: 3}], twoLineCart,
      [product, second], limits)).toEqual([{id: 'line-1', quantity: 3}]);
    expect(() => validateSandboxUpdate([{id: 'line-1', quantity: 4}], twoLineCart,
      [product, second], limits)).toThrow('quantity limit');
    expect(() => validateSandboxUpdate([{id: 'line-2', quantity: 1}], twoLineCart,
      [product], limits)).toThrow('non-sandbox');
    expect(() => validateSandboxUpdate([{id: 'line-3', quantity: 1}], twoLineCart,
      [product, second], limits)).toThrow('Unknown');
    for (const quantity of [0, 1.5, 5, '2']) {
      expect(() => validateSandboxUpdate([{id: 'line-1', quantity}], twoLineCart,
        [product, second], limits)).toThrow('Invalid');
    }
    expect(() => validateSandboxUpdate([{id: 'line-1', quantity: 1, merchandiseId: variantId}],
      twoLineCart, [product, second], limits)).toThrow('Invalid');
  });

  it('permits reducing a sold-out owned line but not increasing it', () => {
    const soldOut = {...product, variants: [{...product.variants[0], availableForSale: false}]};
    expect(validateSandboxUpdate([{id: 'line-1', quantity: 1}], cart(variantId, 2),
      [soldOut], limits)).toEqual([{id: 'line-1', quantity: 1}]);
    expect(() => validateSandboxUpdate([{id: 'line-1', quantity: 3}], cart(variantId, 2),
      [soldOut], limits)).toThrow('unavailable');
  });

  it('accepts checkout only at the exact configured HTTPS host', () => {
    expect(validatedSandboxCheckoutUrl('https://regenai.myshopify.com/checkouts/test',
      'regenai.myshopify.com')).toBe('https://regenai.myshopify.com/checkouts/test');
    expect(validatedSandboxCheckoutUrl('https://regenai.myshopify.com.evil.test/checkouts/test',
      'regenai.myshopify.com')).toBeNull();
    expect(validatedSandboxCheckoutUrl('http://regenai.myshopify.com/checkouts/test',
      'regenai.myshopify.com')).toBeNull();
    expect(validatedSandboxCheckoutUrl('https://user@regenai.myshopify.com/checkouts/test',
      'regenai.myshopify.com')).toBeNull();
  });

  it('inspects a returned cart for foreign lines and every limit', () => {
    expect(inspectSandboxCart(null, [product], limits)).toEqual({state: 'absent'});
    expect(inspectSandboxCart({lines: {nodes: []}}, [product], limits))
      .toEqual({state: 'ok', lines: [], foreignLineIds: [], overLimit: false});
    expect(inspectSandboxCart(cart(variantId, 4), [product], limits)).toMatchObject({overLimit: false});
    expect(inspectSandboxCart(cart(variantId, 5), [product], limits)).toMatchObject({overLimit: true});
    const two = (a: number, b: number, extra: unknown[] = []) => ({lines: {nodes: [
      {id: 'line-1', quantity: a, merchandise: {id: variantId}},
      {id: 'line-2', quantity: b, merchandise: {id: 'gid://shopify/ProductVariant/999'}}, ...extra]}});
    expect(inspectSandboxCart(two(3, 3), [product], limits))
      .toMatchObject({foreignLineIds: ['line-2'], overLimit: true});
    expect(inspectSandboxCart(two(1, 1, [{id: 'line-3', quantity: 1, merchandise: {id: variantId}}]),
      [product], limits)).toMatchObject({overLimit: true});
    expect(inspectSandboxCart({lines: {nodes: [{id: 1}]}}, [product], limits)).toEqual({state: 'unreadable'});
    expect(inspectSandboxCart({lines: 'broken'}, [product], limits)).toEqual({state: 'unreadable'});
  });

  it('tells a temporary Shopify error apart from a missing or broken cart', () => {
    // Hydrogen returns `{errors}` with no cart fields when Shopify reports a GraphQL error.
    expect(inspectSandboxCart({errors: [{message: 'Throttled'}]}, [product], limits))
      .toEqual({state: 'upstream-error'});
    // A cart returned together with errors is still read as a cart.
    expect(inspectSandboxCart({...cart(variantId, 1), errors: [{message: 'partial'}]}, [product], limits))
      .toMatchObject({state: 'ok', overLimit: false});
    expect(inspectSandboxCart({errors: []}, [product], limits)).toEqual({state: 'unreadable'});
    expect(inspectSandboxCart(undefined, [product], limits)).toEqual({state: 'absent'});
  });

  it('always lets a quantity go down, even when the cart is over its limits', () => {
    const over = {lines: {nodes: [
      {id: 'line-1', quantity: 6, merchandise: {id: variantId}},
      {id: 'line-2', quantity: 4, merchandise: {id: variantId}},
    ]}};
    // Line limit is 4 and total limit is 5: both are broken, and one step down is still accepted.
    expect(validateSandboxUpdate([{id: 'line-1', quantity: 5}], over, [product], limits))
      .toEqual([{id: 'line-1', quantity: 5}]);
    expect(validateSandboxUpdate([{id: 'line-2', quantity: 3}], over, [product], limits))
      .toEqual([{id: 'line-2', quantity: 3}]);
    const soldOut = {...product, variants: [{...product.variants[0], availableForSale: false}]};
    expect(validateSandboxUpdate([{id: 'line-2', quantity: 1}], over, [soldOut], limits))
      .toEqual([{id: 'line-2', quantity: 1}]);
    // Raising stays bound by every limit.
    expect(() => validateSandboxUpdate([{id: 'line-2', quantity: 5}], over, [product], limits)).toThrow('Invalid');
    expect(() => validateSandboxUpdate([{id: 'line-1', quantity: 7}], over, [product], limits)).toThrow('Invalid');
    expect(() => validateSandboxUpdate([{id: 'line-1', quantity: 0}], over, [product], limits)).toThrow('Invalid');
  });

  it('removes exactly the cookie Hydrogen writes with the options from the request context', () => {
    // Same options as app/lib/context.ts passes to cartSetIdDefault.
    const written = cartSetIdDefault({httponly: true, samesite: 'Lax', secure: true, path: '/', maxage: 60})(
      'gid://shopify/Cart/abc').get('Set-Cookie') ?? '';
    const attributes = (cookie: string) => Object.fromEntries(cookie.split(';').map((part) => {
      const [key, value = ''] = part.trim().split('=');
      return [key.toLowerCase(), value];
    }));
    const set = attributes(written);
    const cleared = attributes(expiredSandboxCartCookie(true));
    expect(Object.keys(set)[0]).toBe('cart');
    expect(Object.keys(cleared)[0]).toBe(Object.keys(set)[0]);
    // A browser deletes a cookie only when name, path and domain match.
    expect(cleared.path).toBe(set.path);
    expect('domain' in set).toBe(false);
    expect('domain' in cleared).toBe(false);
    for (const flag of ['httponly', 'secure', 'samesite']) expect(cleared[flag]).toBe(set[flag]);
    expect(cleared['max-age']).toBe('0');
    expect(cleared.cart).toBe('');
  });

  it('builds a cookie that removes the cart reference', () => {
    expect(expiredSandboxCartCookie(true)).toBe('cart=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure');
    expect(expiredSandboxCartCookie(false)).toBe('cart=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
  });
});
