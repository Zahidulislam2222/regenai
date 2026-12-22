// @vitest-environment node
// Node's own Response keeps Set-Cookie readable; the browser-like test environment hides it.
import {describe, expect, it, vi} from 'vitest';
import {headers as accountHeaders, loader as accountLoader} from '../../app/routes/account/index';
import {loader as loginLoader} from '../../app/routes/account/login';
import {loader as authorizeLoader} from '../../app/routes/account/authorize';
import {loader as logoutLoader, action as logoutAction} from '../../app/routes/account/logout';

const origin = 'https://store.example.test';

function accountContext(enabled: boolean) {
  const sdkResponse = new Response(null, {status: 302, headers: {Location: '/account', 'Set-Cookie': 'session=ended'}});
  return {
    settings: {canonicalOrigin: origin, secureCookies: true, customerAccount: {enabled, orderListSize: 2},
      locale: {language: 'EN', country: 'US'}},
    customerAccount: {
      isLoggedIn: vi.fn().mockResolvedValue(true),
      query: vi.fn().mockResolvedValue({data: {customer: {orders: {nodes: [order('1001', 'PAID')]}}}}),
      login: vi.fn().mockResolvedValue(sdkResponse),
      authorize: vi.fn().mockResolvedValue(sdkResponse),
      logout: vi.fn().mockResolvedValue(sdkResponse),
    },
  };
}

// happy-dom's Request removes the forbidden Origin header. Route actions only
// read method and headers, so model the server request boundary explicitly.
function logoutRequest(method: string, requestOrigin?: string): Request {
  return {
    method,
    headers: {get: (name: string) => name.toLowerCase() === 'origin' ? requestOrigin ?? null : null},
  } as Request;
}

function order(number: string, financialStatus: string | null) {
  return {id: `gid://shopify/Order/${number}`, name: `#${number}`, processedAt: '2026-12-11T10:15:00Z',
    financialStatus, totalPrice: {amount: '129.5', currencyCode: 'USD'}};
}

async function expectStatus(task: Promise<unknown> | (() => unknown), status: number) {
  try {
    await (typeof task === 'function' ? task() : task);
    throw new Error('Expected a route response.');
  } catch (error) {
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).status).toBe(status);
  }
}

describe('Customer Account API routes', () => {
  it('closes every account entry point when the feature is disabled', async () => {
    const context = accountContext(false);
    await expectStatus(accountLoader({context} as never), 404);
    await expectStatus(loginLoader({context} as never), 404);
    await expectStatus(authorizeLoader({context} as never), 404);
    await expectStatus(logoutAction({context, request: logoutRequest('POST', origin)} as never), 404);
    expect(context.customerAccount.login).not.toHaveBeenCalled();
    expect(context.customerAccount.authorize).not.toHaveBeenCalled();
    expect(context.customerAccount.logout).not.toHaveBeenCalled();
  });

  it('uses the Hydrogen SDK for enabled account state, login, and callback', async () => {
    const context = accountContext(true);
    expect(await accountLoader({context} as never)).toEqual({isLoggedIn: true, orders: {state: 'ok', orders: [
      {id: 'gid://shopify/Order/1001', name: '#1001', isoDate: '2026-12-11T10:15:00.000Z',
        date: 'Dec 11, 2026, UTC', status: 'Paid', total: '$129.50'},
    ]}});
    expect(context.customerAccount.query).toHaveBeenCalledWith(expect.stringContaining('query CustomerOrders'),
      {variables: {first: 2}});
    expect((await loginLoader({context} as never)).status).toBe(302);
    expect((await authorizeLoader({context} as never)).status).toBe(302);
    expect(context.customerAccount.isLoggedIn).toHaveBeenCalledOnce();
    expect(context.customerAccount.login).toHaveBeenCalledOnce();
    expect(context.customerAccount.authorize).toHaveBeenCalledOnce();
  });

  it('accepts only same-origin POST logout and delegates to the SDK', async () => {
    const context = accountContext(true);
    await expectStatus(() => logoutLoader(), 405);
    await expectStatus(logoutAction({context, request: logoutRequest('PUT', origin)} as never), 405);
    await expectStatus(logoutAction({context, request: logoutRequest('POST', 'https://other.example.test')} as never), 403);
    await expectStatus(logoutAction({context, request: logoutRequest('POST')} as never), 403);
    expect(context.customerAccount.logout).not.toHaveBeenCalled();

    const response = await logoutAction({context, request: logoutRequest('POST', origin)} as never);
    expect(response.status).toBe(302);
    expect(context.customerAccount.logout).toHaveBeenCalledWith({postLogoutRedirectUri: '/account'});
    expect(response.headers.get('Location')).toBe('/account');
    // The cart may carry the customer's identity, so the browser must forget it, and keep the SDK's own cookie.
    expect(response.headers.getSetCookie()).toEqual(['session=ended', expect.stringMatching(/^cart=; .*Max-Age=0/)]);
  });

  it('does not query orders for a signed-out visitor', async () => {
    const context = accountContext(true);
    context.customerAccount.isLoggedIn.mockResolvedValue(false);
    expect(await accountLoader({context} as never)).toEqual({isLoggedIn: false, orders: null});
    expect(context.customerAccount.query).not.toHaveBeenCalled();
  });

  it('reports order history as unavailable instead of inventing or leaking data', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failures = [
      () => Promise.resolve({errors: [{message: 'access denied for customer-secret@example.test'}]}),
      () => Promise.resolve({data: {customer: null}}),
      () => Promise.resolve({data: {customer: {orders: {nodes: [{id: 'x'}]}}}}),
      () => Promise.reject(new Error('token abc123 rejected')),
    ];
    for (const failure of failures) {
      const context = accountContext(true);
      context.customerAccount.query.mockImplementation(failure);
      expect(await accountLoader({context} as never)).toEqual({isLoggedIn: true, orders: {state: 'unavailable'}});
    }
    expect(errorLog).toHaveBeenCalledTimes(failures.length);
    for (const call of errorLog.mock.calls) {
      expect(call).toEqual(['[regenai] storefront.account_orders_failed']);
    }
    errorLog.mockRestore();
  });

  it('passes on the SDK sign-in redirect and shows unknown status and empty history honestly', async () => {
    const redirecting = accountContext(true);
    redirecting.customerAccount.query.mockRejectedValue(new Response(null, {status: 302}));
    await expectStatus(accountLoader({context: redirecting} as never), 302);

    const unknown = accountContext(true);
    unknown.customerAccount.query.mockResolvedValue({data: {customer: {orders: {nodes: [order('7', null)]}}}});
    const result = await accountLoader({context: unknown} as never) as {orders: {orders: {status: string | null}[]}};
    expect(result.orders.orders[0].status).toBeNull();

    const empty = accountContext(true);
    empty.customerAccount.query.mockResolvedValue({data: {customer: {orders: {nodes: []}}}});
    expect(await accountLoader({context: empty} as never)).toEqual({isLoggedIn: true, orders: {state: 'ok', orders: []}});
  });

  it('keeps the account page out of every cache and labels the order date as UTC', async () => {
    expect(accountHeaders()).toEqual({'Cache-Control': 'private, no-store'});
    // 23:30 UTC is already the next day in many time zones; the label says which day is shown.
    const late = accountContext(true);
    late.customerAccount.query.mockResolvedValue({data: {customer: {orders: {nodes: [
      {...order('9', 'PAID'), processedAt: '2026-12-11T23:30:00Z'}]}}}});
    const result = await accountLoader({context: late} as never) as {orders: {orders: {date: string}[]}};
    expect(result.orders.orders[0].date).toBe('Dec 11, 2026, UTC');
  });
});
