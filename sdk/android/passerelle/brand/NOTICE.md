# Operator logos — not covered by the Apache License

The files in this folder and in `src/brand/res/` are trademarks of their owners.
They are **not** part of Passerelle's Apache 2.0 licence and are shipped only so that
customers can recognise the payment method they choose (nominative use).

| File | Owner | Source |
| --- | --- | --- |
| `mtn.svg` | MTN Group | Wikimedia Commons, `File:MTN 2022 logo.svg` |
| `orange.svg` | Orange SA | Wikimedia Commons, `File:Orange logo.svg` |
| `mpesa.svg` | Safaricom PLC / Vodacom Group | Wikimedia Commons, `File:M-PESA LOGO-01.svg` |
| `wave.png` | Wave Mobile Money | wave.com (site icon) |
| `airtel.svg` | Bharti Airtel | Simple Icons (`airtel`) |
| `moov.png` | Moov Africa (Maroc Telecom group) | moov-africa.ci (site icon) |

The tiles in `src/brand/res/drawable-nodpi/` are these logos placed on each brand's own
colour, unmodified. Use them only to show the payment method, follow each owner's brand
guidelines, and do not suggest that the owner endorses your product.

To hide them, provide your own `LocalOperatorLogo` (see the README), for example
`CompositionLocalProvider(LocalOperatorLogo provides null)` to fall back to neutral marks.
