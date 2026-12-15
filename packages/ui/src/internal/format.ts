import { minorUnits } from '@nativia/passerelle-core/money';

/** Formats an integer amount in minor units (ISO 4217). 1500 XAF -> "1 500"; 150000 KES -> "1 500,00". */
export function formatAmount(value: number, currency: string, locale = 'fr-FR'): string {
  const digits = minorUnits(currency);
  return new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value / 10 ** digits);
}

/** Currency label people actually use: FCFA rather than XAF or XOF. */
export function currencyLabel(currency: string): string {
  return currency === 'XAF' || currency === 'XOF' ? 'FCFA' : currency;
}

/** "+237670000000" -> "+237 6 70 00 00 00" for Cameroon, grouped by 3 elsewhere. */
export function formatPhone(phone: string): string {
  if (phone.startsWith('+237') && phone.length === 13) {
    const n = phone.slice(4);
    return `+237 ${n[0]} ${n.slice(1, 3)} ${n.slice(3, 5)} ${n.slice(5, 7)} ${n.slice(7)}`;
  }
  const m = /^(\+\d{3})(\d+)$/.exec(phone);
  return m ? `${m[1]} ${m[2]!.replace(/(\d{3})(?=\d)/g, '$1 ')}` : phone;
}
