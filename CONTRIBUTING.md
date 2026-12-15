# Contributing to Passerelle

Thank you for helping make mobile money easy to integrate for every developer. Issues, discussions and pull requests are welcome **in English or in French**.

## Ways to help

- **Write a connector** for an operator and country you know: see [docs/writing-a-connector.md](docs/writing-a-connector.md). This is the most valuable contribution.
- **Test against a real sandbox** and report what differs from the docs.
- **Add a simulator scenario** you met in production (a strange error, a slow network).
- **Add phone prefixes** for your country in `src/core/phone.ts`, with a source.
- **Improve the docs** or translate them.
- **Pick an issue** labeled `good first issue` or `help wanted`.

## Development

Requirements: Node.js 20 or newer. No operator account is needed.

```bash
git clone https://github.com/nativia-co/passerelle.git
cd passerelle
npm install
npm test        # build + all tests
npm run dev     # simulator and dashboard on http://localhost:8787
```

Project layout:

```
src/core/          engine, types, idempotency store, webhooks, signatures
src/simulator/     fake operators and test scenarios
src/connectors/    one folder per real operator
src/server/        HTTP API and dev dashboard
src/cli/           the `passerelle` command
spec/openapi.yaml  the Open Mobile Money API contract
test/              node:test suites
```

## Pull requests

1. Open an issue first for large changes, so we agree on the approach.
2. Keep pull requests focused: one connector or one fix at a time.
3. Add tests. Connectors are tested with a mocked `fetch`, never with real credentials.
4. Run `npm test` before pushing. CI runs it on Node 20 and 22.
5. Never commit API keys, tokens or real customer phone numbers. Use the simulator numbers.
6. Explain in the description what you tested and against which sandbox.

## Rules for payment code

- Passerelle never holds funds and never stores PINs.
- A retried request must never create a second debit: use deterministic references.
- Map every operator error to a normalized `FailureCode`; keep the raw message in `failure_message`.
- Errors that may succeed on retry (5xx, 429, network) are `retryable`; the rest are not.

## Code of conduct

By participating you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing, you agree that your contributions are licensed under the [Apache 2.0 license](LICENSE).
