import {Link, type MetaFunction} from 'react-router';
import type {Route} from './+types/data';
import {accountCopy} from '~/content/account';
import {AccountNav} from '~/features/recovery/AccountNav';
import {requireSignedIn} from '~/lib/account-tools.server';
import {requireCustomerAccountEnabled} from '~/lib/customer-account.server';

const copy = accountCopy.data;

export const meta: MetaFunction = () => [
  {title: `${copy.title} — RegenAI`},
  {name: 'robots', content: 'noindex, nofollow'},
];

export function headers() {
  return {'Cache-Control': 'private, no-store'};
}

export async function loader({context}: Route.LoaderArgs) {
  requireCustomerAccountEnabled(context.settings);
  await requireSignedIn(context.customerAccount, '/account/data');
  return null;
}

export default function AccountDataRoute() {
  return (
    <section className="mx-auto max-w-2xl px-6 py-20" aria-labelledby="data-title">
      <p className="eyebrow">Development store</p>
      <h1 id="data-title" className="mt-4 text-4xl font-semibold">{copy.title}</h1>
      <AccountNav />
      <h2 className="mt-10 text-2xl font-semibold">{copy.exportHeading}</h2>
      <p className="mt-3">{copy.exportBody}</p>
      {/* A plain link: the browser must handle the file, not the client router. */}
      <a href="/account/data/export" className="mt-5 inline-block rounded border px-5 py-3">{copy.exportAction}</a>
      <h2 className="mt-10 text-2xl font-semibold">{copy.deleteHeading}</h2>
      <p className="mt-3">{copy.deleteBody}</p>
      <Link to="/contact" className="mt-5 inline-block underline">{copy.deleteAction}</Link>
      <h2 className="mt-10 text-2xl font-semibold">{copy.browserHeading}</h2>
      <p className="mt-3">{copy.browserBody}</p>
    </section>
  );
}
