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
    <section className="page narrow account" aria-labelledby="data-title">
      <p className="eyebrow">Development store</p>
      <h1 id="data-title">{copy.title}</h1>
      <AccountNav />
      <h2>{copy.exportHeading}</h2>
      <p>{copy.exportBody}</p>
      {/* A plain link: the browser must handle the file, not the client router. */}
      <a href="/account/data/export" className="button">{copy.exportAction}</a>
      <h2>{copy.deleteHeading}</h2>
      <p>{copy.deleteBody}</p>
      <Link to="/contact" className="account-link">{copy.deleteAction}</Link>
      <h2>{copy.browserHeading}</h2>
      <p>{copy.browserBody}</p>
    </section>
  );
}
