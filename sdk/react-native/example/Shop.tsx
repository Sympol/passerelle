import {
  type Checkout,
  httpPaymentBackend,
  PasButton,
  PasCrossing,
  PasSpace,
  PasText,
  PaymentSheetModal,
  useColors,
} from '@nativia/passerelle-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';

/**
 * Pays against the simulator started with `npx @nativia/passerelle dev` on your computer.
 *
 * The Android emulator sees your computer at 10.0.2.2, the iOS simulator at localhost.
 * A real app sends createUrl to its own backend, which holds the secret key: here the simulator's
 * dev key stands in for that backend, which a real app must never do.
 */
const server = `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:8787`;
const backend = httpPaymentBackend({
  createUrl: `${server}/v1/payments`,
  passerelleUrl: server,
  headers: () => ({ Authorization: 'Bearer sk_test_passerelle' }),
});

const ORDER: Checkout = { amount: 15000, currency: 'XAF', merchant: 'Boutique Akwa', reference: 'CMD-1042' };

export function Shop() {
  const c = useColors();
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [last, setLast] = useState('Numbers ending in 0000 succeed, 0001 lack funds. See `passerelle scenarios`.');
  return (
    <View style={{ flex: 1, justifyContent: 'center', gap: PasSpace.s7, padding: PasSpace.s6, backgroundColor: c.bg }}>
      <View style={{ alignSelf: 'center' }}>
        <PasCrossing model={{ kind: 'status', state: 'joined', accessibilityLabel: 'Passerelle' }} />
      </View>
      <PasText model={{ kind: 'plain', text: last, tone: 'muted', align: 'center' }} />
      <PasButton model={{ kind: 'primary', label: 'Pay 15 000 FCFA' }} onPress={() => setCheckout(ORDER)} />
      <PaymentSheetModal
        checkout={checkout}
        backend={backend}
        onResult={(result) => {
          setCheckout(null);
          setLast(`${result.status} ${result.payment?.failureCode ?? result.payment?.id ?? ''}`);
        }}
      />
    </View>
  );
}
