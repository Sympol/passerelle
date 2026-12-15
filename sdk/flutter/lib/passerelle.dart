/// Mobile money payment sheet for Flutter, backed by the open source Passerelle server.
///
/// Built on the three-layer UI architecture: public `Pas…` components driven by sealed UI
/// models (internal variants and primitives), and the payment sheet as a feature on top
/// (controller, presenter, screen and route).
library;

// Payments.
export 'src/backend.dart';
export 'src/money.dart';
export 'src/payment.dart';
export 'src/phone.dart';

// The payment sheet feature.
export 'src/feature/payment_sheet/presentation/payment_sheet_controller.dart';
export 'src/feature/payment_sheet/presentation/payment_sheet_presenter.dart' show presentPaymentSheet;
export 'src/feature/payment_sheet/presentation/payment_sheet_ui_state.dart';
export 'src/feature/payment_sheet/ui/mapper/payment_sheet_component_mapper.dart' show PasserelleOperatorMarks;
export 'src/feature/payment_sheet/ui/payment_sheet_route.dart';
export 'src/feature/payment_sheet/ui/payment_sheet_screen.dart';
export 'src/l10n/passerelle_localizations.dart';

// The design system: components and their UI models, theme, tokens, layout.
export 'src/design/components/amount/models/amount_ui_model.dart';
export 'src/design/components/amount/pas_amount.dart';
export 'src/design/components/badge/models/badge_ui_model.dart';
export 'src/design/components/badge/pas_badge.dart';
export 'src/design/components/button/models/button_ui_model.dart';
export 'src/design/components/button/pas_button.dart';
export 'src/design/components/crossing/models/crossing_ui_model.dart';
export 'src/design/components/crossing/pas_crossing.dart';
export 'src/design/components/label/models/label_ui_model.dart';
export 'src/design/components/label/pas_label.dart';
export 'src/design/components/operator_choice/models/operator_choice_ui_model.dart';
export 'src/design/components/operator_choice/pas_operator_choice.dart';
export 'src/design/components/operator_mark/models/operator_mark_ui_model.dart';
export 'src/design/components/operator_mark/pas_operator_mark.dart';
export 'src/design/components/phone_field/models/phone_field_ui_model.dart';
export 'src/design/components/phone_field/pas_phone_field.dart';
export 'src/design/components/summary/models/summary_ui_model.dart';
export 'src/design/components/summary/pas_summary.dart';
export 'src/design/components/text/models/text_ui_model.dart';
export 'src/design/components/text/pas_text.dart';
export 'src/design/foundation/pas_theme.dart' show PasserelleTheme;
export 'src/design/layout/pas_sheet.dart';
export 'src/design/tokens/pas_tokens.g.dart' show PasserelleColors, PasSpace;
