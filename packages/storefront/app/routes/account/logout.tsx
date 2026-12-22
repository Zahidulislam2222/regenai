import type {Route} from './+types/logout';
import {requireCustomerAccountEnabled, requireSameOriginPost} from '~/lib/customer-account.server';
import {expiredSandboxCartCookie} from '~/lib/sandbox-cart.server';

export function loader(): never {
  throw new Response('Method not allowed.', {status: 405, headers: {Allow: 'POST'}});
}

export async function action({request, context}: Route.ActionArgs) {
  requireCustomerAccountEnabled(context.settings);
  requireSameOriginPost(request, context.settings.canonicalOrigin);
  const response = await context.customerAccount.logout({postLogoutRedirectUri: '/account'});
  // A linked cart carries the customer's name and email, so the browser forgets it at sign-out.
  const headers = new Headers(response.headers);
  headers.append('Set-Cookie', expiredSandboxCartCookie(context.settings.secureCookies));
  return new Response(response.body, {status: response.status, headers});
}
