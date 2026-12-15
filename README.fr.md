<div align="center">

# Passerelle

**Une seule API open source pour le mobile money en Afrique.**
MTN MoMo, Orange Money, Wave, M-Pesa, Airtel Money, Moov Money : une intégration, un format de webhook, et un simulateur local pour développer sans compte opérateur.

[English](README.md) · [Démarrage](#démarrage-rapide) · [Simulateur](#le-simulateur) · [Contribuer](CONTRIBUTING.md)

</div>

---

## Pourquoi

Le mobile money a traité plus de 2 000 milliards de dollars en 2025, et l'Afrique paie avec un téléphone, pas avec une carte. Pourtant, l'intégrer reste un parcours du combattant :

- chaque opérateur a sa propre API, son format de webhook et son bac à sable, pays par pays ;
- les bacs à sable sont instables, ou exigent un contrat marchand avant la première ligne de code ;
- échecs silencieux, doubles débits et réconciliation mangent des sprints entiers ;
- le raccourci, c'est un agrégateur fermé qui prend une commission sur chaque transaction.

**Passerelle** est la couche open source entre les deux. Vous parlez à une seule API, Passerelle parle aux opérateurs. C'est un logiciel que vous hébergez vous-même : il ne détient jamais de fonds.

## Fonctionnalités

- **Une seule API** pour encaisser (paiements) et verser (versements), avec des statuts et des codes d'échec normalisés.
- **Simulateur local** de tous les opérateurs, avec tableau de bord : solde insuffisant, PIN refusé, délai expiré, API opérateur instable, webhook en double, le tout hors ligne.
- **Webhooks signés** (HMAC-SHA256, protection contre le rejeu), livrés au moins une fois avec relances automatiques.
- **Clés d'idempotence** : une requête relancée ne débite jamais deux fois.
- **Suivi automatique** de chaque transaction jusqu'à son statut final.
- **Détection de l'opérateur** à partir du numéro (Cameroun pour l'instant, les autres pays sont bienvenus).
- **Aucune dépendance** à l'exécution, Node.js 20+, une seule image Docker.

## Démarrage rapide

```bash
git clone https://github.com/nativia-co/passerelle.git
cd passerelle
npm install
npm run dev
```

Ouvrez le tableau de bord sur http://localhost:8787, ou appelez l'API :

```bash
curl -s http://localhost:8787/v1/payments \
  -H "Authorization: Bearer sk_test_passerelle" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: commande-42" \
  -d '{"amount": 500, "currency": "XAF", "phone": "+237670000000", "reference": "commande-42"}'
```

Le paiement est créé en `pending`, le client simulé confirme trois secondes plus tard, le paiement passe en `succeeded` et Passerelle envoie un webhook `payment.succeeded`.

Pour recevoir les webhooks dans votre application :

```bash
npm run build
node dist/src/cli/index.js dev --forward-to http://localhost:3000/webhooks
```

## Le simulateur

Comme les numéros de carte de test, **les quatre derniers chiffres du numéro** choisissent le comportement de l'opérateur simulé :

| Le numéro finit par | Scénario | Résultat |
| --- | --- | --- |
| `0000` (ou autre) | succès | `succeeded` après 3 s |
| `0001` | solde insuffisant | `failed` / `insufficient_funds` |
| `0002` | le client refuse ou se trompe de PIN | `failed` / `rejected_by_user` |
| `0003` | le client ne répond jamais | `expired` / `timeout` |
| `0004` | l'API opérateur échoue deux fois | relancé, puis `succeeded` |
| `0005` | webhook en double | `succeeded`, webhook envoyé deux fois |
| `0006` | pas de compte mobile money | `failed` / `invalid_account` immédiatement |
| `0007` | plafond atteint | `failed` / `limit_exceeded` |
| `0008` | réseau saturé | `succeeded` après 20 s |
| `0009` | manuel | reste `pending` jusqu'à ce que vous cliquiez Approuver ou Refuser |

Exemple : `+237670000001` est un numéro MTN Cameroun qui échoue toujours pour solde insuffisant.

## API, webhooks et mise en production

La référence complète (en anglais) est dans le [README anglais](README.md#api) et dans [spec/openapi.yaml](spec/openapi.yaml). Le connecteur MTN MoMo (expérimental) se configure avec [ce guide](docs/connectors/mtn-momo.md).

## Feuille de route

- [x] Moteur : routage, idempotence, suivi des statuts, webhooks signés avec relances
- [x] Simulateur local avec 10 scénarios et tableau de bord
- [x] Encaissement MTN MoMo (expérimental)
- [ ] Orange Money Cameroun
- [ ] Remboursements et versements sur les vrais connecteurs
- [ ] Stockage persistant (SQLite, PostgreSQL)
- [ ] Paquet npm et image Docker publiée
- [ ] SDK Android (Kotlin) avec écran de paiement prêt à l'emploi et accessible
- [ ] SDK Flutter, puis iOS et React Native
- [ ] Connecteurs Wave, M-Pesa, Airtel Money, Moov Money
- [ ] Documentation bilingue et tutoriel « Premier paiement en 10 minutes »

## Contribuer

Toutes les contributions comptent : un connecteur pour votre pays, un correctif, une traduction, un test. Commencez par [CONTRIBUTING.md](CONTRIBUTING.md). Les issues et les pull requests en français sont les bienvenues.

## Licence

[Apache 2.0](LICENSE). Construit au Cameroun par [Nativia](https://nativia.co) et ses contributeurs.
