import { useEffect, useState, useSyncExternalStore } from 'react';
import { Linking, NativeModules } from 'react-native';
import type { PaymentBackend } from '../../../backend.js';
import { PasserelleTheme } from '../../../design/foundation/theme.js';
import { PasSheetModal } from '../../../design/layout/PasSheet.js';
import type { PasserelleColors } from '../../../design/tokens/tokens.generated.js';
import type { Payment, PaymentResult } from '../../../payment.js';
import { STRINGS } from '../../../strings.generated.js';
import { type Checkout, operatorsOf, PaymentSheetController } from '../presentation/paymentSheetController.js';
import { presentPaymentSheet, type SheetLocale } from '../presentation/paymentSheetPresenter.js';
import type { PaymentSheetEvent } from '../presentation/paymentSheetUiState.js';
import type { OperatorMarks } from './paymentSheetComponentMapper.js';
import { PaymentSheetScreen } from './PaymentSheetScreen.js';

/** The device's language: French for `fr`, English otherwise. */
function deviceLocale(): SheetLocale {
  // On iOS, Intl answers with the languages the app declares, so "en" on a phone set to French.
  // This is what `Settings` reads, which React Native for the web does not have.
  const phone = NativeModules.SettingsManager?.getConstants?.().settings?.AppleLanguages?.[0];
  return String(phone ?? Intl.DateTimeFormat().resolvedOptions().locale).startsWith('fr') ? 'fr' : 'en';
}

/** How the sheet ends when it closes now: by the payment's outcome, or cancelled before it. */
export function resultOf(payment: Payment | null): PaymentResult {
  const status = payment?.status;
  if (payment && (status === 'succeeded' || status === 'failed' || status === 'expired')) return { status, payment };
  return { status: 'cancelled', payment };
}

interface SheetOptions {
  /** Opens the operator's page or app (Wave, Orange Money). `Linking.openURL` by default. */
  onOpenUrl?: (url: string) => void;
  /** The operators' own logos by default, or Passerelle's neutral marks. */
  marks?: OperatorMarks;
  /** The device's language by default: French for `fr`, English otherwise. */
  locale?: SheetLocale;
}

export interface PaymentSheetProps extends SheetOptions {
  controller: PaymentSheetController;
  onResult: (result: PaymentResult) => void;
  bottomInset?: number;
}

/**
 * The payment sheet bound to a {@link PaymentSheetController}: it follows the controller and turns
 * what the customer does into controller calls and a {@link PaymentResult}. Place it yourself, or
 * use {@link PaymentSheetModal}.
 */
export function PaymentSheet({ controller, onResult, onOpenUrl = (url) => Linking.openURL(url), marks, locale, bottomInset }: PaymentSheetProps) {
  const [device] = useState(deviceLocale);
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);

  function onEvent(event: PaymentSheetEvent) {
    switch (event.type) {
      case 'operatorSelected': {
        const operator = operatorsOf(controller.checkout)[event.index];
        if (operator) controller.selectOperator(operator);
        break;
      }
      case 'numberChanged':
        controller.typeNumber(event.digits);
        break;
      case 'payClicked':
        controller.pay();
        break;
      case 'openOperatorClicked': {
        const url = controller.payment?.redirectUrl;
        if (url) onOpenUrl(url);
        break;
      }
      case 'checkAgainClicked':
        controller.refreshNow();
        break;
      case 'retryClicked':
        controller.retry();
        break;
      case 'closeClicked':
        controller.stop();
        onResult(resultOf(controller.payment));
        break;
    }
  }

  return <PaymentSheetScreen state={presentPaymentSheet(state, controller.checkout, locale ?? device)} onEvent={onEvent} marks={marks} bottomInset={bottomInset} />;
}

export interface PaymentSheetModalProps extends SheetOptions {
  /** What to pay. The sheet opens when it is set and closes when it is null. */
  checkout: Checkout | null;
  backend: PaymentBackend;
  /** The customer is done: set `checkout` back to null here. */
  onResult: (result: PaymentResult) => void;
  /** The system's light or dark theme by default. */
  colors?: PasserelleColors;
}

/**
 * Shows the payment sheet over your screen while `checkout` is set.
 *
 * Confirm the order on your server from the signed webhook, not from `onResult`: the result tells
 * the app what to show, the webhook tells your backend what happened.
 */
export function PaymentSheetModal({ checkout, backend, onResult, colors, ...options }: PaymentSheetModalProps) {
  const [device] = useState(deviceLocale);
  const open = checkout !== null;
  const [wasOpen, setWasOpen] = useState(false);
  const [controller, setController] = useState<PaymentSheetController | null>(null);
  if (open !== wasOpen) {
    // One controller per opening: a new `checkout` object on a later render does not restart the sheet.
    setWasOpen(open);
    if (checkout) setController(new PaymentSheetController({ checkout, backend }));
  }
  useEffect(() => {
    if (!open) controller?.stop();
    return () => controller?.stop();
  }, [open, controller]);

  const dismiss = () => {
    if (!open || !controller) return;
    controller.stop();
    onResult(resultOf(controller.payment));
  };
  return (
    <PasserelleTheme colors={colors}>
      <PasSheetModal visible={open} onDismiss={dismiss} dismissLabel={STRINGS[options.locale ?? device].cancel}>
        {(bottomInset) => controller && <PaymentSheet controller={controller} onResult={onResult} bottomInset={bottomInset} {...options} />}
      </PasSheetModal>
    </PasserelleTheme>
  );
}
