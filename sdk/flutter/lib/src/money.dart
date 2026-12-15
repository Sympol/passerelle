/// Minor units per currency (ISO 4217), for the currencies mobile money uses. Others: 2.
const _minorUnits = {
  'XAF': 0, 'XOF': 0, 'UGX': 0, 'RWF': 0, 'GNF': 0, 'BIF': 0, 'KMF': 0, 'DJF': 0, //
  'KES': 2, 'TZS': 2, 'GHS': 2, 'NGN': 2, 'ZMW': 2, 'CDF': 2, 'MWK': 2, 'ETB': 2, //
  'MZN': 2, 'EGP': 2, 'MAD': 2, 'USD': 2, 'EUR': 2,
};

abstract final class Money {
  static int minorUnits(String currency) => _minorUnits[currency.toUpperCase()] ?? 2;

  /// The symbol a customer expects: FCFA for XAF and XOF, the ISO code otherwise.
  static String currencyLabel(String currency) {
    final c = currency.toUpperCase();
    return c == 'XAF' || c == 'XOF' ? 'FCFA' : c;
  }

  /// "15 000" for 15000 XAF, "1 500,00" for 150000 KES in French, "1,500.00" in English.
  /// Groups use a narrow no-break space in French so the amount never wraps.
  static String formatAmount(int amount, String currency, {required bool french}) {
    final units = minorUnits(currency);
    final negative = amount < 0;
    final abs = amount.abs();
    var divisor = 1;
    for (var i = 0; i < units; i++) {
      divisor *= 10;
    }
    final whole = (abs ~/ divisor).toString();
    final fraction = abs % divisor;
    final group = french ? ' ' : ',';
    final buf = StringBuffer();
    for (var i = 0; i < whole.length; i++) {
      if (i > 0 && (whole.length - i) % 3 == 0) buf.write(group);
      buf.write(whole[i]);
    }
    final sign = negative ? '-' : '';
    if (units == 0) return '$sign$buf';
    return '$sign$buf${french ? ',' : '.'}${fraction.toString().padLeft(units, '0')}';
  }
}
