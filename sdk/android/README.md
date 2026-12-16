# Passerelle for Android

A Kotlin SDK and a ready made Jetpack Compose payment sheet for mobile money: operator choice, phone number with country prefix, waiting screen while the customer confirms on their phone, success and failure screens. French and English, light and dark, built from the same design system as the rest of Passerelle.

![The payment sheet: operator choice, waiting, paid, dark theme](../../.github/assets/android-sheet.png)

> **Status: preview.** The API can still change before 1.0. Feedback is welcome on [issue #10](https://github.com/nativia-co/passerelle/issues/10).

## Install

The library is on [Maven Central](https://central.sonatype.com/artifact/co.nativia/passerelle-android):

```kotlin
dependencies {
    implementation("co.nativia:passerelle-android:0.4.0")
}
```

## Requirements

- Android 7.0 (API 24) or newer. Compose itself requires API 24 since 2025.
- Jetpack Compose (BOM 2026.12 or newer), Kotlin 2.5, AGP 9.5.

## How it works

The app never holds the Passerelle secret key.

1. The sheet sends `{"amount", "currency", "phone", "operator", "reference"}` to **your** backend.
2. Your backend checks the order, calls `POST /v1/payments` with its secret key and an `Idempotency-Key`, and returns the payment JSON unchanged.
3. The sheet follows the payment through `GET /v1/checkout/{id}`, the public view Passerelle serves without a key (amount, status, masked number). It polls every second, then backs off to every five, and survives short network drops.

No PIN is ever typed in the app: the customer confirms in the operator's own prompt or app.

## Use it

```kotlin
val backend = HttpPaymentBackend(
    createUrl = "https://api.myshop.cm/payments",        // your endpoint
    passerelleUrl = "https://pay.myshop.cm",             // your Passerelle server
    headers = { mapOf("Authorization" to "Bearer ${session.token}") },
)

if (paying) {
    PaymentSheetDialog(
        checkout = Checkout(amount = 15000, currency = "XAF", merchant = "Boutique Akwa", reference = "CMD-1042"),
        backend = backend,
        onResult = { result ->
            paying = false
            when (result) {
                is PaymentResult.Succeeded -> showReceipt(result.payment)
                is PaymentResult.Failed -> showError(result.payment.failureCode)
                is PaymentResult.Expired, is PaymentResult.Cancelled -> Unit
            }
        },
    )
}
```

Confirm the order on your server from the signed webhook, not from `onResult`: the result tells the app what to show, the webhook tells your backend what happened.

- `Checkout.country` picks the phone format and the default operators (Cameroon, Côte d'Ivoire, Senegal, Kenya). Pass `operators` to choose them yourself.
- `PaymentSheet(controller, onResult)` is the bare content, to place in your own screen or sheet.
- Implement `PaymentBackend` to use your own API client instead of `HttpPaymentBackend`.

## Operator logos

The sheet shows each operator's own logo so customers recognise their payment method. These logos are trademarks of their owners and are **not** covered by the Apache licence: they live apart in `passerelle/src/brand/` with [a notice](passerelle/brand/NOTICE.md). To use Passerelle's neutral marks instead:

```kotlin
CompositionLocalProvider(LocalOperatorLogo provides null) { PaymentSheet(controller, onResult) }
```

## Try it with the simulator

```bash
npx @nativia/passerelle dev          # on your computer
cd sdk/android && ./gradlew :sample:installDebug
```

The sample app pays against the simulator at `10.0.2.2:8787` (the emulator's view of your computer). It uses the simulator's dev key in place of a backend, which a real app must never do.

## Develop

```bash
./gradlew :passerelle:testDebugUnitTest                                # logic and screenshot tests
./gradlew :passerelle:testDebugUnitTest -Proborazzi.test.record=true   # rewrite the screenshots
```

Screenshots are rendered with Robolectric and Roborazzi into `passerelle/screenshots/`. CI uploads them on every change.

Fonts: Lexend and Martian Mono, under the SIL Open Font License (see [licenses](licenses)).
