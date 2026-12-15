import 'payment.dart';

/// A country the sheet offers, with its calling code and the operators that work there.
class Country {
  const Country({
    required this.code,
    required this.callingCode,
    required this.nationalLength,
    required this.operators,
    required this.groups,
  });

  /// ISO 3166-1 alpha-2, e.g. "CM".
  final String code;
  final String callingCode;

  /// Digits of a national number, without the calling code.
  final int nationalLength;
  final List<Operator> operators;

  /// Spaces to show while typing, e.g. [1, 2, 2, 2, 2] for "6 70 00 00 00".
  final List<int> groups;

  static const cameroon = Country(
    code: 'CM',
    callingCode: '237',
    nationalLength: 9,
    operators: [Operator.mtnMomo, Operator.orangeMoney],
    groups: [1, 2, 2, 2, 2],
  );
  static const ivoryCoast = Country(
    code: 'CI',
    callingCode: '225',
    nationalLength: 10,
    operators: [Operator.orangeMoney, Operator.mtnMomo, Operator.wave, Operator.moovMoney],
    groups: [2, 2, 2, 2, 2],
  );
  static const senegal = Country(
    code: 'SN',
    callingCode: '221',
    nationalLength: 9,
    operators: [Operator.orangeMoney, Operator.wave],
    groups: [2, 3, 2, 2],
  );
  static const kenya = Country(
    code: 'KE',
    callingCode: '254',
    nationalLength: 9,
    operators: [Operator.mpesa, Operator.airtelMoney],
    groups: [3, 3, 3],
  );

  static const all = [cameroon, ivoryCoast, senegal, kenya];
}

abstract final class Phone {
  /// Keeps the digits a customer typed, dropping a leading 0 trunk prefix the operator does not want.
  static String digits(String input, Country country) {
    var d = input.replaceAll(RegExp(r'\D'), '');
    if (d.startsWith(country.callingCode) && d.length > country.nationalLength) {
      d = d.substring(country.callingCode.length);
    }
    if (country.code == 'KE' && d.length == 10 && d.startsWith('0')) d = d.substring(1);
    return d.length > country.nationalLength ? d.substring(0, country.nationalLength) : d;
  }

  static bool isComplete(String digits, Country country) => digits.length == country.nationalLength;

  /// "+237670000000".
  static String e164(String digits, Country country) => '+${country.callingCode}$digits';

  /// "6 70 00 00 00": the national number grouped the way people read it aloud.
  static String format(String digits, Country country) {
    final out = StringBuffer();
    var i = 0;
    for (final g in country.groups) {
      if (i >= digits.length) break;
      if (out.isNotEmpty) out.write(' ');
      final end = i + g < digits.length ? i + g : digits.length;
      out.write(digits.substring(i, end));
      i += g;
    }
    if (i < digits.length) out.write(digits.substring(i));
    return out.toString();
  }

  /// Guesses the operator where prefixes are fixed (Cameroon, Côte d'Ivoire), as the server does.
  static Operator? detectOperator(String digits, Country country) {
    if (country.code == 'CM' && digits.length >= 3) {
      final p2 = int.parse(digits.substring(0, 2));
      final p3 = int.parse(digits.substring(0, 3));
      if (p2 == 67 || (p3 >= 650 && p3 <= 654) || (p3 >= 680 && p3 <= 684)) return Operator.mtnMomo;
      if (p2 == 69 || (p3 >= 655 && p3 <= 659) || (p3 >= 685 && p3 <= 689)) return Operator.orangeMoney;
    }
    if (country.code == 'CI' && digits.length >= 2) {
      return switch (digits.substring(0, 2)) {
        '01' => Operator.moovMoney,
        '05' => Operator.mtnMomo,
        '07' => Operator.orangeMoney,
        _ => null,
      };
    }
    return null;
  }
}
