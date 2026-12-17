# Écrire un connecteur

[English](../writing-a-connector.md)

Un connecteur relie l'API unifiée de passerelle à un fournisseur de mobile money. Il traduit les requêtes canoniques en appels spécifiques au fournisseur, et les réponses du fournisseur en résultats canoniques. C'est l'unique endroit où vivent les particularités d'un fournisseur : tout ce qui se trouve au-dessus (l'API HTTP, le stockage, les webhooks, l'idempotence) est indépendant du fournisseur.

Ce guide explique comment en ajouter un. Pour le contrat complet et les règles de conformité, voir le guide de l'agrégateur, [writing-an-aggregator-connector.md](../connectors/writing-an-aggregator-connector.md) ; pour les principes de conception, voir [design/connector-design.md](../../design/connector-design.md).

## La forme d'un connecteur

Un connecteur est un objet qui implémente `Connector` (voir `packages/connector-sdk/src/types.ts`). En bref :

```ts
import type { Connector } from "@passerelle/connector-sdk";

export const acmeConnector: Connector = {
  id: "acme",
  displayName: "Acme Money",
  capabilities: {
    collections: true,
    payouts: false,
    balance: false,
    currencies: ["XOF"],
    countries: ["SN"],
  },
  async collect(input, ctx) { /* ... */ },
  async getStatus(input, ctx) { /* ... */ },
  async parseWebhook(input, ctx) { /* ... */ },
};
```

Les méthodes requises sont `collect`, `getStatus` et `parseWebhook`. `payout` et `getBalance` sont optionnelles : ne les implémentez que si le fournisseur les prend en charge, et déclarez-le dans `capabilities`. Le cœur vérifie les capacités avant d'appeler une méthode optionnelle, de sorte qu'un connecteur qui ne fait que des collectes n'a jamais à simuler les versements.

## Les règles

- **Ne jamais lever d'exception pour un résultat métier.** Un échec de paiement, un refus ou un solde insuffisant est un résultat, pas une exception. Retournez un statut canonique (`FAILED`, `PENDING`, `SUCCESS`, ...) avec un `errorCode` canonique. Ne levez une exception que pour une erreur de programmation.
- **Respectez la référence.** La référence de paiement que vous recevez est la clé d'idempotence. Transmettez-la au fournisseur partout où il accepte une référence client, afin qu'un nouvel essai ne crée jamais un second débit.
- **Les webhooks sont non fiables.** `parseWebhook` doit vérifier la signature du fournisseur avant de croire quoi que ce soit dans la charge utile, et retourner `null` pour tout ce qui ne peut pas être vérifié. Le cœur traite `null` comme « ignorer ».
- **Gardez les secrets dans l'environnement.** Lisez les identifiants depuis `ctx.env` ; ne les codez jamais en dur, ne les journalisez jamais, ne les incluez jamais dans les messages d'erreur.
- **Restez sans état.** Un connecteur peut être appelé en parallèle et redémarré à tout moment. N'utilisez pas de mémoire de processus pour suivre les paiements ; c'est le rôle du stockage du cœur.

## Tests

Chaque connecteur est livré avec des tests qui s'exécutent contre le simulateur, pas contre le vrai fournisseur. Copiez la structure d'un connecteur existant dans `packages/connectors/` et couvrez au minimum : une collecte réussie, une collecte échouée avec le bon `errorCode` canonique, un webhook vérifié et un webhook rejeté pour mauvaise signature. La suite de conformité partagée dans `packages/connector-sdk` doit passer sans modification.

## Checklist avant d'ouvrir une pull request

- [ ] `capabilities` reflète exactement ce qui est implémenté
- [ ] Aucun secret dans le code, les journaux ou les messages d'erreur
- [ ] La vérification de signature des webhooks est testée avec une mauvaise signature
- [ ] La suite de conformité passe
- [ ] Le nouveau connecteur est enregistré dans le registre et mentionné dans la documentation
