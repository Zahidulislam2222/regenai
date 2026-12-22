import {beforeEach, describe, expect, it, vi} from 'vitest';
import {accountCopy} from '../../app/content/account';
import {
  changeAddress, collectCustomerData, parseAddress, readAddresses, requireSignedIn, type AccountClient,
} from '../../app/lib/account-tools.server';
import {loader as addressesLoader, action as addressesAction} from '../../app/routes/account/addresses';
import {loader as exportLoader} from '../../app/routes/account/data-export';

const origin = 'https://store.example.test';
const ADDRESS = 'gid://shopify/CustomerAddress/77?model_name=CustomerAddress';
const valid = {
  firstName: 'Ada', lastName: 'Test', address1: '1 Main St', city: 'Austin',
  territoryCode: 'us', zoneCode: 'tx', zip: '78701', phoneNumber: '+1 (202) 555-0123',
};

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

function client(overrides: Partial<Record<keyof AccountClient, unknown>> = {}) {
  return {
    isLoggedIn: vi.fn().mockResolvedValue(true),
    query: vi.fn(),
    mutate: vi.fn().mockResolvedValue({data: {customerAddressCreate: {customerAddress: {id: ADDRESS}, userErrors: []}}}),
    ...overrides,
  } as unknown as AccountClient & {query: ReturnType<typeof vi.fn>; mutate: ReturnType<typeof vi.fn>};
}

const node = (id: string) => ({id, firstName: 'Ada', lastName: 'Test', company: null, address1: '1 Main St',
  address2: null, city: 'Austin', territoryCode: 'US', zoneCode: 'TX', zip: '78701', phoneNumber: null,
  formatted: ['Ada Test', '1 Main St', 'Austin TX 78701']});

async function thrown(task: Promise<unknown>): Promise<Response> {
  const error = await task.then(() => null, (reason: unknown) => reason);
  expect(error).toBeInstanceOf(Response);
  return error as Response;
}

describe('address input', () => {
  it('normalizes codes and phone numbers and strips control characters', () => {
    const {values, errors} = parseAddress(form({...valid, city: 'Aus\u0000\ntin'}));
    expect(errors).toEqual({});
    expect(values).toMatchObject({territoryCode: 'US', zoneCode: 'TX', phoneNumber: '+12025550123', city: 'Aus tin'});
  });

  it('names every missing, long or malformed field', () => {
    const {errors} = parseAddress(form({...valid, firstName: ' ', city: 'x'.repeat(101), territoryCode: 'USA',
      phoneNumber: '555'}));
    expect(Object.keys(errors).sort()).toEqual(['city', 'firstName', 'phoneNumber', 'territoryCode']);
    expect(errors.firstName).toBe('First name is required.');
  });
});

describe('reading addresses', () => {
  it('puts the default address first and reports a cut list', async () => {
    const account = client();
    account.query.mockResolvedValue({data: {customer: {defaultAddress: {id: 'b'},
      addresses: {nodes: [node('a'), node('b')], pageInfo: {hasNextPage: true}}}}});
    const result = await readAddresses(account, 2, vi.fn());
    expect(result).toMatchObject({state: 'ok', truncated: true, addresses: [{id: 'b', isDefault: true}, {id: 'a'}]});
    expect(account.query).toHaveBeenCalledWith(expect.stringContaining('query CustomerAddresses'), {variables: {first: 2}});
  });

  it('is honest about failures and passes the SDK sign-in redirect on', async () => {
    const failed = vi.fn();
    expect(await readAddresses(client({query: vi.fn().mockRejectedValue(new Error('secret'))}), 2, failed))
      .toEqual({state: 'unavailable'});
    expect(await readAddresses(client({query: vi.fn().mockResolvedValue({errors: [{}]})}), 2, failed))
      .toEqual({state: 'unavailable'});
    expect(failed).toHaveBeenCalledTimes(2);
    const redirect = new Response(null, {status: 302});
    expect(await thrown(readAddresses(client({query: vi.fn().mockRejectedValue(redirect)}), 2, failed))).toBe(redirect);
  });
});

describe('changing addresses', () => {
  it('sends only known fields', async () => {
    const account = client();
    expect(await changeAddress(account, form({...valid, intent: 'create', isAdmin: 'true'}), vi.fn()))
      .toEqual({ok: true, intent: 'create'});
    const variables = account.mutate.mock.calls[0][1].variables;
    expect(Object.keys(variables)).toEqual(['address']);
    expect(Object.keys(variables.address)).not.toContain('isAdmin');
  });

  it('keeps the input and does not call Shopify when a field is wrong', async () => {
    const account = client();
    const result = await changeAddress(account, form({...valid, city: '', intent: 'create'}), vi.fn());
    expect(result).toMatchObject({ok: false, errors: {city: 'City is required.'}, values: {firstName: 'Ada'}});
    expect(account.mutate).not.toHaveBeenCalled();
  });

  it('shows Shopify field errors on their field', async () => {
    const mutate = vi.fn().mockResolvedValue({data: {customerAddressCreate: {customerAddress: null,
      userErrors: [{field: ['address', 'zip'], message: 'Zip is invalid'}, {field: null, message: 'Other'}]}}});
    const failed = vi.fn();
    expect(await changeAddress(client({mutate}), form({...valid, intent: 'create'}), failed))
      .toMatchObject({ok: false, errors: {zip: 'Zip is invalid'}, message: accountCopy.addresses.failed});
    expect(failed).not.toHaveBeenCalled();
  });

  it.each([{errors: [{}]}, {data: {customerAddressDelete: null}}, new Error('offline')])(
    'never reports success without Shopify confirming it (%#)', async (answer) => {
      const mutate = answer instanceof Error ? vi.fn().mockRejectedValue(answer) : vi.fn().mockResolvedValue(answer);
      const failed = vi.fn();
      expect(await changeAddress(client({mutate}), form({intent: 'delete', addressId: ADDRESS}), failed))
        .toMatchObject({ok: false, message: accountCopy.addresses.unconfirmed});
      expect(failed).toHaveBeenCalledOnce();
    });

  it('refuses unknown actions and identifiers of other objects', async () => {
    for (const values of [{intent: 'drop'}, {intent: 'delete'}, {intent: 'delete', addressId: 'gid://shopify/Order/1'},
      {intent: 'default', addressId: `${ADDRESS}"}`}]) {
      const account = client();
      expect((await thrown(changeAddress(account, form(values as Record<string, string>), vi.fn()))).status).toBe(400);
      expect(account.mutate).not.toHaveBeenCalled();
    }
  });
});

describe('data export', () => {
  const profile = (more = false) => ({data: {customer: {id: 'c', addresses: {nodes: [], pageInfo: {hasNextPage: more}}}}});
  const orders = (next: string | null, lineMore = false) => ({data: {customer: {orders: {
    nodes: [{id: `o-${next}`, lineItems: {nodes: [], pageInfo: {hasNextPage: lineMore}}}],
    pageInfo: {hasNextPage: next !== null, endCursor: next}}}}});
  const limits = {pageSize: 1, maxPages: 2, lineItems: 5};

  it('follows pages and says when something was left out', async () => {
    const all = client({query: vi.fn().mockResolvedValueOnce(profile()).mockResolvedValueOnce(orders('n1'))
      .mockResolvedValueOnce(orders(null))});
    expect(await collectCustomerData(all, limits)).toMatchObject({allRecordsIncluded: true, orders: [{id: 'o-n1'}, {id: 'o-null'}]});
    expect(all.query.mock.calls[2][1]).toEqual({variables: {first: 1, after: 'n1', lineItems: 5}});

    const cut = client({query: vi.fn().mockResolvedValueOnce(profile()).mockResolvedValue(orders('more'))});
    expect(await collectCustomerData(cut, limits)).toMatchObject({allRecordsIncluded: false});
    expect(cut.query).toHaveBeenCalledTimes(3);
    for (const parts of [[profile(true), orders(null)], [profile(), orders(null, true)]]) {
      const query = vi.fn().mockResolvedValueOnce(parts[0]).mockResolvedValueOnce(parts[1]);
      expect(await collectCustomerData(client({query}), limits)).toMatchObject({allRecordsIncluded: false});
    }
  });

  it('returns nothing rather than a partial file', async () => {
    const query = vi.fn().mockResolvedValueOnce(profile()).mockResolvedValueOnce({errors: [{message: 'x'}]});
    expect(await collectCustomerData(client({query}), limits)).toBeNull();
  });
});

describe('routes', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined));
  const context = (account: unknown, enabled = true) => ({customerAccount: account, settings: {canonicalOrigin: origin,
    customerAccount: {enabled, addressListSize: 5, dataExport: {pageSize: 1, maxPages: 1, lineItems: 5}}}});
  const post = (requestOrigin: string, values: Record<string, string>) => ({method: 'POST',
    headers: {get: () => requestOrigin}, formData: async () => form(values)});
  const get = new Request(`${origin}/account/addresses`);

  it('is closed when accounts are off, and signs visitors in first', async () => {
    const off = context(client(), false);
    expect((await thrown(addressesLoader({request: get, context: off} as never))).status).toBe(404);
    expect((await thrown(exportLoader({context: off} as never))).status).toBe(404);
    const account = client({isLoggedIn: vi.fn().mockResolvedValue(false)});
    const answer = await thrown(addressesLoader({request: get, context: context(account)} as never));
    expect(answer.status).toBe(302);
    expect(answer.headers.get('Location')).toBe('/account/login?return_to=%2Faccount%2Faddresses');
    expect((await thrown(exportLoader({context: context(account)} as never))).status).toBe(302);
    expect(account.query).not.toHaveBeenCalled();
    await requireSignedIn(client(), '/account');
  });

  it('refuses a cross-origin change before reading it', async () => {
    const account = client();
    const request = post('https://other.example.test', {...valid, intent: 'create'});
    expect((await thrown(addressesAction({request, context: context(account)} as never))).status).toBe(403);
    expect(account.mutate).not.toHaveBeenCalled();
  });

  it('redirects after a change so a reload does not repeat it', async () => {
    const answer = await addressesAction({request: post(origin, {...valid, intent: 'create'}),
      context: context(client())} as never) as Response;
    expect(answer.status).toBe(302);
    expect(answer.headers.get('Location')).toBe('/account/addresses?changed=created');
  });

  it('sends the export as an uncached download, or an honest 503', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({data: {customer: {id: 'c', addresses: {nodes: [], pageInfo: {hasNextPage: false}}}}})
      .mockResolvedValueOnce({data: {customer: {orders: {nodes: [], pageInfo: {hasNextPage: false}}}}});
    const good = await exportLoader({context: context(client({query}))} as never);
    expect(good.headers.get('Cache-Control')).toBe('private, no-store');
    expect(good.headers.get('Content-Disposition')).toContain('attachment');
    expect(await good.json()).toMatchObject({allRecordsIncluded: true, notice: null});
    const bad = await exportLoader({context: context(client({query: vi.fn().mockRejectedValue(new Error('x'))}))} as never);
    expect(bad.status).toBe(503);
    expect(await bad.text()).toBe(accountCopy.data.exportUnavailable);
  });
});
