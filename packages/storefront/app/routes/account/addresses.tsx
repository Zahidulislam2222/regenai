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
    <Form method="post" action={PATH} className="mt-5 grid gap-5" noValidate>
      <input type="hidden" name="intent" value={address ? 'update' : 'create'} />
      {address && <input type="hidden" name="addressId" value={address.id} />}
      <p>{copy.required}</p>
      {addressFields.map(([name, rule]) => {
        const id = `${prefix}-${name}`;
        const described = [rule.hint && `${id}-hint`, errors[name] && `${id}-error`].filter(Boolean).join(' ');
        return (
          <div key={name}>
            <label htmlFor={id} className="block font-medium">{rule.label}{rule.required && <span aria-hidden="true"> *</span>}</label>
            {rule.hint && <p id={`${id}-hint`} className="text-sm">{rule.hint}</p>}
            <input id={id} name={name} type="text" className="mt-1 w-full rounded border px-3 py-2"
              defaultValue={values?.[name] ?? address?.values[name] ?? ''} autoComplete={rule.autoComplete}
              maxLength={rule.maxLength} aria-required={rule.required || undefined}
              aria-invalid={errors[name] ? true : undefined} aria-describedby={described || undefined} />
            {errors[name] && <p id={`${id}-error`} className="mt-1 text-sm">{errors[name]}</p>}
          </div>
        );
      })}
      <p className="flex flex-wrap gap-4">
        <button type="submit" disabled={busy} className="rounded border px-5 py-3">{copy.save}</button>
        {address && <Link to={PATH} className="px-2 py-3 underline">{copy.cancel}</Link>}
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
      <button type="submit" disabled={busy} className="py-2 underline" aria-label={`${label}: ${name}`}>{label}</button>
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
    <section className="mx-auto max-w-2xl px-6 py-20" aria-labelledby="addresses-title">
      <p className="eyebrow">Development store</p>
      <h1 id="addresses-title" className="mt-4 text-4xl font-semibold">{copy.title}</h1>
      <AccountNav />
      <p className="mt-5">{copy.intro}</p>
      {notice && !failed && <p className="mt-5" role="status">{copy.notices[notice]}</p>}
      {failed && (
        <div ref={summary} tabIndex={-1} role="alert" className="mt-5 rounded border p-4">
          <h2 className="font-semibold">{copy.errorHeading}</h2>
          {failed.message && <p>{failed.message}</p>}
          {fieldErrors.length > 0 && <ul className="list-disc pl-5">{fieldErrors.map(([name]) => (
            <li key={name}><a className="underline" href={`#${prefix}-${name}`}>{failed.errors[name]}</a></li>
          ))}</ul>}
        </div>
      )}
      {addresses.state === 'unavailable' ? <p className="mt-8" role="status">{copy.unavailable}</p> : <>
        {saved.length === 0 && <p className="mt-8">{copy.empty}</p>}
        <ul className="mt-8 grid gap-8">{saved.map((address) => {
          const name = address.formatted[0] ?? address.values.address1;
          return (
            <li key={address.id} className="border-t pt-5">
              {address.isDefault && <p className="font-semibold">{copy.defaultBadge}</p>}
              <address className="whitespace-pre-line break-words not-italic">{address.formatted.join('\n')}</address>
              <div className="mt-2 flex flex-wrap items-start gap-x-6">
                <Link to={`${PATH}?${new URLSearchParams({edit: address.id})}`} className="py-2 underline"
                  aria-label={`${copy.edit}: ${name}`}>{copy.edit}</Link>
                {!address.isDefault && <AddressAction id={address.id} intent="default" label={copy.makeDefault}
                  name={name} busy={busy} />}
                <details>
                  <summary className="cursor-pointer py-2 underline" aria-label={`${copy.remove}: ${name}`}>{copy.remove}</summary>
                  <p>{copy.removeWarning}</p>
                  <AddressAction id={address.id} intent="delete" label={copy.removeConfirm} name={name} busy={busy} />
                </details>
              </div>
            </li>
          );
        })}</ul>
        {addresses.truncated && <p className="mt-5">{copy.truncated}</p>}
        <h2 className="mt-12 text-2xl font-semibold">{current ? copy.editHeading : copy.addHeading}</h2>
        <AddressForm key={current?.id ?? `new-${saved.length}`} address={current} busy={busy}
          values={failed?.values ?? null} errors={failed?.errors ?? {}} />
      </>}
    </section>
  );
}
