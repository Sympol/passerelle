# Wave connector

Status: **experimental**. Payments through the Wave **Checkout** API (Senegal, Côte d'Ivoire). The customer confirms in the Wave app.

## Flow

1. `POST /v1/payments` with `"operator": "wave"`.
2. The response has `next_action.url` (Wave's `wave_launch_url`): open it on the customer's phone, or show it as a QR code on desktop.
3. Passerelle follows the checkout session and sends the final webhook.

By default only the phone number of the request can pay (`restrict_payer_mobile`).

## Credentials

Wave Business accounts create API keys in the [Wave Business portal](https://business.wave.com), in the Developer section. Put the key in `WAVE_API_KEY`, and set `PASSERELLE_RETURN_URL` (and optionally `PASSERELLE_CANCEL_URL`) to the pages Wave sends the customer back to.

Wave has no public sandbox. Use the Passerelle simulator (`passerelle dev`) during development: simulated Wave payments get a fake checkout page at `next_action.url`, so you can build the exact same redirect flow offline.

## Known limits

- Status is obtained by polling; Wave webhooks are not used yet.
- Payouts (Wave Payout API) are on the roadmap.
- Tested with mocked responses based on Wave's documentation.
