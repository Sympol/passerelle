# Écrire un connecteur

[English](../writing-a-connector.md)

Un connecteur traduit l'API Open Mobile Money en API d'un opérateur. Le moteur s'occupe de tout le reste : validation, idempotence, nouvelles tentatives, interrogation du statut, expiration et webhooks.

Vous vous connectez par un agrégateur (un compte qui atteint plusieurs opérateurs, comme Flutterwave) ? Lisez cette page, puis [écrire un connecteur agrégateur](../connectors/writing-an-aggregator-connector.md).

## Le contrat

Implémentez `Connector` depuis `packages/connector-sdk` et enregistrez-le dans `packages/connectors/src/registry.ts`. Le contrat complet est dans la [spec du SDK connecteur](../../design/connector-sdk-spec.md) ; les règles qui comptent :

- **N'inventez jamais un statut.** Si vous ne savez pas ce qui s'est passé, retournez `pending` et laissez le moteur interroger de nouveau. Un faux `failed` ou `succeeded` est pire qu'une réponse lente.
- **Honorez la référence.** `providerRef` est votre clé d'idempotence : transmettez-la à l'opérateur et vérifiez avant de débiter de nouveau.
- **Mappez, ne faites pas fuiter.** Convertissez les codes d'erreur de l'opérateur en `failureCode` normalisé ; ne retournez jamais les charges utiles brutes de l'opérateur à l'appelant.
- **Respectez les délais.** Chaque appel reçoit un `AbortSignal` ; transmettez-le à `fetch`.

```ts
export const acme: Connector = {
  id: "acme",
  displayName: "Acme Money",
  capabilities: { collections: true, payouts: false, balance: false },
  async collect(input, ctx) {
    // 1. appeler l'API de collecte de l'opérateur avec input.providerRef
    // 2. mapper la réponse : { status, providerTransactionId?, failureCode? }
  },
  async getStatus(input, ctx) { /* interroger l'opérateur, mapper le statut */ },
  async parseWebhook(input, ctx) { /* vérifier la signature, mapper l'événement */ },
};
```

## Capacités

Déclarez exactement ce que vous supportez. Le moteur refuse les opérations que vous ne déclarez pas, et `/v1/capabilities` les annonce aux appelants. Ne déclarez pas les versements tant qu'ils ne fonctionnent pas de bout en bout.

## Tests

Chaque connecteur est livré avec des tests contre un faux serveur HTTP qui imite l'opérateur (`packages/connectors/src/<id>.test.ts`). Couvrez : le chemin heureux, un échec de l'opérateur, un délai d'attente et une vérification de signature de webhook. La [suite de conformité](../../design/connector-conformance-suite.md) s'exécute en CI pour chaque connecteur enregistré.

## Avant d'ouvrir une pull request

Lisez [CONTRIBUTING.md](../../CONTRIBUTING.md), exécutez `npm run verify` et incluez dans la description de la PR la documentation de l'opérateur à partir de laquelle vous avez travaillé. Les connecteurs sont relus par rapport à la spec, pas par rapport à ce que fait l'opérateur — si la documentation de l'opérateur contredit la spec, signalez-le dans la PR.
