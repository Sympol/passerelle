# Passerelle for React Native

A ready made mobile money payment sheet for React Native: operator choice with the operators' own logos, phone number with country prefix, a waiting screen while the customer confirms on their phone, success and failure screens. French and English, light and dark, built from the same design system as the rest of [Passerelle](https://github.com/nativia-co/passerelle) and drawn the same as the Android, iOS and Flutter SDKs.

![The payment sheet on React Native: operator choice, waiting, paid, dark theme](https://raw.githubusercontent.com/nativia-co/passerelle/main/.github/assets/react-native-sheet.png)

> **Status: preview.** The API can still change before 1.0. Feedback is welcome on [issue #11](https://github.com/nativia-co/passerelle/issues/11).

## Install

Not on npm yet. Until then, build the package from this repository and add the file it writes to your app:

```bash
cd sdk/react-native
npm install && npm run build && npm pack
cd ~/my-app
npm install ~/passerelle/sdk/react-native/nativia-passerelle-react-native-0.2.0.tgz react-native-safe-area-context
```

React Native 0.76 or newer (tested with 0.88), with or without Expo. TypeScript and JavaScript only: no native code to link, apart from `react-native-safe-area-context`, which most apps already have.

### Fonts

The sheet is set in Lexend and Martian Mono, shipped with the package. With Expo, load them before the first screen:

```tsx
import { passerelleFonts } from '@nativia/passerelle-react-native/fonts';
import { useFonts } from 'expo-font';

const [ready] = useFonts(passerelleFonts);
```

Without Expo, name the folder in `react-native.config.js`, then run `npx react-native-asset` and build the app again:

```js
module.exports = { assets: ['./node_modules/@nativia/passerelle-react-native/fonts'] };
```

## How it works

The app never holds the Passerelle secret key.

1. The sheet sends `{"amount", "currency", "phone", "operator", "reference"}` to **your** backend.
2. Your backend checks the order, calls `POST /v1/payments` with its secret key and an `Idempotency-Key`, and returns the payment JSON unchanged.
3. The sheet follows the payment through `GET /v1/checkout/{id}`, the public view Passerelle serves without a key (amount, status, masked number). It polls every second, then backs off to every five, and survives short network drops.

No PIN is ever typed in the app: the customer confirms in the operator's own prompt or app.

## Use it

```tsx
import { type Checkout, httpPaymentBackend, PaymentSheetModal } from '@nativia/passerelle-react-native';

const backend = httpPaymentBackend({
  createUrl: 'https://api.myshop.cm/payments', // your endpoint
  passerelleUrl: 'https://pay.myshop.cm',      // your Passerelle server
  headers: async () => ({ Authorization: `Bearer ${await session.token()}` }),
});

function Cart() {
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  return (
    <>
      <Button
        title="Pay"
        onPress={() => setCheckout({ amount: 15000, currency: 'XAF', merchant: 'Boutique Akwa', reference: 'CMD-1042' })}
      />
      <PaymentSheetModal
        checkout={checkout}
        backend={backend}
        onResult={(result) => {
          setCheckout(null);
          if (result.status === 'succeeded') showReceipt(result.payment);
        }}
      />
    </>
  );
}
```

Confirm the order on your server from the signed webhook, not from the result: the result tells the app what to show, the webhook tells your backend what happened.

- `checkout.country` picks the phone format and the default operators (`COUNTRIES.cameroon`, `ivoryCoast`, `senegal`, `kenya`). Pass `operators` to choose them yourself.
- `<PaymentSheet controller={...} onResult={...} />` is the bare content, to place in your own screen or sheet.
- Implement `PaymentBackend` to use your own API client instead of `httpPaymentBackend`.
- The text follows the device's language: French for `fr`, English otherwise. Pass `locale` to choose it.
- The colours follow the system's light or dark theme. Pass `colors={lightColors}` or `darkColors` to choose them.

## Architecture

The SDK follows the [three-layer UI architecture](https://github.com/gabriel-TheCode/ElectronDS/blob/main/docs/ARCHITECTURE.md):

- **Design system** (`src/design`): ten public components, `PasText`, `PasAmount`, `PasButton`, `PasLabel`, `PasPhoneField`, `PasOperatorChoice`, `PasOperatorMark`, `PasCrossing`, `PasBadge` and `PasSummary`, each driven by one `model` (a discriminated union) and reporting what the user does through `on…` callbacks. Their variants and primitives stay private to the package. Colours, spacing, type, shapes and motion come from tokens generated from `packages/tokens`, the same source as the website.
- **Payment sheet feature** (`src/feature/paymentSheet`): `PaymentSheetController` holds the logic, `presentPaymentSheet` turns its state into finished text (`PaymentSheetUiState`), a mapper turns that into component UI models, `PaymentSheetScreen` lays it out without state, and `PaymentSheet` (the route) connects them.
- **Text** comes from `design/content/payment-sheet.*.arb` at the repository root, shared with Android, iOS and Flutter.

You can build your own checkout screen from the same components:

```tsx
<PasButton model={{ kind: 'primary', label: 'Payer 15 000 FCFA' }} onPress={pay} />
<PasCrossing model={{ kind: 'status', state: 'joined', accessibilityLabel: 'Paiement reçu' }} />
```

## Operator logos

The sheet shows each operator's own logo so customers recognise their payment method. These logos are trademarks of their owners and are **not** covered by the Apache licence: they live apart in `assets/brand/` with [a notice](brand/NOTICE.md). Pass `marks="neutral"` to use Passerelle's neutral marks instead.

## Try it with the simulator

```bash
npx @nativia/passerelle dev        # on your computer
cd sdk/react-native
npm install && npm run build
cd example
npm install
npm run ios                        # or: npm run android
```

The example pays against the simulator (`10.0.2.2:8787` on the Android emulator, `localhost:8787` on the iOS simulator). It uses the simulator's dev key in place of a backend, which a real app must never do. Phone numbers ending in `0000` succeed, `0001` lack funds: `npx @nativia/passerelle scenarios` lists them all.

## Develop

```bash
npm test                # build, then logic and render tests
./screenshots.sh        # rewrite screenshots/ from a booted iOS simulator (390 × 844 points)
```

Tokens, text and the operator list are generated: change `packages/tokens/tokens/*.json` and run `node packages/tokens/scripts/build-native.mjs`, or change `design/` and run `node tools/codegen/generate.mjs`, both from the repository root.

Fonts: Lexend and Martian Mono, under the SIL Open Font License (see [licenses](licenses)).
