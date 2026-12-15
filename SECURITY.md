# Security policy

Passerelle sits in the middle of payment flows, so we take security reports seriously.

## Reporting a vulnerability

**Do not open a public issue.** Use GitHub's private reporting instead: go to the **Security** tab of this repository and click **Report a vulnerability**.

Please include the affected version or commit, the steps to reproduce, and the impact you expect. We aim to acknowledge reports within 3 working days and to agree on a disclosure date with you.

## Scope

In scope: the API server, the engine, webhook signing and verification, idempotency, the connectors.
Out of scope: the simulator dashboard (development only, never expose it to the internet) and the operators' own APIs.

## Good practices for deployers

- Generate a long random `PASSERELLE_API_KEY` and keep it on your servers, never in a mobile app.
- Always verify the `Passerelle-Signature` header of webhooks with the raw body.
- Never set `PASSERELLE_SIMULATOR=true` in production.
- Run Passerelle behind HTTPS.
