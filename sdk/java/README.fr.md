# Passerelle pour Java

Le client Java pour [Passerelle](https://github.com/nativia-co/passerelle), l'API open source du
mobile money en Afrique : demander un paiement à un client, envoyer de l'argent, rembourser et
lire les webhooks signés.

*Version anglaise : [README.md](README.md).*

- **Java 11 ou plus récent** (`--release 11`), sur la JVM.
- **Aucune dépendance à l'exécution** : le client HTTP, le codec JSON, la cryptographie et la
  journalisation du JDK. Le client ne peut pas entrer en conflit avec les dépendances du projet
  qui l'ajoute.
- Requêtes, réponses et erreurs typées, réessais configurables et journaux structurés qui ne
  contiennent jamais la clé secrète ni un corps de requête.
- Objets valeur immuables, interfaces pour le transport et le journal, et Javadoc sur toute l'API
  publique.

> **Statut : aperçu (0.2.0).** L'API peut encore changer avant la 1.0. Le client n'est pas encore
> sur Maven Central : installez-le depuis ce dépôt pour le moment (voir ci-dessous).

## Installation

Compilez et installez le client dans votre dépôt Maven local :

```bash
git clone https://github.com/nativia-co/passerelle.git
cd passerelle/sdk/java
mvn install
```

Puis déclarez la dépendance.

Avec Maven :

```xml
<dependency>
  <groupId>co.nativia</groupId>
  <artifactId>passerelle</artifactId>
  <version>0.2.0</version>
</dependency>
```

Avec Gradle :

```kotlin
implementation("co.nativia:passerelle:0.2.0")
```

Rien d'autre n'est nécessaire à l'exécution : le jar n'a aucune dépendance. `junit-jupiter` est
la seule dépendance de test. Le jar est compilé avec `--release 11` : il tourne sur Java 11, 17,
21 et les versions suivantes.

## Demander un paiement à un client

```java
import co.nativia.passerelle.Passerelle;
import co.nativia.passerelle.error.ApiException;
import co.nativia.passerelle.error.NetworkException;
import co.nativia.passerelle.error.PasserelleException;
import co.nativia.passerelle.model.Status;
import co.nativia.passerelle.model.Transaction;
import co.nativia.passerelle.request.TransactionRequest;

Passerelle passerelle = new Passerelle("https://pay.myshop.cm", System.getenv("PASSERELLE_API_KEY"));

TransactionRequest order = TransactionRequest.builder(15000, "XAF", "+237670000000")
        .reference("CMD-1042")
        .description("Commande 1042")
        .metadata(java.util.Map.of("cart", "7"))
        .idempotencyKey("CMD-1042-1")
        .build();

try {
    Transaction payment = passerelle.createPayment(order);

    if (payment.status().is(Status.PENDING)) {
        // Le client confirme sur son téléphone. Le statut final arrive par webhook.
        payment.nextAction().ifPresent(action -> sendCustomerTo(action.url()));
    }
} catch (ApiException refused) {
    // Passerelle, ou un intermédiaire devant elle, a refusé l'appel. Rien n'a été créé.
    System.err.println(refused.status() + " " + refused.typeId() + ": " + refused.getMessage());
} catch (NetworkException cut) {
    // Pas de réponse. Le paiement peut exister : renvoyez la même demande avec la même clé.
    Transaction payment = passerelle.createPayment(order.withIdempotencyKey(cut.idempotencyKey()));
} catch (PasserelleException other) {
    // Toute autre défaillance signalée par le client : voir « Quand un appel échoue ».
    throw other;
}
```

Les montants sont des entiers dans l'unité mineure de la devise : `15000` vaut 15 000 FCFA,
`50000` vaut 500,00 KES. `createPayment(15000, "XAF", "+237670000000")` est un raccourci quand vous
n'avez rien de facultatif à envoyer. `createPayout(...)` a la même forme.

`createPayment` répond le plus souvent `pending`. Ensuite :

- `pending` : le client n'a pas encore confirmé.
- `unconfirmed` : l'opérateur n'a pas dit si l'argent a bougé. **Ne livrez pas et n'annulez pas** :
  attendez le webhook final ou rappelez `getPayment(id)` plus tard.
- `succeeded`, `failed`, `expired` : statuts définitifs. `payment.failureCode()` dit pourquoi en
  cas d'échec.

Une transaction qui demande une page ou une application porte un `nextAction()` : envoyez le
client à son URL, puis attendez le webhook. Une page que le client a fermée ne prouve rien.

## Configurer le client

Tout se règle sur `PasserelleConfig`, qui est immuable : construisez-la une fois, partagez-la.

```java
import co.nativia.passerelle.config.PasserelleConfig;
import co.nativia.passerelle.config.RetryPolicy;
import co.nativia.passerelle.logging.StructuredLogger;
import java.time.Duration;

PasserelleConfig config = PasserelleConfig.builder("https://pay.myshop.cm", apiKey)
        .connectTimeout(Duration.ofSeconds(3))     // ouverture d'une connexion, 5 s par défaut
        .requestTimeout(Duration.ofSeconds(20))    // l'appel complet, 30 s par défaut
        .retryPolicy(RetryPolicy.standard())       // aucun réessai par défaut
        .logger(new StructuredLogger("passerelle")) // silencieux par défaut
        .header("X-Trace-Id", traceId)              // envoyé avec chaque appel
        .build();

Passerelle passerelle = new Passerelle(config);
```

| Réglage | Défaut | Ce qu'il fait |
| --- | --- | --- |
| `connectTimeout` | 5 s | Temps maximum pour ouvrir une connexion |
| `requestTimeout` | 30 s | Temps maximum pour l'appel complet, réponse comprise |
| `retryPolicy` | `RetryPolicy.none()` | Si et comment un appel échoué est retenté |
| `logger` | `NoopLogger.INSTANCE` | Où les événements structurés sont écrits |
| `header(name, value)` | aucun | Un en-tête à ajouter à chaque appel |

Les en-têtes `Authorization`, `Content-Type`, `Accept`, `User-Agent`, `Idempotency-Key` et ceux
que gère le client HTTP du JDK (`Host`, `Connection`, `Content-Length`, `Expect`, `Upgrade`) ne
peuvent pas être remplacés par `header(...)` : ils appartiennent au client.

`new Passerelle(url, apiKey)` utilise les valeurs par défaut ci-dessus. Le constructeur à deux
arguments `new Passerelle(config, transport)` prend votre propre `Transport` (votre pile HTTP, ou
un faux dans un test) à la place du `JdkHttpTransport` du JDK. Un `java.net.http.HttpClient` réglé
(TLS, proxy, exécuteur) s'injecte par `new JdkHttpTransport(httpClient)` ; gardez-y
`Redirect.NEVER`, comme le font les constructeurs du transport eux-mêmes.

Un même client peut être partagé entre threads et réutilise son pool de connexions. Créez-le une
fois au démarrage ; n'en créez pas un par requête.

### Les timeouts en pratique

`requestTimeout` s'applique à chaque tentative. Un paiement mobile money attend l'opérateur et
peut prendre plusieurs secondes : gardez un délai généreux pour `createPayment` / `createPayout`
et un délai de connexion court. Un délai dépassé est une `NetworkException`, pas une
`ApiException` : le paiement a peut-être été créé, retentez donc avec la même clé d'idempotence.

## Chaque appel

Chaque méthode renvoie un objet typé ou une `List` de ces objets, et lève `PasserelleException` en
cas d'échec (détails plus bas).

| Ressource | Méthodes |
| --- | --- |
| Paiements | `createPayment(...)`, `listPayments()`, `listPayments(limit)`, `getPayment(id)`, `refreshPayment(id)`, `listPaymentTransitions(id)`, `listPaymentRefunds(id)` |
| Versements | `createPayout(...)`, `listPayouts()`, `listPayouts(limit)`, `getPayout(id)`, `refreshPayout(id)`, `listPayoutTransitions(id)` |
| Remboursements | `createRefund(paymentId)`, `createRefund(paymentId, RefundRequest)`, `listRefunds()`, `listRefunds(limit)`, `getRefund(id)`, `refreshRefund(id)`, `listRefundTransitions(id)` |
| Opérateurs | `listOperators()` |
| Page client | `getCheckout(id)` — public, aucune clé secrète envoyée |
| Simulateur (dev uniquement) | `listScenarios()`, `approveSimulated(id)`, `declineSimulated(id)` |
| Santé | `health()` — public, aucune clé secrète envoyée |

`limit` va de 1 à 100 ; la valeur par défaut est 20. Les identifiants sont encodés en pourcentage
avant d'entrer dans un chemin : un identifiant contenant `/` ou `?` ne peut pas changer la route.
`refreshX(id)` demande tout de suite à l'opérateur le dernier statut.

La marche à suivre est la même, quel que soit l'appel :

```java
Transaction payment = passerelle.getPayment(paymentId);
List<Transition> history = passerelle.listPaymentTransitions(paymentId);
Transaction refund = passerelle.createRefund(paymentId, RefundRequest.builder()
        .amount(5000)                 // omettez pour rembourser ce qu'il reste
        .reason("Article retourné")
        .metadata(java.util.Map.of("ticket", "12"))
        .idempotencyKey("REFUND-1042-1")
        .build());
```

`RefundRequest.builder().build()` envoie `{}` : tout ce qu'il reste est remboursé. Un
remboursement est une `Transaction` dont `kind()` vaut `refund` ; `paymentId()` désigne le paiement
dont il dépend, et `amountRefunded()` du paiement augmente à mesure que les remboursements
réussissent. Le simulateur gère déjà les remboursements ; les connecteurs réels les ajoutent un
par un.

### Les objets de requête

`TransactionRequest` et `RefundRequest` sont immuables et valident ce qu'ils vont envoyer avant
que quoi que ce soit parte sur le réseau :

- `amount` au moins 1, `currency` trois lettres majuscules (ISO 4217), `phone` non vide ;
- `reference`, `description` et `reason` non vides quand ils sont renseignés, clés de `metadata`
  non vides et valeurs non nulles ;
- la clé d'idempotence : 1 à 255 caractères ASCII imprimables.

Ce sont des objets valeur (`equals`, `hashCode`, `toString`), `toBuilder()` en copie un pour
modifier un champ, et `withIdempotencyKey(key)` en reconstruit un pour un réessai.

## Ce que vous recevez

Tous les objets du modèle sont immuables, leurs listes et maps sont en lecture seule, et chacun a
`raw()` : l'objet JSON envoyé par Passerelle. Gardez-le pour le transmettre à votre application,
ou pour lire un champ plus récent que cette version du client.

| Type | Ce que c'est |
| --- | --- |
| `Transaction` | Un paiement, un versement ou un remboursement. `amount()`, `currency()`, `operator()`, `phone()`, `status()`, `failureCode()`, `failureMessage()`, `reference()`, `description()`, `metadata()`, `amountRefunded()`, `nextAction()`, `livemode()`, dates |
| `Transition` | Une ligne de l'historique d'une transaction : `from()`, `to()`, `source()`, `failureCode()`, `createdAt()` |
| `Checkout` | La vue publique qu'une page client peut montrer : sans metadata ni référence opérateur, téléphone masqué |
| `ConfiguredOperator` | Un opérateur que ce serveur atteint : `currencies()`, `payouts()`, `refunds()`, `livemode()` |
| `Scenario` | Un scénario du simulateur : `suffix()`, `name()`, `description()` |
| `Event` | Un webhook : `id()`, `type()`, `createdAt()`, `data()` (une `Transaction`) |

Les propriétés facultatives renvoient un `Optional` : `payment.failureCode()`,
`payment.reference()`, `payment.nextAction()`, `transition.from()`, … Les montants sont des
`long`, dans l'unité mineure de la devise.

### Une valeur que cette version ne connaît pas

Passerelle peut ajouter un opérateur, un statut, un code d'échec ou un type d'événement sans
nouvelle version du client. Ce sont des `EnumValue<T>` plutôt que de simples enums :

```java
if (payment.status().is(Status.SUCCEEDED)) {
    deliver(payment);
} else if (payment.status().known().isEmpty()) {
    // Un statut plus récent que ce client : journalisez status().id() et lisez payment.raw().
    log.warn("unknown status {}", payment.status().id());
}

String operatorId = payment.operator().id();       // "mtn_momo", ou "new_money"
Status known = payment.status().known().orElse(null); // null si inconnu
```

`EnumValue.known()` est vide pour une valeur que le client ne connaît pas, tandis que `id()`
porte toujours exactement ce que le serveur a envoyé. Les champs que le client ne connaît pas du
tout restent dans `raw()`.

## Idempotence

Chaque appel qui crée quelque chose (paiement, versement, remboursement) porte un en-tête
`Idempotency-Key`. La même clé avec les mêmes arguments renvoie la première transaction (`200`,
avec un en-tête `Idempotent-Replayed`) au lieu d'en créer une seconde. La même clé avec d'autres
arguments renvoie `409 idempotency_conflict`.

- Donnez une clé vous-même quand l'appel fait partie d'une action métier : `CMD-1042-1`, puis
  `CMD-1042-2` pour une nouvelle tentative.
- Quand vous n'en donnez pas, le client fabrique une clé aléatoire **pour cet appel**. Un échec
  porte alors la clé utilisée (`error.idempotencyKey()`). Renvoyez avec cette clé, pas avec une
  nouvelle :

```java
TransactionRequest request = TransactionRequest.builder(15000, "XAF", phone)
        .reference(orderId)
        .idempotencyKey(orderId + "-1")
        .build();

try {
    return passerelle.createPayment(request);
} catch (NetworkException cut) {
    // Même demande, même clé : sûr, même si le premier appel a créé le paiement.
    return passerelle.createPayment(request.withIdempotencyKey(cut.idempotencyKey()));
}
```

- Un paiement échoué garde sa clé aussi. Quand le client réessaie après un refus, ou avec un autre
  numéro, utilisez une nouvelle clé (`CMD-1042-2`).
- Sur un `409`, ne changez pas le corps sous la même clé. Attendez, puis relisez la ressource ou
  rappelez avec le même corps et la même clé ; le premier appel tourne peut-être encore.

### Réessais

Le client **ne réessaie pas** par défaut. Activez-le une fois pour toutes :

```java
PasserelleConfig config = PasserelleConfig.builder(url, apiKey)
        .retryPolicy(RetryPolicy.standard())
        .build();
```

`RetryPolicy.standard()` fait au plus 3 tentatives ; attend 200 ms puis 400 ms entre elles
(exponentiel, plafonné à 5 s, avec ±25 % de jitter) ; réessaie sur connexion perdue, sur `5xx` et
sur `429`. Il renvoie exactement la même requête, clé d'idempotence comprise : un réessai ne peut
pas créer deux paiements.

Construisez votre propre politique :

```java
RetryPolicy policy = RetryPolicy.builder()
        .maxAttempts(4)
        .initialBackoff(Duration.ofMillis(300))
        .multiplier(2.0)
        .maxBackoff(Duration.ofSeconds(10))
        .jitter(0.25)
        .retryOnNetwork(true)
        .retryOnStatus(status -> status == 429 || status >= 500)
        .build();
```

Savoir si un refus mérite un réessai se lit sur l'erreur : `ApiException.retryable()` (vrai pour
`operator_error`, 5xx et 429 ; faux pour validation, authentification, introuvable et conflit).
Une `NetworkException` peut être retentée avec la même clé.

## Quand un appel échoue

```java
import co.nativia.passerelle.error.ErrorCategory;

try {
    Transaction payment = passerelle.createPayment(request);
} catch (ApiException refused) {
    ErrorCategory category = refused.category();
    if (category.retryable()) {
        // OPERATOR (502 operator_error) : rien n'a été créé ; réessayez plus tard ou ailleurs.
        // SERVER (5xx, 429) : Passerelle ou un proxy a échoué ; réessayez, même demande et même clé.
    } else if (category == ErrorCategory.VALIDATION) {
        // 400, 422, invalid_request : refused.param() nomme l'argument à corriger.
    } else if (category == ErrorCategory.CONFLICT) {
        // 409 idempotency_conflict : attendez, puis relisez la ressource ou renvoyez le même corps.
    } else if (category == ErrorCategory.AUTHENTICATION) {
        // 401, 403, authentication_error : corrigez la clé. Ne réessayez pas.
    } else {
        // NOT_FOUND, CLIENT, UNKNOWN : lisez status(), typeId(), param() et body().
    }
} catch (NetworkException cut) {
    // Pas de réponse : refus, coupure ou trop lent. L'appel peut exister. Même demande, même clé.
    // cut.category() vaut ErrorCategory.NETWORK, et cut.retryable() vaut true.
}
```

`PasserelleException` est le parent vérifié des deux exceptions à intercepter ; il porte
`idempotencyKey()`. Les deux enfants répondent aussi `category()` et `retryable()` : une
défaillance réseau est dans `ErrorCategory.NETWORK` et se retente. D'autres exceptions peuvent
être levées :

| Exception | Quand | Que faire |
| --- | --- | --- |
| `IllegalArgumentException` | Un argument que le client peut vérifier lui-même est inutilisable : identifiant vide, `limit` hors de 1..100, montant, devise, téléphone, en-tête, timeout, URL ou clé invalide | Corriger l'appel ; rien n'a été envoyé |
| `ApiException` | Passerelle, ou un intermédiaire devant elle, a répondu avec un statut non 2xx, ou avec un corps 2xx qui n'est pas un objet JSON | Lire `status()`, `type()`, `param()`, `category()`, `retryable()` |
| `NetworkException` | Pas de réponse : connexion refusée, coupée, délai dépassé, thread interrompu | Retenter la même demande avec la même clé |
| `JsonException` (non vérifiée) | Un objet JSON 2xx n'avait pas les champs attendus par le modèle, ou un texte n'est pas du JSON | Le serveur a rompu son contrat : journaliser `raw` et regarder la réponse. Non retentable |
| `SignatureException` | La signature d'un webhook manque, est fausse ou est trop ancienne | Répondre 400 et ignorer le corps |
| `PasserelleException` | Le parent vérifié ; l'intercepter en dernier | |

Sur une `ApiException` :

| Accesseur | Signification |
| --- | --- |
| `status()` | Le statut HTTP |
| `type()` / `typeId()` | L'`ErrorType` quand il est connu (`Optional`), et le texte brut dans tous les cas |
| `param()` | L'argument en cause, quand l'API en désigne un |
| `category()` | Le groupe ci-dessous |
| `retryable()` | Si retenter le même appel peut aider |
| `body()` | L'objet `error` analysé, en lecture seule |
| `idempotencyKey()` | La clé de l'appel, ou `null` pour un appel qui ne crée rien |

| Catégorie | En général | `retryable()` |
| --- | --- | --- |
| `AUTHENTICATION` | 401, 403, `authentication_error` | non — corrigez la clé |
| `VALIDATION` | 400, 422, `invalid_request`, `operator_not_supported` | non — corrigez l'argument (`param()`) |
| `NOT_FOUND` | 404, `not_found` | non |
| `CONFLICT` | 409, `idempotency_conflict` | non — attendez, puis relisez ou rappelez à l'identique |
| `OPERATOR` | 502, `operator_error` | oui — l'opérateur a échoué ; rien n'a été créé |
| `SERVER` | 5xx, 429 | oui — Passerelle ou un proxy a échoué ; même clé |
| `CLIENT` | Un autre 4xx | non |
| `UNKNOWN` | Un 2xx qui n'était pas un objet JSON, ou un statut que le client ne sait pas classer | non |
| `NETWORK` | `NetworkException` : le serveur n'a pas répondu | oui — même demande, même clé |

Un refus qui ne vient pas de Passerelle (la page HTML 502 d'un proxy, par exemple) a un `type()`
vide et conserve le statut HTTP et le corps : `category()` vaut quand même `SERVER`, et le message
est `POST https://…/v1/payments: HTTP 502, not an answer from Passerelle`.

## Webhooks

Un webhook porte `Passerelle-Signature: t=<secondes unix>,v1=<hex HMAC-SHA256 de "t.body">`.
`Webhook.parse` vérifie cette signature, refuse un webhook plus vieux (ou plus dans le futur) que
cinq minutes, puis lit l'`Event`. Vérifiez les **octets bruts** avant qu'une bibliothèque JSON ne
les lise : un corps décodé puis ré-encodé n'est plus le corps signé par le serveur.

Avec le serveur HTTP du JDK (rien à ajouter) :

```java
import co.nativia.passerelle.Webhook;
import co.nativia.passerelle.error.SignatureException;
import co.nativia.passerelle.model.Event;
import co.nativia.passerelle.model.EventType;
import com.sun.net.httpserver.HttpServer;

HttpServer server = HttpServer.create(new InetSocketAddress(8080), 0);
server.createContext("/passerelle/webhook", exchange -> {
    try {
        byte[] rawBody = exchange.getRequestBody().readAllBytes();
        String signature = exchange.getRequestHeaders().getFirst(Webhook.SIGNATURE_HEADER);
        Event event = Webhook.parse(rawBody, signature, System.getenv("PASSERELLE_WEBHOOK_SECRET"));

        if (event.type().is(EventType.PAYMENT_SUCCEEDED)) {
            markAsPaid(event.data().reference().orElseThrow(), event.id());
        }
        exchange.sendResponseHeaders(204, -1);       // un 2xx acquitte : enregistrez d'abord, répondez ensuite
    } catch (SignatureException refused) {
        exchange.sendResponseHeaders(400, -1);        // pas de votre serveur, ou trop ancien
    } finally {
        exchange.close();
    }
});
server.start();
```

- **Le même événement peut arriver plusieurs fois** : traitez chaque `event.id()` une seule fois
  (stockez les identifiants traités ; un versement ou une livraison n'est pas idempotent en
  soi). Passerelle renvoie un événement après toute réponse qui n'est pas 2xx.
- `payment.unconfirmed` / `payout.unconfirmed` / `refund.unconfirmed` ne sont pas des échecs : ne
  livrez pas, n'annulez pas. L'événement final suit. `event.type().isFinal()` les distingue.
- **Faites tourner un secret** sans interruption : passez l'ancien et le nouveau secret,
  `Webhook.parse(body, signature, oldSecret, newSecret)`, jusqu'à ce que l'ancien disparaisse.
- `Webhook.parse(body, signature, Duration.ofSeconds(60), secret)` change l'âge accepté. Gardez
  l'horloge du serveur à l'heure (NTP) : la fenêtre est comparée à `Instant.now()`.
- `Webhook.sign(body, secret)` fabrique un en-tête valide pour vos propres tests, et
  `Webhook.sign(body, secret, Instant)` à un instant choisi. Le secret est votre secret de
  webhook, pas la clé d'API : le client n'a jamais besoin de la clé d'API pour lire un webhook.
- Un corps signé qui n'est pas un événement JSON lève `JsonException` (non vérifiée) : la
  signature était bonne, la charge utile ne l'était pas.

## Journalisation

Par défaut, le client est silencieux. `new StructuredLogger("passerelle")` écrit une ligne par
événement avec `java.util.logging`, au niveau de l'événement, avec ses champs :

```text
passerelle response method=POST path=/v1/payments status=201 duration_ms=142 response_bytes=389 replayed=false idempotency_key=CMD-1042-1
passerelle api error method=POST path=/v1/payments status=400 error_type=invalid_request error_category=VALIDATION param=amount duration_ms=21 ...
```

| Niveau | Événement | Champs |
| --- | --- | --- |
| `DEBUG` | `request` | méthode, chemin, authentifié, clé d'idempotence, en-têtes **masqués**, taille du corps, timeout |
| `INFO` | `response` | méthode, chemin, statut, durée, taille de la réponse, replayed, clé d'idempotence |
| `WARN` | `api_error` | méthode, chemin, statut, type d'erreur, catégorie, param, durée, taille de la réponse, clé d'idempotence, l'exception |
| `WARN` | `network_error` | méthode, chemin, durée, clé d'idempotence, l'exception |
| `ERROR` | `invalid_response` | méthode, chemin, l'échec JSON |

Ce qui n'est **jamais** journalisé : la clé d'API, `Authorization` (et les autres en-têtes
d'identification : ils sont remplacés par `***` si les en-têtes sont montrés), les corps de requête
ou de réponse, les numéros de téléphone, les metadata, les chaînes de requête. Les `headers` de
l'événement DEBUG passent par `Redactor` : le `Cookie` ou le `X-Api-Key` d'un proxy sont masqués
aussi. Le message de l'erreur est ce que Passerelle a répondu, pas le secret.

Réglez le niveau le plus bavard à écrire : `new StructuredLogger("passerelle", LogLevel.INFO)` est
le défaut ; `LogLevel.DEBUG` écrit aussi les requêtes. Le journal est filtré par
`isEnabled(level)` : un niveau désactivé ne coûte aucune construction de chaîne. Pour envoyer les
événements à SLF4J, Log4j ou votre collecteur, implémentez l'interface à une méthode :

```java
PasserelleLogger logger = event -> collector.write(event.level(), event.message(), event.fields());
PasserelleConfig config = PasserelleConfig.builder(url, key).logger(logger).build();
```

Avec `java.util.logging`, montez le niveau dans `logging.properties` :

```properties
passerelle.level=FINE
java.util.logging.ConsoleHandler.level=ALL
```

## Tester votre intégration

```bash
cd sdk/java
mvn test      # tests unitaires : aucun réseau, un Transport simulé
mvn verify    # tests unitaires, tests d'intégration HTTP réels, couverture, javadoc
```

`mvn verify` démarre un serveur HTTP local dans la JVM pour les tests d'intégration : vrai
transport du JDK, vraies sockets, vrai JSON. Le build échoue sous **80 % de couverture de lignes**
(JaCoCo) ; la suite actuelle est à environ 99 % des lignes et 98 % des branches. Le rapport est
dans `target/site/jacoco/index.html`.

Contre le vrai simulateur Passerelle, démarrez-le dans un terminal :

```bash
npx @nativia/passerelle dev --delay 200
# ou, dans ce dépôt : node packages/passerelle/dist/cli.js dev --delay 200
```

puis, dans un autre :

```bash
cd sdk/java
PASSERELLE_URL=http://127.0.0.1:8787 mvn verify
```

Les tests du simulateur sont ignorés tant que `PASSERELLE_URL` n'est pas défini. Ils paient,
attendent le statut final, remboursent en partie puis en totalité, envoient un versement, ouvrent
un paiement à page, approuvent et refusent des transactions simulées, et lisent chaque erreur que
l'API peut envoyer. `PASSERELLE_API_KEY` vaut par défaut la clé de développement du simulateur,
`sk_test_passerelle`.

Le simulateur choisit l'issue d'après les quatre derniers chiffres du numéro : `0000` paie,
`0001` manque de fonds, `0005` perd la première réponse, `0009` demande une page, `0011` rend
l'opérateur injoignable. `listScenarios()` renvoie la liste du moment.

Dans vos propres tests :

- `new Passerelle(config, transport)` remplace le réseau par une lambda
  `request -> new HttpResponse(status, headers, body)` ; `HttpRequest` donne la méthode, l'URI,
  les en-têtes, le corps et le timeout qui auraient été envoyés.
- `Webhook.sign(body, secret)` fabrique un webhook que votre récepteur accepte.
- `approveSimulated` / `declineSimulated` jouent le client contre le simulateur.

## Liste de contrôle pour la production

**Gardez le secret sur le serveur.** Ce client est fait pour un backend. La clé d'API ne doit
jamais atteindre un navigateur, une application, un journal ou une page client. Lisez-la depuis
l'environnement ou un gestionnaire de secrets ; une clé par environnement, changée sans coupure.
Pour une page client, appelez `getCheckout(id)` depuis votre backend : aucun secret n'est envoyé
et seules les informations qu'un client peut voir sont renvoyées. Parlez à Passerelle en HTTPS ;
le magasin de certificats par défaut du JDK s'applique, et un `HttpClient` personnalisé permet une
autorité privée. Les redirections ne sont jamais suivies : un 3xx ne peut pas envoyer la clé
ailleurs.

**Partagez un seul client.** `Passerelle` est immuable et thread-safe ; une instance par
processus serveur garde un pool de connexions. `close()` n'existe pas sur `HttpClient` en
Java 11 : lâchez la référence du client à l'arrêt, laissez finir les appels en cours, et si vous
avez fourni votre propre `HttpClient` avec un exécuteur, arrêtez cet exécuteur vous-même. Le
client est synchrone : appelez-le depuis un thread de travail, jamais depuis un thread de boucle
d'événements.

**Choisissez les deux timeouts.** `connectTimeout` court (quelques secondes) ; `requestTimeout`
plus grand que la plus lente réponse d'opérateur que vous acceptez (les 30 s par défaut sont un
bon point de départ pour un paiement). Un délai dépassé est une `NetworkException`, pas un refus :
retentez avec la même clé.

**Activez les réessais en production.** `RetryPolicy.standard()` (3 tentatives, backoff
exponentiel, jitter, réseau/5xx/429 seulement) est sûr parce que la même requête, clé comprise,
est renvoyée. Ne retentez pas quand `retryable() == false` ; corrigez l'appel. Ne retentez pas un
`409` : attendez et relisez la ressource, ou renvoyez le même corps avec la même clé. Votre
propre boucle de réessai doit être bornée et respecter le 429.

**L'idempotence est votre affaire.** La clé appartient à l'action métier, pas à l'appel HTTP.
Choisissez-la avant le premier appel, enregistrez-la avec la commande avant l'envoi, et
réutilisez-la après tout délai dépassé ou 5xx. Une nouvelle tentative après un échec ou avec un
autre numéro demande une nouvelle clé. Ne régénérez jamais une clé parce que la tentative
précédente s'est perdue.

**Traitez les webhooks comme « au moins une fois ».** Vérifiez le corps brut, enregistrez
l'événement durablement, dédupliquez sur `event.id()`, puis répondez vite en 2xx. Ne placez pas
de travail lent avant le 2xx. Tolérez un événement `unconfirmed` avant l'événement final et un
final en retard ; ne livrez pas et n'annulez pas sur `unconfirmed`. Faites tourner le secret avec
les deux valeurs, gardez l'âge accepté à cinq minutes (ou moins) et l'horloge de l'hôte à l'heure
via NTP.

**Journalisez à un niveau que vous assumez.** `INFO` : une ligne par appel avec statut et durée.
`DEBUG` ajoute les en-têtes de la requête (masqués), uniquement pour déboguer : toujours une
ligne par appel, mais plus de données. N'attachez jamais vous-même les corps de requête ou de
réponse à votre journal : ils contiennent des numéros de téléphone et des metadata. Utilisez
l'en-tête supplémentaire pour un identifiant de trace. Routez `java.util.logging` vers la sortie
standard dans les conteneurs et collectez-la.

**Mémoire et débit.** Un `HttpClient` du JDK garde ses connexions ouvertes et multiplexe HTTP/2
quand le serveur le propose. Les réponses sont tamponnées en mémoire : parfait pour les petites
réponses JSON de l'API, pas pour diffuser un fichier (l'API n'en propose pas). Ne gardez pas les
maps `raw()` quand vous n'avez plus besoin de l'objet typé, et ne créez pas un client par
requête. Le client lui-même ne garde aucun état qui croît.

**Déployez.** Le jar est du Java 11 ordinaire, sans bibliothèque native ni dépendance : tout
conteneur JVM convient. La vérification de santé est `passerelle.health()` (public, sans clé). Une
nouvelle version du serveur peut ajouter des champs et des valeurs d'enum sans casser ce client :
les valeurs inconnues restent du texte et vivent dans `raw()`. Mettez à jour pour obtenir les
nouvelles méthodes ; le changelog est dans [CHANGELOG.md](CHANGELOG.md).

## Compatibilité et conception

- Java 11+ — le jar est compilé avec `--release 11` ; la CI le fait tourner sur 11, 17 et 21.
- Zéro dépendance à l'exécution : `java.net.http.HttpClient`, un petit codec JSON maison, le
  HMAC du JDK et `java.util.logging`. Seul JUnit 5 pour les tests.
- Objets valeur immuables : constructeurs de requêtes, modèles, configuration, événements. Les
  tableaux mutables donnés ou rendus sont copiés ; en-têtes et collections sont en lecture seule.
- Des interfaces aux bords : `Transport` (HTTP), `PasserelleLogger` (événements), `Sleeper`
  (attente) ; le client est une classe `final` construite à partir d'elles.
- Validation au plus près de l'appelant : `IllegalArgumentException` avec le nom de l'argument,
  avant tout appel réseau.
- Javadoc sur chaque type et méthode publics ; doclint (`all`) la contrôle et fait échouer le
  build sur un avertissement ; `mvn verify` attache un jar de sources et un jar de Javadoc.

## Développer

```bash
cd sdk/java
mvn verify                    # tests, tests d'intégration, seuil JaCoCo, jars, javadoc
mvn -Dtest=JsonTest test      # une classe de tests unitaires
mvn javadoc:javadoc           # Javadoc HTML dans target/reports/apidocs
```

Organisation sous `src/main/java/co/nativia/passerelle` :

| Paquet | Rôle |
| --- | --- |
| `co.nativia.passerelle` | `Passerelle` (le client), `Webhook` |
| `config` | `PasserelleConfig`, `RetryPolicy` |
| `http` | `Transport`, `JdkHttpTransport`, `HttpRequest`, `HttpResponse`, `HttpMethod` |
| `request` | `ApiRequest`, `RequestFactory`, `Retrier`, `IdempotencyKeys`, `TransactionRequest`, `RefundRequest` |
| `response` | `ResponseDecoder` (contrôle du statut, lecture JSON, modèles typés) |
| `error` | `PasserelleException`, `ApiException`, `NetworkException`, `SignatureException`, `ErrorCategory`, `ErrorType` |
| `model` | `Transaction`, `Transition`, `Checkout`, `Event`, `ConfiguredOperator`, `Scenario`, `EnumValue` et les enums |
| `logging` | `PasserelleLogger`, `StructuredLogger`, `NoopLogger`, `LogEvent`, `LogLevel`, `Redactor` |
| `util` | `Json`, `Dates`, `Urls`, `Hex`, `Preconditions` |

Le contrat de l'API est [spec/openapi.yaml](../../spec/openapi.yaml) ; les clients Python, JavaScript
et PHP en génèrent leurs opérations. Celui-ci est écrit à la main pour exposer des builders, des
`Optional`, des `EnumValue` et de la Javadoc, et pour tourner sans aucune dépendance.

## Licence

[Apache 2.0](LICENSE), comme le reste de Passerelle.
