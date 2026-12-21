import Decimal from 'decimal.js';

export type SupportedLang = 'fr' | 'ar';

/**
 * Formats a decimal string amount in DZD without float arithmetic.
 * Output: "1 250 DA" (FR) or "1 250 د.ج" (AR), using Western digits.
 */
export function formatDzd(amount: string, lang: SupportedLang): string {
  const dec = new Decimal(amount);
  const isWhole = dec.isInteger();
  const formatted = isWhole ? dec.toFixed(0) : dec.toFixed(2);
  const [intPart, fracPart] = formatted.split('.');
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const value = fracPart ? `${groupedInt},${fracPart}` : groupedInt;
  const currency = lang === 'ar' ? 'د.ج' : 'DA';
  return `${value} ${currency}`;
}

/**
 * Formats a UTC ISO 8601 timestamp into Africa/Algiers (UTC+1) display time.
 */
export function formatAlgiersDate(isoUtc: string, lang: SupportedLang): string {
  const date = new Date(isoUtc);
  const locale = lang === 'ar' ? 'ar-DZ-u-nu-latn' : 'fr-DZ';
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'Africa/Algiers',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
