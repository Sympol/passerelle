import {
  type Checkout,
  COUNTRIES,
  darkColors,
  GENERIC_ERROR,
  lightColors,
  PasserelleTheme,
  type Payment,
  PaymentSheetScreen,
  type PaymentStatus,
  presentPaymentSheet,
  type SheetLocale,
  type SheetState,
} from '@nativia/passerelle-react-native';
import { StatusBar, StyleSheet, View } from 'react-native';

/**
 * Every step of the sheet, drawn by screenshots.sh on a real device screen. The same scenes as the
 * iOS and Flutter screenshots, so the SDKs can be compared side by side.
 */
interface Scene {
  state: SheetState;
  checkout?: Checkout;
  dark?: boolean;
  locale?: SheetLocale;
}

const akwa: Checkout = { amount: 15000, currency: 'XAF', merchant: 'Boutique Akwa', reference: 'CMD-1042' };
const four: Checkout = { ...akwa, operators: ['mtn_momo', 'orange_money', 'wave', 'mpesa'] };
const payment = (status: PaymentStatus, failureCode?: string): Payment => ({
  id: 'pay_01JF8Z3K',
  amount: 15000,
  currency: 'XAF',
  operator: 'mtn_momo',
  phone: '+237 6•• ••• •00',
  status,
  failureCode,
  reference: 'CMD-1042',
});

const SCENES: Record<string, Scene> = {
  choose: { state: { step: 'entering', operator: null, digits: '', error: null }, checkout: four },
  filled: { state: { step: 'entering', operator: 'mtn_momo', digits: '670000000', error: null } },
  waiting: { state: { step: 'waiting', payment: payment('pending'), secondsLeft: 237, offline: false } },
  unconfirmed: { state: { step: 'waiting', payment: payment('unconfirmed'), secondsLeft: 0, offline: false } },
  paid: { state: { step: 'done', payment: payment('succeeded') } },
  failed: { state: { step: 'done', payment: payment('failed', 'insufficient_funds') } },
  error: { state: { step: 'entering', operator: 'orange_money', digits: '690000000', error: GENERIC_ERROR } },
  dark: { state: { step: 'entering', operator: 'mpesa', digits: '', error: null }, checkout: four, dark: true },
  'english-kenya': {
    state: { step: 'entering', operator: 'mpesa', digits: '712345678', error: null },
    checkout: { amount: 150000, currency: 'KES', merchant: 'Duka la Mama', country: COUNTRIES.kenya },
    locale: 'en',
  },
};

export function Screenshot({ scene }: { scene: string }) {
  const { state, checkout = akwa, dark = false, locale = 'fr' } = SCENES[scene] ?? SCENES.choose;
  const colors = dark ? darkColors : lightColors;
  return (
    <PasserelleTheme colors={colors}>
      <StatusBar hidden />
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingTop: 34, backgroundColor: colors.bg }}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} />
        <PaymentSheetScreen state={presentPaymentSheet(state, checkout, locale)} onEvent={() => {}} />
      </View>
    </PasserelleTheme>
  );
}
