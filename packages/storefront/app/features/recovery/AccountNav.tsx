import {NavLink} from 'react-router';
import {accountCopy} from '~/content/account';

const links = [
  ['/account', accountCopy.navigation.overview],
  ['/account/addresses', accountCopy.navigation.addresses],
  ['/account/data', accountCopy.navigation.data],
] as const;

export function AccountNav() {
  return (
    <nav className="account-nav" aria-label={accountCopy.navigation.label}>
      <ul>{links.map(([to, label]) => (
        <li key={to}><NavLink to={to} end className="account-link">
          {label}</NavLink></li>
      ))}</ul>
    </nav>
  );
}
