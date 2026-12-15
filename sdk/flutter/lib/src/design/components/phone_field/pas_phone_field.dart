import 'package:flutter/widgets.dart';

import 'models/phone_field_ui_model.dart';
import 'variants/phone_field_national.dart';

/// A phone number field: the calling code inside the well, the digits grouped as people read them.
/// [onValueChange] receives the digits only.
class PasPhoneField extends StatelessWidget {
  const PasPhoneField(this.model, {super.key, required this.onValueChange, this.onSubmit = _none});

  final PhoneFieldUiModel model;
  final ValueChanged<String> onValueChange;
  final VoidCallback onSubmit;

  static void _none() {}

  @override
  Widget build(BuildContext context) => switch (model) {
    NationalPhoneFieldUiModel m => PhoneFieldNational(m, onValueChange: onValueChange, onSubmit: onSubmit),
  };
}
