<div align="center">

<img src=".github/assets/banner.png" alt="Passerelle : une seule API pour le mobile money en Afrique. Un paiement de 15 000 FCFA reçu par MTN MoMo." width="100%">

<br>

**Fiabilité, liberté, et un simulateur pour tout tester.**

Une infrastructure open source que vous hébergez vous-même pour intégrer le mobile money africain avec une seule API.<br>Branchez votre propre accès opérateur ou agrégateur. Sans intermédiaire, sans commission.

[![CI](https://github.com/nativia-co/passerelle/actions/workflows/ci.yml/badge.svg)](https://github.com/nativia-co/passerelle/actions/workflows/ci.yml)
[![Licence : Apache 2.0](https://img.shields.io/badge/licence-Apache%202.0-blue.svg)](LICENSE)
![Node 22+](https://img.shields.io/badge/node-%E2%89%A522-339933?logo=node.js&logoColor=white)
[![PRs bienvenues](https://img.shields.io/badge/PRs-bienvenues-brightgreen.svg)](CONTRIBUTING.md)

[English](README.md) · [Démarrage](#démarrage-rapide) · [Simulateur](#le-simulateur) · [Opérateurs](#opérateurs-et-agrégateurs) · [Design system](#design-system) · [Architecture](ARCHITECTURE.md) · [Contribuer](CONTRIBUTING.md)

</div>

---

## Pourquoi

Dans une grande partie de l'Afrique, on paie avec un téléphone, pas avec une carte. Intégrer le mobile money reste pourtant pénible :

- chaque opérateur a sa propre API, son format de webhook et son bac à sable, pays par pays ;
- les bacs à sable sont instables, ou exigent un contrat marchand avant la première ligne de code ;
- échecs silencieux, doubles débits et réconciliation mangent des sprints entiers ;
- un contrat direct avec un opérateur exige une entreprise enregistrée, un KYC et des semaines d'attente, alors beaucoup de développeurs commencent avec un agrégateur et restent liés à son SDK.

**Passerelle** est la couche open source entre les deux. Vous parlez à une seule API, Passerelle parle aux opérateurs, en direct ou via le compte agrégateur que vous avez déjà. C'est un logiciel que vous hébergez vous-même : il ne détient jamais de fonds et ne prend aucune commission.

**Développez gratuitement, passez en production avec l'accès que vous avez.** Le simulateur permet de construire et de montrer une application complète, sans aucun contrat. Pour la production, branchez ce que vous avez : un contrat direct avec MTN ou Orange, ou un compte agrégateur comme Flutterwave. Le jour où vous changez d'accès, vous changez un connecteur, pas votre code.

### Pourquoi Passerelle, même avec un compte opérateur

1. **Tester ce que les bacs à sable ne permettent pas.** Délai dépassé, réponse perdue, webhook en double, client qui valide en retard : le simulateur les rejoue à la demande. Ce sont ces cas qui font perdre de l'argent en production.
2. **Ne pas réécrire la partie difficile.** Idempotence, état « non confirmé », webhooks signés et historique de chaque statut sont prêts et testés.
3. **Pas de prison.** Commencez avec un agrégateur, signez en direct avec un opérateur plus tard, ouvrez un nouveau pays : vous changez un connecteur.
4. **Des feuilles de paiement prêtes à l'emploi** pour Android, iOS, Flutter, React Native et le web, accessibles, en français et en anglais.
5. **Une seule façon de faire** pour toute l'équipe, quel que soit l'opérateur.

Pour un seul petit projet avec un seul fournisseur, le SDK de ce fournisseur peut suffire. Passerelle prend tout son sens dès qu'on veut un paiement fiable, plusieurs pays, ou garder sa liberté.

### Pour qui

D'abord les développeurs et les petites équipes techniques des startups, PME et ONG africaines, puis les fintechs qui veulent garder la main sur leurs paiements.

### Ce que Passerelle ne fait pas

Passerelle ne répartit **pas** un paiement entre plusieurs fournisseurs et ne bascule **pas** de l'un à l'autre en cas de panne. Chaque opérateur passe par un seul connecteur : celui que vous avez configuré. C'est un choix délibéré. Le moteur reste simple à auditer et prévisible, et vos contrats comme vos flux d'argent restent entre vous et vos fournisseurs.

Cela dit, Passerelle est open source (Apache 2.0) : vous êtes libre de construire votre propre orchestration multi-fournisseurs par-dessus, par exemple en combinant plusieurs connecteurs derrière l'interface de connecteur. Elle reste simplement hors du cœur du projet.

## Fonctionnalités

- **Une seule API** pour encaisser (paiements) et verser (versements), avec des statuts et des codes d'échec normalisés.
- **Simulateur local** de tous les opérateurs, avec tableau de bord : solde insuffisant, PIN refusé, délai expiré, API opérateur instable, webhook en double, le tout hors ligne.
- **Webhooks signés** (HMAC-SHA256, protection contre le rejeu), livrés au moins une fois avec relances automatiques.
- **Clés d'idempotence** : la clé est réservée avant l'appel à l'opérateur, donc une requête relancée ou envoyée deux fois renvoie la première transaction au lieu d'en créer une seconde.
- **Suivi automatique** de chaque transaction jusqu'à son statut final, avec un seul événement final émis.
- **Détection de l'opérateur** à partir du numéro (Cameroun pour l'instant, les autres pays sont bienvenus).
- **Un design system** de Web Components (`<pas-checkout>`, `<pas-amount>`...) utilisables en HTML simple, React, Vue, Angular et Svelte.
- **Aucune dépendance** à l'exécution côté serveur, Node.js 22+, une seule image Docker.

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

<p align="center">
  <img src=".github/assets/dashboard.png" alt="Le tableau de bord du simulateur Passerelle" width="88%">
</p>

Pour recevoir les webhooks dans votre application :

```bash
npm run dev -- --forward-to http://localhost:3000/webhooks
```

Avec Docker, depuis GitHub Container Registry (`:latest` est la dernière version, `:edge` suit `main`) :

```bash
docker run -p 8787:8787 ghcr.io/nativia-co/passerelle
```

Avec npm, sans cloner le dépôt : `npx @nativia/passerelle dev`.

### Garder les transactions après un redémarrage

Par défaut, les transactions vivent en mémoire. Donnez un fichier SQLite à Passerelle et elles survivent aux redémarrages ; les paiements en attente sont de nouveau suivis au retour du serveur. SQLite est inclus dans Node.js 22 : rien à installer.

```bash
npm run dev -- --db passerelle.db                       # simulateur
PASSERELLE_DATABASE=/var/lib/passerelle.db npm start     # production
docker run -p 8787:8787 -v passerelle:/data -e PASSERELLE_DATABASE=/data/passerelle.db ghcr.io/nativia-co/passerelle
```

Plusieurs processus peuvent partager le fichier : les clés d'idempotence et les statuts finaux sont atomiques, un paiement reste donc débité et notifié une seule fois. PostgreSQL est suivi dans [#9](https://github.com/nativia-co/passerelle/issues/9).

Les montants sont des entiers dans l'unité mineure de la devise (ISO 4217) : le XAF et le XOF n'en ont pas (`500` vaut 500 FCFA), le KES en a deux (`50000` vaut 500,00 KES).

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
| `0009` | manuel | reste `pending` jusqu'à ce que vous l'approuviez ou le refusiez dans le tableau de bord |
| `0010` | coupure réseau : l'opérateur reçoit la demande, sa réponse se perd | reste `pending`, retrouvé par son id, puis `succeeded` |
| `0011` | opérateur injoignable | `502 operator_error` après les relances, rien n'est créé |
| `0012` | API de statut en panne pendant 8 s | le suivi continue, puis `succeeded` |
| `0013` | webhook en retard | `succeeded`, webhook envoyé 15 s plus tard |

Les scénarios `0010` à `0013` reproduisent une mauvaise journée en production. Un paiement dont la réponse s'est perdue n'est jamais déclaré échoué tant que l'opérateur peut encore l'avoir : Passerelle le lui redemande par son id, et ne le passe en `operator_unavailable` qu'une fois que l'opérateur confirme ne jamais l'avoir reçu.

Exemple : `+237670000001` est un numéro MTN Cameroun qui échoue toujours pour solde insuffisant.

<img align="right" src=".github/assets/checkout.png" alt="Page client Wave simulée : le montant, ce qu'il faut faire sur le téléphone, un compte à rebours et deux boutons pour jouer le client" width="240">

**Les parcours avec redirection aussi.** Wave et Orange Money Web Payment envoient le client sur une page de paiement. Dans le simulateur, ces paiements reçoivent un `next_action.url` vers une page simulée où vous jouez le téléphone du client : votre application gère le même parcours qu'en production, hors ligne.

Cette page ne demande jamais de code secret et ne reçoit jamais votre clé API : elle lit une vue publique et masquée du paiement (`GET /v1/checkout/:id`). En mobile money, le code secret se saisit sur le téléphone uniquement ; une page web qui le demande habitue les gens au hameçonnage.

<br clear="right">

## Opérateurs et agrégateurs

`passerelle start` lit sa configuration dans les variables d'environnement (voir [.env.example](.env.example)) et active chaque connecteur qui a ses identifiants. Un connecteur est soit un contrat direct avec un opérateur, soit un compte agrégateur qui donne accès à plusieurs opérateurs. Utilisez l'accès que vous avez ; si vous avez les deux pour un opérateur, le contrat direct l'emporte.

| Opérateur | API | Pays | Encaissement | Versement | Statut |
| --- | --- | --- | --- | --- | --- |
| Simulateur | intégré | tous | oui | oui | stable |
| MTN MoMo | Collection | Cameroun, puis tous les marchés MTN | oui | prévu | expérimental · [guide](docs/connectors/mtn-momo.md) |
| Orange Money | Web Payment | Cameroun, Côte d'Ivoire, Sénégal, Mali... | oui | prévu | expérimental · [guide](docs/connectors/orange-money.md) |
| Wave | Checkout | Sénégal, Côte d'Ivoire | oui | prévu | expérimental · [guide](docs/connectors/wave.md) |
| M-Pesa | Daraja (STK push) | Kenya | oui | prévu | expérimental · [guide](docs/connectors/mpesa.md) |
| Airtel Money, Moov Money | | | prévu | prévu | [contributions bienvenues](https://github.com/nativia-co/passerelle/issues) |

| Agrégateur (mobile money uniquement) | Opérateurs | Pays | Encaissement | Versement | Statut |
| --- | --- | --- | --- | --- | --- |
| Flutterwave | MTN MoMo, Orange Money, Moov Money, Airtel Money, M-Pesa | Cameroun, Côte d'Ivoire, Sénégal, Mali, Ghana, Ouganda, Rwanda, Zambie, Kenya, Tanzanie | oui | prévu | expérimental · [guide](docs/connectors/flutterwave.md) |
| Paystack | MTN MoMo, AirtelTigo, M-Pesa | Ghana, Kenya | prévu | | [good first issue](https://github.com/nativia-co/passerelle/issues?q=is%3Aopen+label%3Aconnector+label%3A%22good+first+issue%22) |
| Notch Pay | MTN MoMo, Orange Money | Cameroun | prévu | | [good first issue](https://github.com/nativia-co/passerelle/issues?q=is%3Aopen+label%3Aconnector+label%3A%22good+first+issue%22) |
| Campay | MTN MoMo, Orange Money | Cameroun | prévu | | [good first issue](https://github.com/nativia-co/passerelle/issues?q=is%3Aopen+label%3Aconnector+label%3A%22good+first+issue%22) |

La liste des connecteurs, avec les pays, devises et opérateurs de chacun, a une seule source : [design/connectors/connectors.json](design/connectors/connectors.json). Pour en écrire un : [le guide des connecteurs agrégateurs](docs/connectors/writing-an-aggregator-connector.md) (en anglais).

« Expérimental » signifie : écrit d'après la documentation publique de l'opérateur et couvert par des tests avec réponses simulées, en attente de retours sur de vrais bacs à sable. Si vous avez accès à un bac à sable, votre retour est la contribution la plus précieuse aujourd'hui.

## Design system

Tous les écrans de Passerelle (tableau de bord, page client, site) sont construits avec un seul jeu de tokens et de Web Components : `@nativia/passerelle-tokens` et `@nativia/passerelle-ui`.

- **Des proportions tirées du nombre d'or.** La typographie grandit de √φ (×1,272) à partir de 15 px, les espacements suivent Fibonacci, les mises en page se partagent 61,8 / 38,2.
- **Un symbole, un système.** Les deux rives : deux quarts de cercle de rayons 1/φ et 1/φ² qui ne se touchent qu'en un point, l'instant du paiement. C'est le logo, la marque opérateur et l'indicateur d'état, et son asymétrie dessine chaque surface : trois grands coins, un petit, jamais quatre coins égaux.
- **Une couleur, un sens.** Cobalt : la marque et l'action principale. Vert : payé. Ardoise : en attente. Rouge : échec. Contrastes vérifiés WCAG AA dans les deux thèmes.
- **Deux polices.** Lexend pour tout le texte, Martian Mono pour les montants, références et code. Libres (OFL).
- **Zéro slop.** Une liste écrite et sourcée des motifs interdits, pour les visuels, les textes et le code : [docs/design/anti-slop.md](docs/design/anti-slop.md).

Galerie des composants : [nativia-co.github.io/passerelle/components.html](https://nativia-co.github.io/passerelle/components.html). Règles : [docs/design](docs/design/README.md).

## SDK Android

Un SDK Kotlin avec une feuille de paiement Jetpack Compose prête à l'emploi : choix de l'opérateur avec son vrai logo, numéro avec indicatif du pays, attente, écrans de succès et d'échec, en français et en anglais, clair et sombre. L'application ne détient jamais votre clé secrète : la feuille demande à votre serveur de créer le paiement, puis le suit via la vue publique de Passerelle.

![La feuille de paiement Android](.github/assets/android-sheet.png)

```kotlin
implementation("co.nativia:passerelle-android:0.2.0")
```

Aperçu, Android 7.0 et plus, sur Maven Central. Mode d'emploi dans [sdk/android](sdk/android/README.md).

## SDK Flutter

La même feuille de paiement pour Flutter, au pixel près : Android, iOS, web et desktop depuis un seul paquet, sans code natif. Construit sur l'architecture UI en trois couches, avec dix composants publics `Pas…` réutilisables dans vos propres écrans.

![La feuille de paiement Flutter](.github/assets/flutter-sheet.png)

Aperçu. Mode d'emploi dans [sdk/flutter](sdk/flutter/README.md).

## SDK React Native

La même feuille de paiement pour React Native, avec ou sans Expo, en TypeScript et sans code natif propre. La même architecture en trois couches et les mêmes dix composants `Pas…`.

![La feuille de paiement React Native](.github/assets/react-native-sheet.png)

Aperçu. Mode d'emploi dans [sdk/react-native](sdk/react-native/README.md).

## PHP et Laravel

Un client PHP sans dépendance, généré depuis [spec/openapi.yaml](spec/openapi.yaml), et un petit paquet Laravel : le client se configure dans votre `.env`, et chaque webhook arrive comme un événement Laravel une fois sa signature vérifiée.

```php
$payment = $passerelle->createPayment(
    amount: 15000,
    currency: 'XAF',
    phone: '+237670000000',
    reference: 'CMD-1042',
    idempotencyKey: 'CMD-1042-1',
);
```

Aperçu, PHP 8.2 et plus, Laravel 12 et 13. Mode d'emploi dans [sdk/php](sdk/php/README.md) et [sdk/laravel](sdk/laravel/README.md).

## Python

Un client Python typé et sans dépendance, généré depuis le même contrat, avec la vérification des webhooks pour Django, FastAPI ou tout autre framework.

```python
payment = passerelle.create_payment(
    amount=15000,
    currency="XAF",
    phone="+237670000000",
    reference="CMD-1042",
    idempotency_key="CMD-1042-1",
)
```

Aperçu, Python 3.11 et plus. Mode d'emploi dans [sdk/python](sdk/python/README.md).

## API, webhooks et mise en production

La référence complète (en anglais) est dans le [README anglais](README.md#api), avec les schémas de fonctionnement, et dans [spec/openapi.yaml](spec/openapi.yaml). Chaque connecteur a son guide de configuration dans [docs/connectors](docs/connectors).

### Remboursements

`POST /v1/payments/:id/refunds` rend l'argent au payeur, en totalité ou en partie (`amount` facultatif, `reason`, `metadata`). Le montant est réservé sur le paiement avant l'appel à l'opérateur : la somme des remboursements ne peut jamais dépasser ce qui a été payé, même si deux demandes arrivent en même temps, et un remboursement qui échoue rend son montant. Le paiement indique `amount_refunded`, le remboursement pointe vers lui avec `payment_id`, et vous recevez `refund.succeeded` ou `refund.failed`. Le simulateur gère déjà les remboursements ; les vrais connecteurs suivront un par un ([#8](https://github.com/nativia-co/passerelle/issues/8)).

## Feuille de route

- [x] Moteur : routage, idempotence, suivi des statuts, webhooks signés avec relances
- [x] Simulateur local avec 14 scénarios, dont réponses perdues, pannes et webhooks en retard et tableau de bord
- [x] Encaissement MTN MoMo, Orange Money, Wave et M-Pesa (expérimental)
- [x] Mobile money via Flutterwave, premier connecteur agrégateur (expérimental)
- [ ] Connecteurs Paystack, Notch Pay et Campay (mobile money)
- [x] Parcours avec redirection (`next_action`) et page client simulée
- [x] Design system : tokens, Web Components, tableau de bord et site
- [ ] Validation de chaque connecteur sur les vrais bacs à sable
- [ ] Orange Money Cameroun en push USSD (API « MP »)
- [x] API de remboursement (simulateur)
- [ ] Remboursements et versements sur les vrais connecteurs
- [x] Stockage persistant avec SQLite
- [ ] Stockage PostgreSQL
- [x] Image Docker sur GitHub Container Registry et publication npm automatisée
- [x] Première version sur npm (`@nativia/passerelle`)
- [x] SDK Android (Kotlin) avec feuille de paiement prête à l'emploi (aperçu)
- [x] SDK Android sur Maven Central (`co.nativia:passerelle-android`)
- [x] SDK Flutter (aperçu)
- [x] SDK iOS et React Native (aperçu)
- [x] Client PHP et paquet Laravel (aperçu)
- [x] Client Python (aperçu)
- [ ] Connecteurs Airtel Money et Moov Money
- [ ] Documentation bilingue avec un tutoriel de premier paiement

## Contribuer

Toutes les contributions comptent : un connecteur pour votre pays, un correctif, une traduction, un test. Aucun compte opérateur n'est nécessaire : le simulateur couvre tous les parcours. Les issues et les pull requests en français sont les bienvenues.

**Par où commencer.** Chacune de ces issues est courte, dit où regarder et quand c'est terminé :

| Issue | Ce que vous toucherez |
| --- | --- |
| [#12 Préfixes téléphoniques du Sénégal](https://github.com/nativia-co/passerelle/issues/12) | Une table du cœur, avec une source |
| [#15 Textes en swahili pour la feuille de paiement](https://github.com/nativia-co/passerelle/issues/15) | Les textes client, web et Android |
| [#16 `passerelle scenarios --json`](https://github.com/nativia-co/passerelle/issues/16) | L'outil en ligne de commande |
| [#17 Partager une requête du bac à sable par un lien](https://github.com/nativia-co/passerelle/issues/17) | Le bac à sable du site |
| [#18 Un exemple minimal de backend marchand](https://github.com/nativia-co/passerelle/issues/18) | Un seul fichier d'exemple, sans dépendance |
| [#19 Guide des connecteurs en français](https://github.com/nativia-co/passerelle/issues/19) | La documentation |
| [#24 Connecteur Paystack](https://github.com/nativia-co/passerelle/issues/24), Notch Pay et Campay (même étiquette) | Un connecteur agrégateur, sur le modèle de Flutterwave |
| [#4](https://github.com/nativia-co/passerelle/issues/4), [#5](https://github.com/nativia-co/passerelle/issues/5), [#6](https://github.com/nativia-co/passerelle/issues/6) Tester un connecteur sur un vrai bac à sable | Votre compte sandbox et un compte rendu, rien de plus |

Commentez l'issue pour la prendre, afin que deux personnes ne fassent pas le même travail. Lisez ensuite [CONTRIBUTING.md](CONTRIBUTING.md) : l'installation tient en un `npm install`.

### Contributeurs

Merci à toutes les personnes qui testent, relisent ou écrivent du code pour Passerelle. Votre avatar apparaît ici dès que votre contribution est fusionnée.

<a href="https://github.com/nativia-co/passerelle/graphs/contributors"><img src="https://contrib.rocks/image?repo=nativia-co/passerelle" alt="Contributeurs de Passerelle"></a>

## Licence

[Apache 2.0](LICENSE), sauf les logos des opérateurs dans `sdk/android/passerelle/src/brand`, qui sont des marques de leurs propriétaires ([avis](sdk/android/passerelle/brand/NOTICE.md)). Construit au Cameroun par [Nativia](https://nativia.co) et ses contributeurs.
