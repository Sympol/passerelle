import type { Operator } from './operator.generated.js';

/** A country the sheet offers, with its calling code and the operators that work there. */
export interface Country {
  /** ISO 3166-1 alpha-2, e.g. "CM". */
  readonly code: string;
  readonly callingCode: string;
  /** Digits of a national number, without the calling code. */
  readonly nationalLength: number;
  readonly operators: readonly Operator[];
  /** Spaces to show while typing, e.g. [1, 2, 2, 2, 2] for "6 70 00 00 00". */
  readonly groups: readonly number[];
}

export const COUNTRIES = {
  cameroon: { code: 'CM', callingCode: '237', nationalLength: 9, operators: ['mtn_momo', 'orange_money'], groups: [1, 2, 2, 2, 2] },
  ivoryCoast: { code: 'CI', callingCode: '225', nationalLength: 10, operators: ['orange_money', 'mtn_momo', 'wave', 'moov_money'], groups: [2, 2, 2, 2, 2] },
  senegal: { code: 'SN', callingCode: '221', nationalLength: 9, operators: ['orange_money', 'wave'], groups: [2, 3, 2, 2] },
  kenya: { code: 'KE', callingCode: '254', nationalLength: 9, operators: ['mpesa', 'airtel_money'], groups: [3, 3, 3] },
} as const satisfies Record<string, Country>;

/** Keeps the digits a customer typed or pasted, without the calling code or the Kenyan trunk 0. */
export function nationalDigits(input: string, country: Country): string {
  let d = input.replace(/\D/g, '');
  if (d.startsWith(country.callingCode) && d.length > country.nationalLength) d = d.slice(country.callingCode.length);
  if (country.code === 'KE' && d.length === 10 && d.startsWith('0')) d = d.slice(1);
  return d.slice(0, country.nationalLength);
}

export const isCompleteNumber = (digits: string, country: Country): boolean => digits.length === country.nationalLength;

/** "+237670000000". */
export const toE164 = (digits: string, country: Country): string => `+${country.callingCode}${digits}`;

/** Guesses the operator where prefixes are fixed (Cameroon, Côte d'Ivoire), as the server does. */
export function detectOperator(digits: string, country: Country): Operator | null {
  if (country.code === 'CM') {
    if (/^6(7|5[0-4]|8[0-4])/.test(digits) && digits.length >= 3) return 'mtn_momo';
    if (/^6(9|5[5-9]|8[5-9])/.test(digits) && digits.length >= 3) return 'orange_money';
  }
  if (country.code === 'CI') {
    if (digits.startsWith('01')) return 'moov_money';
    if (digits.startsWith('05')) return 'mtn_momo';
    if (digits.startsWith('07')) return 'orange_money';
  }
  return null;
}
