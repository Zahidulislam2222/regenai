import {recoverySettings} from '~/config/recovery';

/** Null when Shopify sends no price, or one that cannot be shown truthfully. */
export function formatMoney(
  value: {amount: string; currencyCode: string} | null | undefined,
  locale: string = recoverySettings.locale,
): string | null {
  const amount = value?.amount ? Number(value.amount) : Number.NaN;
  if (!value || !Number.isFinite(amount)) return null;
  try {
    return new Intl.NumberFormat(locale, {style: 'currency', currency: value.currencyCode}).format(amount);
  } catch {
    return null;
  }
}
