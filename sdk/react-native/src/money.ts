/** Minor units per currency (ISO 4217), for the currencies mobile money uses. Others: 2. */
const ZERO_DECIMALS = new Set(['XAF', 'XOF', 'UGX', 'RWF', 'GNF', 'BIF', 'KMF', 'DJF']);

export function minorUnits(currency: string): number {
  return ZERO_DECIMALS.has(currency.toUpperCase()) ? 0 : 2;
}

/** The symbol a customer expects: FCFA for XAF and XOF, the ISO code otherwise. */
export function currencyLabel(currency: string): string {
  const c = currency.toUpperCase();
  return c === 'XAF' || c === 'XOF' ? 'FCFA' : c;
}

/**
 * "15 000" for 15000 XAF, "1 500,00" for 150000 KES in French, "1,500.00" in English.
 * Groups use a narrow no-break space in French so the amount never wraps.
 */
export function formatAmount(amount: number, currency: string, french: boolean): string {
  const units = minorUnits(currency);
  const digits = String(Math.abs(amount)).padStart(units + 1, '0');
  const split = digits.length - units;
  const whole = digits.slice(0, split).replace(/\B(?=(\d{3})+$)/g, french ? ' ' : ',');
  const fraction = units ? (french ? ',' : '.') + digits.slice(split) : '';
  return (amount < 0 ? '-' : '') + whole + fraction;
}
