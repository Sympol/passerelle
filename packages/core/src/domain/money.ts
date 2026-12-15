/**
 * Amounts are integers in the currency's minor unit, as ISO 4217 defines it.
 * XAF has no minor unit (500 means 500 FCFA); KES has 2 (500 means 5.00 KES).
 * This table is the single source of truth, shared by the engine, the connectors and the UI.
 *
 * Source: ISO 4217 list one (SIX Group), checked for every currency below.
 */
export const MINOR_UNITS = {
  XAF: 0,
  XOF: 0,
  GNF: 0,
  RWF: 0,
  UGX: 0,
  KES: 2,
  TZS: 2,
  GHS: 2,
  NGN: 2,
  ZMW: 2,
  CDF: 2,
  EUR: 2,
} as const satisfies Record<string, number>;

export type Currency = keyof typeof MINOR_UNITS;

export const CURRENCIES = Object.keys(MINOR_UNITS) as Currency[];

export function isCurrency(value: unknown): value is Currency {
  return typeof value === 'string' && Object.hasOwn(MINOR_UNITS, value);
}

/** Number of decimals of a currency. Unknown codes default to 2, the most common case. */
export function minorUnits(currency: string): number {
  return isCurrency(currency) ? MINOR_UNITS[currency] : 2;
}

/** 150000 KES minor units -> "1500.00"; 1500 XAF -> "1500". Exact: no floating point. */
export function toMajorString(amount: number, currency: string): string {
  const digits = minorUnits(currency);
  if (digits === 0) return String(amount);
  const sign = amount < 0 ? '-' : '';
  const abs = String(Math.abs(amount)).padStart(digits + 1, '0');
  return `${sign}${abs.slice(0, -digits)}.${abs.slice(-digits)}`;
}

/** Whole major units, or null when the amount has a fractional part (for operators that refuse cents). */
export function toWholeMajor(amount: number, currency: string): number | null {
  const factor = 10 ** minorUnits(currency);
  return amount % factor === 0 ? amount / factor : null;
}
