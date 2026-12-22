import type {Route} from './+types/data-export';
import {accountCopy} from '~/content/account';
import {collectCustomerData, requireSignedIn} from '~/lib/account-tools.server';
import {requireCustomerAccountEnabled} from '~/lib/customer-account.server';
import {logSafeError} from '~/lib/safe-logger.server';

const noStore = {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'};

/** The signed-in customer's own data as a file. Nothing is written or kept on this server. */
export async function loader({context}: Route.LoaderArgs) {
  requireCustomerAccountEnabled(context.settings);
  await requireSignedIn(context.customerAccount, '/account/data');
  const collected = await collectCustomerData(context.customerAccount, context.settings.customerAccount.dataExport);
  if (!collected) {
    logSafeError('accountExportFailed');
    return new Response(accountCopy.data.exportUnavailable, {status: 503, headers: noStore});
  }
  const body = {...collected, notice: collected.allRecordsIncluded ? null : accountCopy.data.exportTruncated};
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      ...noStore,
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="regenai-my-data.json"',
    },
  });
}
