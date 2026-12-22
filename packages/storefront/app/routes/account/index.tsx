import {Form, Link, useLoaderData, type MetaFunction} from 'react-router';
import type {Route} from './+types/index';
import {AccountNav} from '~/features/recovery/AccountNav';
import {editorial} from '~/content/recovery-editorial';
import {CUSTOMER_ORDERS_QUERY} from '~/graphql/customer-account/CustomerOrdersQuery';
import {
  listRecentOrders,
  requireCustomerAccountEnabled,
  type AccountOrders,
} from '~/lib/customer-account.server';
import {logSafeError} from '~/lib/safe-logger.server';

export const meta: MetaFunction = () => [
  {title: 'Account — RegenAI'},
  {name: 'robots', content: 'noindex, nofollow'},
];

export function headers() {
  return {'Cache-Control': 'private, no-store'};
}

export async function loader({context}: Route.LoaderArgs) {
  requireCustomerAccountEnabled(context.settings);
  const isLoggedIn = await context.customerAccount.isLoggedIn();
  if (!isLoggedIn) return {isLoggedIn, orders: null as AccountOrders | null};
  const {language, country} = context.settings.locale;
  const orders = await listRecentOrders(context.customerAccount, CUSTOMER_ORDERS_QUERY, {
    first: context.settings.customerAccount.orderListSize,
    locale: `${language.toLowerCase()}-${country}`,
    onFailure: () => logSafeError('accountOrdersFailed'),
  });
  return {isLoggedIn, orders};
}

function OrderList({orders}: {orders: AccountOrders}) {
  const ui = editorial.ui;
  return (
    <section aria-labelledby="account-orders-title">
      <h2 id="account-orders-title">{ui.accountOrdersHeading}</h2>
      <p>{ui.accountOrdersIntro}</p>
      {orders.state === 'unavailable' ? <p role="status">{ui.accountOrdersUnavailable}</p>
        : orders.orders.length === 0 ? <p>{ui.accountOrdersEmpty}</p> : (
          <table aria-labelledby="account-orders-title">
            <thead><tr>
              <th scope="col">{ui.accountOrderColumnOrder}</th>
              <th scope="col">{ui.accountOrderColumnDate}</th>
              <th scope="col">{ui.accountOrderColumnStatus}</th>
              <th scope="col">{ui.accountOrderColumnTotal}</th>
            </tr></thead>
            <tbody>{orders.orders.map((order) => (
              <tr key={order.id}>
                <th scope="row">{order.name}</th>
                <td><time dateTime={order.isoDate}>{order.date}</time></td>
                <td>{order.status ?? ui.accountOrderStatusUnknown}</td>
                <td>{order.total}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
    </section>
  );
}

export default function AccountRoute() {
  const {isLoggedIn, orders} = useLoaderData<typeof loader>();
  return (
    <section className="page narrow account" aria-labelledby="account-title">
      <p className="eyebrow">Development store</p>
      <h1 id="account-title">Account</h1>
      {isLoggedIn ? (
        <>
          <AccountNav />
          <p>You are signed in to the RegenAI development store.</p>
          {orders && <OrderList orders={orders} />}
          <Form method="post" action="/account/logout">
            <button type="submit" className="button button-outline">Sign out</button>
          </Form>
        </>
      ) : (
        <>
          <p>Sign in to the RegenAI development store.</p>
          <Link to="/account/login" className="button">Sign in</Link>
        </>
      )}
    </section>
  );
}
