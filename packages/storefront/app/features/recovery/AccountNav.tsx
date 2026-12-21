import {NavLink} from 'react-router';
import {accountCopy} from '~/content/account';

const links = [
  ['/account', accountCopy.navigation.overview],
  ['/account/addresses', accountCopy.navigation.addresses],
  ['/account/data', accountCopy.navigation.data],
] as const;

export function AccountNav() {
  return (
    <nav className="mt-6" aria-label={accountCopy.navigation.label}>
      <ul className="flex flex-wrap gap-x-6 gap-y-2">{links.map(([to, label]) => (
        <li key={to}><NavLink to={to} end className="inline-block py-2 underline underline-offset-4 aria-[current=page]:font-semibold">
          {label}</NavLink></li>
      ))}</ul>
    </nav>
  );
}
