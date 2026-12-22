const safeErrorCodes = {
  requestFailed: 'storefront.request_failed',
  renderFailed: 'storefront.render_failed',
  footerQueryFailed: 'storefront.footer_query_failed',
  accountOrdersFailed: 'storefront.account_orders_failed',
  accountAddressesFailed: 'storefront.account_addresses_failed',
  accountAddressChangeFailed: 'storefront.account_address_change_failed',
  accountExportFailed: 'storefront.account_export_failed',
  cartLinkFailed: 'storefront.cart_link_failed',
  cartWriteUnconfirmed: 'storefront.cart_write_unconfirmed',
} as const;

export type SafeErrorEvent = keyof typeof safeErrorCodes;

/** Log only fixed, allowlisted event codes. Never pass Error, URL, or headers. */
export function logSafeError(event: SafeErrorEvent): void {
  const code = safeErrorCodes[event];
  console.error(`[regenai] ${code ?? 'storefront.request_failed'}`);
}
