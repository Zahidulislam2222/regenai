import {useEffect, useRef} from 'react';
import {data, Form, Link, redirect, useActionData, useLoaderData, useNavigation, type MetaFunction} from 'react-router';
import type {Route} from './+types/addresses';
import {accountCopy, addressFields} from '~/content/account';
import {AccountNav} from '~/features/recovery/AccountNav';
import {
  changeAddress,
  readAddresses,
  requireSignedIn,
  type AddressErrors,
  type AddressResult,
  type AddressValues,
  type SavedAddress,
} from '~/lib/account-tools.server';
import {requireCustomerAccountEnabled, requireSameOriginPost} from '~/lib/customer-account.server';
import {logSafeError} from '~/lib/safe-logger.server';

const copy = accountCopy.addresses;
const PATH = '/account/addresses';
type Notice = keyof typeof copy.notices;
const noticeFor = {create: 'created', update: 'updated', delete: 'deleted', default: 'default'} as const;

export const meta: MetaFunction = () => [
  {title: `${copy.title} — RegenAI`},
  {name: 'robots', content: 'noindex, nofollow'},
];

export function headers() {
  return {'Cache-Control': 'private, no-store'};
}

export async function loader({request, context}: Route.LoaderArgs) {
  requireCustomerAccountEnabled(context.settings);
  await requireSignedIn(context.customerAccount, PATH);
  const params = new URL(request.url).searchParams;
  const changed = params.get('changed');
  return {
    addresses: await readAddresses(context.customerAccount,
      context.settings.customerAccount.addressListSize, () => logSafeError('accountAddressesFailed')),
    editing: params.get('edit'),
    notice: changed && Object.hasOwn(copy.notices, changed) ? changed as Notice : null,
  };
}

export async function action({request, context}: Route.ActionArgs) {
  requireCustomerAccountEnabled(context.settings);
  requireSameOriginPost(request, context.settings.canonicalOrigin);
  await requireSignedIn(context.customerAccount, PATH);
  const result = await changeAddress(context.customerAccount, await request.formData(),
    () => logSafeError('accountAddressChangeFailed'));
  if (result.ok) return redirect(`${PATH}?changed=${noticeFor[result.intent]}`);
  return data(result, {status: 422});
}

function AddressForm({address, values, errors, busy}: {
  address: SavedAddress | null; values: AddressValues | null; errors: AddressErrors; busy: boolean;
}) {
  const prefix = address ? 'edit' : 'new';
  return (
    <Form method="post" className="account-form"
      // The address in the URL keeps the edit form open when the server answers without JavaScript.
      action={address ? `${PATH}?${new URLSearchParams({edit: address.id})}` : PATH} noValidate>
      <input type="hidden" name="intent" value={address ? 'update' : 'create'} />
      {address && <input type="hidden" name="addressId" value={address.id} />}
      <p>{copy.required}</p>
      {addressFields.map(([name, rule]) => {
        const id = `${prefix}-${name}`;
        const described = [rule.hint && `${id}-hint`, errors[name] && `${id}-error`].filter(Boolean).join(' ');
        return (
          <div key={name}>
            <label htmlFor={id}>{rule.label}{rule.required && <span aria-hidden="true"> *</span>}</label>
            {rule.hint && <p id={`${id}-hint`} className="account-hint">{rule.hint}</p>}
            <input id={id} name={name} type="text"
              defaultValue={values?.[name] ?? address?.values[name] ?? ''} autoComplete={rule.autoComplete}
              maxLength={rule.maxLength} aria-required={rule.required || undefined}
              aria-invalid={errors[name] ? true : undefined} aria-describedby={described || undefined} />
            {errors[name] && <p id={`${id}-error`} className="account-error">{errors[name]}</p>}
          </div>
        );
      })}
      <p className="account-actions">
        <button type="submit" disabled={busy} className="button">{copy.save}</button>
        {address && <Link to={PATH} className="account-link">{copy.cancel}</Link>}
      </p>
    </Form>
  );
}

function AddressAction({id, intent, label, name, busy}: {
  id: string; intent: 'delete' | 'default'; label: string; name: string; busy: boolean;
}) {
  return (
    <Form method="post" action={PATH}>
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="addressId" value={id} />
      <button type="submit" disabled={busy} className="account-link" aria-label={`${label}: ${name}`}>{label}</button>
    </Form>
  );
}

export default function AddressesRoute() {
  const {addresses, editing, notice} = useLoaderData<typeof loader>();
  const failure = useActionData<typeof action>() as AddressResult | undefined;
  const busy = useNavigation().state !== 'idle';
  const summary = useRef<HTMLDivElement>(null);
  const failed = failure && !failure.ok ? failure : null;
  useEffect(() => {
    if (failed) summary.current?.focus();
  }, [failed]);
  const saved = addresses.state === 'ok' ? addresses.addresses : [];
  const current = saved.find((item) => item.id === editing) ?? null;
  const fieldErrors = addressFields.filter(([name]) => failed?.errors[name]);
  const prefix = failed?.intent === 'update' ? 'edit' : 'new';
  return (
    <section className="page narrow account" aria-labelledby="addresses-title">
      <p className="eyebrow">Development store</p>
      <h1 id="addresses-title">{copy.title}</h1>
      <AccountNav />
      <p>{copy.intro}</p>
      {notice && !failed && <p role="status">{copy.notices[notice]}</p>}
      {failed && (
        <div ref={summary} tabIndex={-1} role="alert" className="account-errors">
          <h2>{fieldErrors.length > 0 ? copy.checkHeading : copy.errorHeading}</h2>
          {failed.message && <p>{failed.message}</p>}
          {fieldErrors.length > 0 && <ul>{fieldErrors.map(([name]) => (
            <li key={name}><a href={`#${prefix}-${name}`}>{failed.errors[name]}</a></li>
          ))}</ul>}
        </div>
      )}
      {addresses.state === 'unavailable' ? <p role="status">{copy.unavailable}</p> : <>
        {saved.length === 0 && <p>{copy.empty}</p>}
        <ul className="account-addresses">{saved.map((address) => {
          const name = address.formatted[0] ?? address.values.address1;
          return (
            <li key={address.id}>
              {address.isDefault && <p className="account-badge">{copy.defaultBadge}</p>}
              <address>{address.formatted.join('\n')}</address>
              <div className="account-actions">
                <Link to={`${PATH}?${new URLSearchParams({edit: address.id})}`} className="account-link"
                  aria-label={`${copy.edit}: ${name}`}>{copy.edit}</Link>
                {!address.isDefault && <AddressAction id={address.id} intent="default" label={copy.makeDefault}
                  name={name} busy={busy} />}
                <details>
                  <summary className="account-link" aria-label={`${copy.remove}: ${name}`}>{copy.remove}</summary>
                  <p>{copy.removeWarning}</p>
                  <AddressAction id={address.id} intent="delete" label={copy.removeConfirm} name={name} busy={busy} />
                </details>
              </div>
            </li>
          );
        })}</ul>
        {addresses.truncated && <p>{copy.truncated}</p>}
        <h2>{current ? copy.editHeading : copy.addHeading}</h2>
        <AddressForm key={current?.id ?? `new-${saved.length}`} address={current} busy={busy}
          values={failed?.values ?? null} errors={failed?.errors ?? {}} />
      </>}
    </section>
  );
}
