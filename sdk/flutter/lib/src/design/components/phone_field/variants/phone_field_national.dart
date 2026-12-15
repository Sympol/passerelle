import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';
import '../../label/models/label_ui_model.dart';
import '../../label/pas_label.dart';
import '../../text/models/text_ui_model.dart';
import '../../text/pas_text.dart';
import '../models/phone_field_ui_model.dart';
import '../primitives/grouped_digits_formatter.dart';
import '../primitives/well_primitive.dart';
import 'phone_field_styling.dart';

class PhoneFieldNational extends StatefulWidget {
  const PhoneFieldNational(this.model, {super.key, required this.onValueChange, required this.onSubmit});

  final NationalPhoneFieldUiModel model;
  final ValueChanged<String> onValueChange;
  final VoidCallback onSubmit;

  @override
  State<PhoneFieldNational> createState() => _PhoneFieldNationalState();
}

class _PhoneFieldNationalState extends State<PhoneFieldNational> {
  late final _text = TextEditingController(
    text: GroupedDigitsFormatter.group(widget.model.digits, widget.model.groups),
  );
  final _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    _focus.addListener(() => setState(() {}));
  }

  @override
  void didUpdateWidget(PhoneFieldNational old) {
    super.didUpdateWidget(old);
    // The owner may change the number (normalised, cleared, restored): follow it.
    if (_text.text.replaceAll(' ', '') != widget.model.digits) {
      final f = GroupedDigitsFormatter.group(widget.model.digits, widget.model.groups);
      _text.value = TextEditingValue(
        text: f,
        selection: TextSelection.collapsed(offset: f.length),
      );
    }
  }

  @override
  void dispose() {
    _text.dispose();
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final m = widget.model;
    final c = PasserelleTheme.colorsOf(context);
    final state = m.error != null
        ? PasFieldState.error
        : (_focus.hasFocus ? PasFieldState.focused : PasFieldState.idle);
    final well = wellColors(state, c);
    final note = m.error ?? m.hint;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        PasLabel(LabelUiModel.field(m.label, state: state)),
        WellPrimitive(
          background: well.background,
          ring: well.ring,
          ringWidth: well.ringWidth,
          radius: PasShapes.input,
          minHeight: PasSize.control,
          padding: const EdgeInsets.symmetric(horizontal: PasSpace.s6),
          duration: PasDuration.fast,
          curve: PasEasing.out,
          nudge: m.error != null,
          nudgeDistance: PasSize.nudge,
          nudgeDuration: PasDuration.stepIn,
          child: Row(
            children: [
              AnimatedDefaultTextStyle(
                duration: PasDuration.fast,
                style: PasTypography.field.copyWith(
                  color: _focus.hasFocus || m.digits.isNotEmpty ? c.text : c.textMuted,
                ),
                child: Text(m.prefix),
              ),
              const SizedBox(width: PasSpace.s4),
              Expanded(
                child: Semantics(
                  label: m.accessibilityLabel,
                  child: EditableText(
                    controller: _text,
                    focusNode: _focus,
                    readOnly: !m.enabled,
                    style: PasTypography.field.copyWith(color: c.text),
                    cursorColor: c.focus,
                    backgroundCursorColor: c.textMuted,
                    selectionColor: c.focusHalo,
                    keyboardType: TextInputType.phone,
                    textInputAction: TextInputAction.done,
                    autofillHints: const [AutofillHints.telephoneNumberNational],
                    inputFormatters: [GroupedDigitsFormatter(m.groups)],
                    onChanged: (text) => widget.onValueChange(text.replaceAll(' ', '')),
                    onSubmitted: (_) => widget.onSubmit(),
                  ),
                ),
              ),
            ],
          ),
        ),
        if (note != null)
          Padding(
            padding: const EdgeInsets.only(top: PasSpace.s4),
            child: m.error != null
                ? PasText(
                    TextUiModel.plain(m.error!, style: PasTextStyle.caption, tone: PasTextTone.danger, emphasis: true),
                  )
                : PasText(TextUiModel.plain(note, style: PasTextStyle.caption, tone: PasTextTone.muted)),
          ),
      ],
    );
  }
}
