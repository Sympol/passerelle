# Écrire un connecteur

[English](../writing-a-connector.md)

Un connecteur traduit l'API Open Mobile Money en API d'un opérateur. Le moteur s'occupe de tout le reste : validation, idempotence, nouvelles tentatives, interrogation du statut, expiration et webhooks.

Vous vous connectez par un agrégateur (un compte qui atteint plusieurs opérateurs, comme Flutterwave) ? Lisez cette page, puis [écrire un connecteur agrégateur](../connectors/writing-an-aggregator-connector.md).

## 1. Implémenter l'interface

Créez `packages/connectors/src/<operator>/index.ts` :

```ts
import type { Connector, ConnectorRequest, ConnectorResult } from '@nativia/passerelle-core';
import { ConnectorError, toMajorString } from '@nativia/passerelle-core';

export class WaveConnector implements Connector {
  readonly operator = 'wave' as const;
  readonly name = 'Wave (Senegal)';
  readonly livemode = true;
  readonly currencies = ['XOF'] as const;
  readonly supportsPayouts = false;

  async initiate(req: ConnectorRequest): Promise<ConnectorResult> {
    // Appelez l'opérateur. Utilisez req.id comme référence externe pour que les nouvelles tentatives soient sûres.
    // Retournez { operatorReference, status: 'pending' } quand le client doit confirmer.
  }

  async getStatus(req: ConnectorRequest, operatorReference: string): Promise<ConnectorResult> {
    // Mappez le statut de l'opérateur vers 'pending' | 'succeeded' | 'failed' | 'expired'.
    // Répondez 'pending' chaque fois que l'opérateur n'a pas décidé : ne devinez jamais un échec (ADR 0014).
    // et ses codes d'erreur vers un FailureCode.
  }
}
```

## 2. Règles

- **Initiation idempotente.** Si l'opérateur accepte une référence client, dérivez-la de `req.id` (voir `uuidFrom` dans le connecteur MTN) et définissez `readonly idempotentInitiate = true`. Omettez-la quand l'opérateur ne peut pas dédupliquer : le moteur ne réessaie alors jamais une initiation échouée, parce qu'une nouvelle tentative pourrait débiter deux fois.
- **Montants.** `req.amount` est dans l'unité mineure ISO 4217. Utilisez `toMajorString(req.amount, req.currency)` pour les API qui prennent une chaîne décimale, `toWholeMajor` pour les API qui refusent les centimes.
- **Réessayable ou non.** Levez une exception `new ConnectorError(message, true)` pour les erreurs réseau, HTTP 5xx et 429 ; `false` pour tout ce qui échouera de nouveau. Utilisez le `send()` partagé de `../http.js` : il fait cela pour vous.
- **Réponses perdues.** Un délai d'attente dépassé ou une connexion coupée après l'envoi signifie que l'opérateur peut avoir la transaction. `send()` marque ces erreurs `maybeReceived`. Si l'opérateur peut retrouver une transaction par votre référence, implémentez `findByRequestId(req)` (retournez `null` quand il n'y en a aucune) : le moteur garde alors la transaction `pending` et demande, au lieu de signaler un échec qui peut être faux. Il ne la déclare en échec que si l'opérateur n'en a toujours aucune 2 minutes après la dernière tentative (pour un versement, à la fin de son délai). Une erreur qui n'est pas une `ConnectorError`, par exemple une réponse JSON coupée en route, compte aussi comme une réponse perdue : levez une `ConnectorError` pour tout ce que vous refusez vous-même. `TokenCache` (jetons) et `linkFrom` (liens de paiement) s'en chargent pour vous. Testez-le avec le scénario `0010` du simulateur.
- **Liens qui expirent.** Quand l'opérateur donne un lien de paiement, faites-le expirer à `req.expiresAt`, le moment où Passerelle cesse d'attendre (voir le connecteur Orange Money Senegal).
- **Échecs normalisés.** Mappez chaque raison de l'opérateur vers un `FailureCode` et gardez le texte original dans `failureMessage`.
- **Aucun secret dans les journaux**, et aucun PIN, jamais.
- **`fetch` injectable** dans la configuration, pour que les tests s'exécutent sans réseau.

## 3. Le tester

Ajoutez `packages/connectors/src/<operator>/<operator>.test.ts` avec un `fetch` simulé (copiez `mtn-momo/mtn-momo.test.ts`). Couvrez : le succès, chaque raison d'échec, les erreurs réessayables par rapport aux erreurs finales, et la forme exacte de la requête que l'opérateur attend.

## 4. Le brancher

Déclarez-le dans [`design/connectors/connectors.json`](../../design/connectors/connectors.json) et exécutez `npm run codegen`. Exportez-le depuis `packages/connectors/src/index.ts`, lisez ses variables d'environnement dans `packages/passerelle/src/cli.ts`, ajoutez-les à `.env.example`, et écrivez `docs/connectors/<operator>.md` expliquant comment obtenir des identifiants de l'environnement de test.
