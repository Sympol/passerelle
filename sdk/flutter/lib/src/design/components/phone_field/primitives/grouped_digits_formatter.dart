import 'package:flutter/services.dart';

/// Keeps digits only and spaces them by [groups], the caret after the same digit.
class GroupedDigitsFormatter extends TextInputFormatter {
  GroupedDigitsFormatter(this.groups);

  final List<int> groups;

  static String group(String digits, List<int> groups) {
    final out = StringBuffer();
    var i = 0;
    for (final g in groups) {
      if (i >= digits.length) break;
      if (out.isNotEmpty) out.write(' ');
      out.write(digits.substring(i, i + g < digits.length ? i + g : digits.length));
      i += g;
    }
    if (i < digits.length) out.write(digits.substring(i));
    return out.toString();
  }

  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    final digits = newValue.text.replaceAll(RegExp(r'\D'), '');
    final formatted = group(digits, groups);
    final cursor = newValue.selection.baseOffset.clamp(0, newValue.text.length);
    final before = newValue.text.substring(0, cursor).replaceAll(RegExp(r'\D'), '').length;
    var pos = 0;
    var seen = 0;
    while (pos < formatted.length && seen < before) {
      if (formatted[pos] != ' ') seen++;
      pos++;
    }
    return TextEditingValue(
      text: formatted,
      selection: TextSelection.collapsed(offset: pos),
    );
  }
}
