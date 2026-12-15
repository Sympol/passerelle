import 'package:flutter/foundation.dart';

/// A phone number field with its calling code inside the well.
sealed class PhoneFieldUiModel {
  const PhoneFieldUiModel();

  const factory PhoneFieldUiModel.national({
    required String label,
    required String prefix,
    required String digits,
    required List<int> groups,
    required String accessibilityLabel,
    String? hint,
    String? error,
    bool enabled,
  }) = NationalPhoneFieldUiModel;
}

@immutable
final class NationalPhoneFieldUiModel extends PhoneFieldUiModel {
  const NationalPhoneFieldUiModel({
    required this.label,
    required this.prefix,
    required this.digits,
    required this.groups,
    required this.accessibilityLabel,
    this.hint,
    this.error,
    this.enabled = true,
  });

  final String label;

  /// "+237".
  final String prefix;

  /// The national number, digits only.
  final String digits;

  /// How to space the digits while typing: [1, 2, 2, 2, 2] shows "6 70 00 00 00".
  final List<int> groups;
  final String accessibilityLabel;
  final String? hint;

  /// Shown instead of the hint, in red, and the field nudges once.
  final String? error;
  final bool enabled;
}
