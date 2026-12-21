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
    <section className="mt-10" aria-labelledby="account-orders-title">
      <h2 id="account-orders-title" className="text-2xl font-semibold">{ui.accountOrdersHeading}</h2>
      <p className="mt-3">{ui.accountOrdersIntro}</p>
      {orders.state === 'unavailable' ? <p className="mt-5" role="status">{ui.accountOrdersUnavailable}</p>
        : orders.orders.length === 0 ? <p className="mt-5">{ui.accountOrdersEmpty}</p> : (
          <table className="mt-5 w-full text-left" aria-labelledby="account-orders-title">
            <thead><tr>
              <th scope="col" className="py-2 pr-4">{ui.accountOrderColumnOrder}</th>
              <th scope="col" className="py-2 pr-4">{ui.accountOrderColumnDate}</th>
              <th scope="col" className="py-2 pr-4">{ui.accountOrderColumnStatus}</th>
              <th scope="col" className="py-2">{ui.accountOrderColumnTotal}</th>
            </tr></thead>
            <tbody>{orders.orders.map((order) => (
              <tr key={order.id}>
                <th scope="row" className="py-2 pr-4 font-normal">{order.name}</th>
                <td className="py-2 pr-4"><time dateTime={order.isoDate}>{order.date}</time></td>
                <td className="py-2 pr-4">{order.status ?? ui.accountOrderStatusUnknown}</td>
                <td className="py-2">{order.total}</td>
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
    <section className="mx-auto max-w-2xl px-6 py-20" aria-labelledby="account-title">
      <p className="eyebrow">Development store</p>
      <h1 id="account-title" className="mt-4 text-4xl font-semibold">Account</h1>
      {isLoggedIn ? (
        <>
          <AccountNav />
          <p className="mt-5">You are signed in to the RegenAI development store.</p>
          {orders && <OrderList orders={orders} />}
          <Form method="post" action="/account/logout" className="mt-8">
            <button type="submit" className="rounded border px-5 py-3">Sign out</button>
          </Form>
        </>
      ) : (
        <>
          <p className="mt-5">Sign in to the RegenAI development store.</p>
          <Link to="/account/login" className="mt-8 inline-block rounded border px-5 py-3">Sign in</Link>
        </>
      )}
    </section>
  );
}
