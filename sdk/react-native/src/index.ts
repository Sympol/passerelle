/**
 * Mobile money payment sheet for React Native, backed by the open source Passerelle server.
 *
 * Built on the three-layer UI architecture: public `Pas…` components driven by discriminated UI
 * models (internal variants and primitives), and the payment sheet as a feature on top
 * (controller, presenter, screen and route).
 */

// Payments.
export * from './backend.js';
export { currencyLabel, formatAmount, minorUnits } from './money.js';
export * from './payment.js';
export * from './phone.js';

// The payment sheet feature.
export { type Checkout, GENERIC_ERROR, PaymentSheetController, type PaymentSheetControllerOptions, type SheetState } from './feature/paymentSheet/presentation/paymentSheetController.js';
export { presentPaymentSheet, type SheetLocale } from './feature/paymentSheet/presentation/paymentSheetPresenter.js';
export type * from './feature/paymentSheet/presentation/paymentSheetUiState.js';
export { PaymentSheet, PaymentSheetModal, type PaymentSheetModalProps, type PaymentSheetProps } from './feature/paymentSheet/ui/PaymentSheet.js';
export type { OperatorMarks } from './feature/paymentSheet/ui/paymentSheetComponentMapper.js';
export { PaymentSheetScreen, type PaymentSheetScreenProps } from './feature/paymentSheet/ui/PaymentSheetScreen.js';

// The design system: components and their UI models, theme, tokens, layout.
export type { AmountUiModel } from './design/components/amount/models/amountUiModel.js';
export { PasAmount } from './design/components/amount/PasAmount.js';
export type { BadgeUiModel, PasBadgeTone } from './design/components/badge/models/badgeUiModel.js';
export { PasBadge } from './design/components/badge/PasBadge.js';
export type { ButtonUiModel } from './design/components/button/models/buttonUiModel.js';
export { PasButton } from './design/components/button/PasButton.js';
export type { CrossingUiModel, PasCrossingState } from './design/components/crossing/models/crossingUiModel.js';
export { PasCrossing } from './design/components/crossing/PasCrossing.js';
export type { LabelUiModel, PasFieldState } from './design/components/label/models/labelUiModel.js';
export { PasLabel } from './design/components/label/PasLabel.js';
export type { OperatorChoiceUiModel, OperatorOptionUiModel } from './design/components/operatorChoice/models/operatorChoiceUiModel.js';
export { PasOperatorChoice } from './design/components/operatorChoice/PasOperatorChoice.js';
export type { OperatorMarkUiModel, PasOperatorBrand } from './design/components/operatorMark/models/operatorMarkUiModel.js';
export { PasOperatorMark } from './design/components/operatorMark/PasOperatorMark.js';
export type { PhoneFieldUiModel } from './design/components/phoneField/models/phoneFieldUiModel.js';
export { PasPhoneField } from './design/components/phoneField/PasPhoneField.js';
export type { SummaryRowUiModel, SummaryUiModel } from './design/components/summary/models/summaryUiModel.js';
export { PasSummary } from './design/components/summary/PasSummary.js';
export type { PasTextStyle, PasTextTone, TextUiModel } from './design/components/text/models/textUiModel.js';
export { PasText } from './design/components/text/PasText.js';
export { PasserelleTheme, useColors } from './design/foundation/theme.js';
export { PasSheet, PasSheetModal, type PasSheetModalProps } from './design/layout/PasSheet.js';
export { darkColors, lightColors, type PasserelleColors, PasSpace } from './design/tokens/tokens.generated.js';
