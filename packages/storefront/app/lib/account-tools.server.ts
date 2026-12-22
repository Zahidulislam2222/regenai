import {accountCopy, addressFields, type AddressField} from '~/content/account';
import {
  CUSTOMER_ADDRESSES_QUERY,
  CUSTOMER_ADDRESS_CREATE,
  CUSTOMER_ADDRESS_DELETE,
  CUSTOMER_ADDRESS_UPDATE,
  CUSTOMER_EXPORT_ORDERS_QUERY,
  CUSTOMER_EXPORT_PROFILE_QUERY,
} from '~/graphql/customer-account/AccountToolsQueries';

type Call = (document: string, options: {variables: Record<string, unknown>}) =>
  Promise<{data?: unknown; errors?: unknown}>;
export type AccountClient = {query: Call; mutate: Call; isLoggedIn: () => Promise<boolean>};

export type AddressValues = Record<AddressField, string>;
export type AddressErrors = Partial<Record<AddressField, string>>;
export type SavedAddress = {id: string; isDefault: boolean; formatted: string[]; values: AddressValues};
export type SavedAddresses =
  | {state: 'ok'; addresses: SavedAddress[]; truncated: boolean}
  | {state: 'unavailable'};
export type AddressIntent = 'create' | 'update' | 'delete' | 'default';
export type AddressResult =
  | {ok: true; intent: AddressIntent}
  | {ok: false; intent: AddressIntent; errors: AddressErrors; message: string | null; values: AddressValues | null};

const ADDRESS_ID = /^gid:\/\/shopify\/CustomerAddress\/\d+(?:\?[A-Za-z0-9_=&-]{1,100})?$/;

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

const text = (value: unknown) => typeof value === 'string' ? value : '';

/** Sends a signed-out visitor to sign in and back to the page they asked for. */
export async function requireSignedIn(client: AccountClient, returnTo: string): Promise<void> {
  if (await client.isLoggedIn()) return;
  throw new Response(null, {
    status: 302,
    headers: {
      Location: `/account/login?${new URLSearchParams({return_to: returnTo})}`,
      'Cache-Control': 'private, no-store',
    },
  });
}

export function parseAddress(form: FormData): {values: AddressValues; errors: AddressErrors} {
  const values = {} as AddressValues;
  const errors: AddressErrors = {};
  const copy = accountCopy.addresses.errors;
  for (const [name, rule] of addressFields) {
    const raw = form.get(name);
    // Control characters have no place in an address and would break printed labels.
    let value = typeof raw === 'string' ? raw.replace(/\p{Cc}+/gu, ' ').trim() : '';
    if (name === 'territoryCode' || name === 'zoneCode') value = value.toUpperCase();
    if (name === 'phoneNumber') value = value.replace(/[\s().-]/g, '');
    values[name] = value;
    if (!value) {
      if (rule.required) errors[name] = `${rule.label} ${copy.required}`;
    } else if (value.length > rule.maxLength) {
      errors[name] = `${rule.label} ${copy.tooLong}`;
    } else if (rule.pattern && !new RegExp(`^(?:${rule.pattern})$`).test(value)) {
      errors[name] = `${rule.label} ${copy.format}`;
    }
  }
  return {values, errors};
}

export async function readAddresses(
  client: AccountClient, first: number, onFailure: () => void,
): Promise<SavedAddresses> {
  let result;
  try {
    result = await client.query(CUSTOMER_ADDRESSES_QUERY, {variables: {first}});
  } catch (error) {
    if (error instanceof Response) throw error;
    onFailure();
    return {state: 'unavailable'};
  }
  const customer = record(record(result.data)?.customer);
  const connection = record(customer?.addresses);
  if (result.errors || !Array.isArray(connection?.nodes)) {
    onFailure();
    return {state: 'unavailable'};
  }
  const defaultId = record(customer?.defaultAddress)?.id;
  const addresses = connection.nodes.flatMap((value): SavedAddress[] => {
    const node = record(value);
    if (!node || typeof node.id !== 'string') return [];
    return [{
      id: node.id,
      isDefault: node.id === defaultId,
      formatted: Array.isArray(node.formatted)
        ? node.formatted.filter((line): line is string => typeof line === 'string') : [],
      values: Object.fromEntries(addressFields.map(([name]) => [name, text(node[name])])) as AddressValues,
    }];
  });
  addresses.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  return {state: 'ok', addresses, truncated: record(connection.pageInfo)?.hasNextPage === true};
}

/** Shopify names the field as a path such as ["address", "zip"]; unknown paths go to the summary. */
function shopifyErrors(userErrors: unknown[]): {errors: AddressErrors; message: string} {
  const errors: AddressErrors = {};
  for (const value of userErrors) {
    const error = record(value);
    const path = Array.isArray(error?.field) ? error.field : [];
    const field = addressFields.find(([name]) => name === path.at(-1))?.[0];
    if (field && typeof error?.message === 'string') errors[field] = error.message.slice(0, 200);
  }
  return {errors, message: accountCopy.addresses.failed};
}

export async function changeAddress(
  client: AccountClient, form: FormData, onFailure: () => void,
): Promise<AddressResult> {
  const intent = form.get('intent');
  const addressId = form.get('addressId');
  if (intent !== 'create' && intent !== 'update' && intent !== 'delete' && intent !== 'default') {
    throw new Response('Unsupported address action.', {status: 400});
  }
  if (intent !== 'create' && (typeof addressId !== 'string' || !ADDRESS_ID.test(addressId))) {
    throw new Response('Invalid address.', {status: 400});
  }
  let values: AddressValues | null = null;
  if (intent === 'create' || intent === 'update') {
    const parsed = parseAddress(form);
    values = parsed.values;
    if (Object.keys(parsed.errors).length > 0) {
      return {ok: false, intent, errors: parsed.errors, message: null, values};
    }
  }
  const [document, name, variables] = {
    create: [CUSTOMER_ADDRESS_CREATE, 'customerAddressCreate', {address: values}] as const,
    update: [CUSTOMER_ADDRESS_UPDATE, 'customerAddressUpdate', {addressId, address: values}] as const,
    default: [CUSTOMER_ADDRESS_UPDATE, 'customerAddressUpdate', {addressId, defaultAddress: true}] as const,
    delete: [CUSTOMER_ADDRESS_DELETE, 'customerAddressDelete', {addressId}] as const,
  }[intent];
  let result;
  try {
    result = await client.mutate(document, {variables});
  } catch (error) {
    if (error instanceof Response) throw error;
    result = {errors: true};
  }
  const payload = record(record(result.data)?.[name]);
  const userErrors = Array.isArray(payload?.userErrors) ? payload.userErrors : null;
  const changed = intent === 'delete' ? payload?.deletedAddressId : payload?.customerAddress;
  if (!result.errors && userErrors?.length === 0 && changed) return {ok: true, intent};
  if (userErrors?.length) return {ok: false, intent, values, ...shopifyErrors(userErrors)};
  // No clear answer: the change may have been saved, so the visitor is told to look first.
  onFailure();
  return {ok: false, intent, values, errors: {}, message: accountCopy.addresses.unconfirmed};
}

export type ExportLimits = {pageSize: number; maxPages: number; lineItems: number};

/** Everything the Customer Account API returns for this customer, or null when any part is missing. */
export async function collectCustomerData(
  client: AccountClient, limits: ExportLimits, now: () => Date = () => new Date(),
): Promise<{exportedAt: string; allRecordsIncluded: boolean; profile: unknown; orders: unknown[]} | null> {
  const read = async (document: string, variables: Record<string, unknown>) => {
    const result = await client.query(document, {variables});
    return result.errors ? null : record(record(result.data)?.customer);
  };
  try {
    const profile = await read(CUSTOMER_EXPORT_PROFILE_QUERY, {first: limits.pageSize});
    const addresses = record(profile?.addresses);
    if (!profile || !addresses) return null;
    let allRecordsIncluded = record(addresses.pageInfo)?.hasNextPage !== true;
    const orders: unknown[] = [];
    let after: string | null = null;
    for (let page = 0; page < limits.maxPages; page += 1) {
      const connection = record((await read(CUSTOMER_EXPORT_ORDERS_QUERY, {first: limits.pageSize, after, lineItems: limits.lineItems}))?.orders);
      const pageInfo = record(connection?.pageInfo);
      if (!Array.isArray(connection?.nodes) || !pageInfo) return null;
      orders.push(...connection.nodes);
      if (connection.nodes.some((node) =>
        record(record(record(node)?.lineItems)?.pageInfo)?.hasNextPage === true)) allRecordsIncluded = false;
      if (pageInfo.hasNextPage !== true) return {exportedAt: now().toISOString(), allRecordsIncluded, profile, orders};
      if (typeof pageInfo.endCursor !== 'string') return null;
      after = pageInfo.endCursor;
    }
    return {exportedAt: now().toISOString(), allRecordsIncluded: false, profile, orders};
  } catch (error) {
    if (error instanceof Response) throw error;
    return null;
  }
}
