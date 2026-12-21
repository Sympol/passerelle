# Passerelle 4 Java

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

> **Statut : aperçu.** L'API peut encore changer avant la 1.0.

## Installation

Le client est disponible sur Maven Central. Avec Maven :

```xml
<dependency>
  <groupId>co.nativia</groupId>
  <artifactId>passerelle</artifactId>
  <version>0.5.2</version>
</dependency>
```

Avec Gradle :

```kotlin
implementation("co.nativia:passerelle:0.5.2")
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

Les montants doivent être exprimés sous forme d'entiers, dans la plus petite unité de la devise utilisée. Par exemple, `15000` correspond à **15 000 FCFA** et `50000` à **500,00 KES**.

Si vous n'avez pas besoin de renseigner d'autres paramètres, vous pouvez utiliser directement les méthodes `createPayment(15000, "XAF", "+237670000000")` pour initier un paiement ou `createPayout(...)` pour effectuer un transfert. **Ces méthodes sont des raccourcis qui permettent de créer une transaction sans avoir à construire un objet de requête complet.**

## Suivi du statut d'un paiement

La méthode `createPayment` renvoie généralement une transaction dont le statut initial est `pending`.

Voici les différents statuts possibles et leur signification :

`pending` : Le paiement est en attente. Le client n'a pas encore confirmé la transaction sur son téléphone.

`unconfirmed` : Le statut du paiement n'a pas encore pu être confirmé par l'opérateur. On ne sait pas encore si l'argent a été transféré ou non. **Ne livrez pas la commande et n'annulez pas la transaction. Attendez de recevoir le webhook indiquant le statut définitif ou interrogez à nouveau la transaction avec getPayment(id).**

`succeeded` : Le paiement a été effectué avec succès. Il s'agit d'un statut définitif.

`failed` : Le paiement a échoué. Il s'agit d'un statut définitif. Le champ `failureCode()` permet de connaître la cause de l'échec, lorsqu'elle est disponible.

`expired` : Le paiement a expiré. Il s'agit également d'un statut définitif.

## Redirection du client

Certaines transactions nécessitent que le client passe par une page de paiement ou une application pour confirmer l'opération.

Dans ce cas, la transaction contient un objet `nextAction` qui fournit l'URL vers laquelle rediriger le client.

*Une fois le client redirigé, attendez la notification webhook pour connaître le résultat de la transaction*.

Attention : **le fait que le client ferme la page de paiement ne signifie pas que la transaction a échoué ou qu'elle a été annulée. Seul le statut final communiqué par Passerelle permet de déterminer son résultat.**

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

| Réglage               | Défaut                | Ce qu'il fait                                        |
| --------------------- | --------------------- | ---------------------------------------------------- |
| `connectTimeout`      | 5 s                   | Temps maximum pour ouvrir une connexion              |
| `requestTimeout`      | 30 s                  | Temps maximum pour l'appel complet, réponse comprise |
| `retryPolicy`         | `RetryPolicy.none()`  | Si et comment un appel échoué est retenté            |
| `logger`              | `NoopLogger.INSTANCE` | Où les événements structurés sont écrits             |
| `header(name, value)` | aucun                 | Un en-tête à ajouter à chaque appel                  |

<br />

Les en-têtes HTTP suivants ne peuvent pas être modifiés à l'aide de la méthode `header(...)` :

- Les en-têtes gérés directement par le client Passerelle : `Authorization`, `Content-Type`, `Accept`, `User-Agent` et `Idempotency-Key`.
- Les en-têtes réservés ou automatiquement gérés par le client HTTP du JDK : `Host`, `Connection`, `Content-Length`, `Expect` et `Upgrade`.

Ces en-têtes sont sous le contrôle du client HTTP et ne peuvent donc pas être remplacés par des valeurs personnalisées.

Le constructeur `new Passerelle(url, apiKey)` initialise le client avec les paramètres par défaut présentés précédemment.

Si vous souhaitez personnaliser le transport HTTP, vous pouvez utiliser le constructeur `new Passerelle(config, transport)` en lui fournissant votre propre implémentation de `Transport`. Cela vous permet notamment d'utiliser votre propre infrastructure HTTP ou un transport simulé pour vos tests, à la place de l'implémentation standard `JdkHttpTransport`.

Vous pouvez également personnaliser le client HTTP du JDK (`java.net.http.HttpClient`) afin de configurer certains paramètres, comme les certificats TLS, le proxy ou l'exécuteur de tâches (executor). Pour cela, transmettez votre instance de `HttpClient` au constructeur `new JdkHttpTransport(httpClient)`.

**Important :** veillez à conserver le paramètre `Redirect.NEVER` dans la configuration de votre `HttpClient`, comme c'est déjà le cas dans les constructeurs fournis par défaut. Cela empêche le suivi automatique des redirections HTTP.

Enfin, une même instance de `Passerelle` peut être utilisée simultanément par plusieurs threads. Elle est conçue pour être thread-safe et réutilise automatiquement son pool de connexions HTTP.

Il est donc recommandé de créer une seule instance au démarrage de votre application et de la partager entre vos différents traitements, plutôt que d'en créer une nouvelle pour chaque requête.

### Les timeouts en pratique

Le paramètre `requestTimeout` définit le délai d'attente maximal pour chaque tentative de requête, et non pour l'ensemble des tentatives.

Dans le cas d'un paiement Mobile Money, le traitement peut prendre plusieurs secondes, car il dépend notamment du temps de réponse de l'opérateur. Il est donc recommandé de prévoir un délai d'exécution suffisamment long pour les méthodes `createPayment` et `createPayout`, tout en conservant un délai de connexion (`connectTimeout`) relativement court.

**Attention :** si le délai d'attente est dépassé, le client lève une exception `NetworkException` et non une `ApiException`.

Cela ne signifie pas nécessairement que l'opération a échoué : le paiement ou le transfert a peut-être déjà été créé, même si le client n'a pas reçu de réponse.

Dans ce cas, si vous souhaitez réessayer la requête, utilisez impérativement **la même clé d'idempotence** afin d'éviter la création d'une transaction en double.

## Chaque appel

Chaque méthode renvoie un objet typé ou une `List` de ces objets, et lève `PasserelleException` en
cas d'échec (détails plus bas) ; `health()` ne renvoie rien.

| Ressource                   | Méthodes                                                                                                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Paiements                   | `createPayment(...)`, `listPayments()`, `listPayments(limit)`, `getPayment(id)`, `refreshPayment(id)`, `listPaymentTransitions(id)`, `listPaymentRefunds(id)`                 |
| Versements                  | `createPayout(...)`, `listPayouts()`, `listPayouts(limit)`, `getPayout(id)`, `refreshPayout(id)`, `listPayoutTransitions(id)`                                                 |
| Remboursements              | `createRefund(paymentId)`, `createRefund(paymentId, RefundRequest)`, `listRefunds()`, `listRefunds(limit)`, `getRefund(id)`, `refreshRefund(id)`, `listRefundTransitions(id)` |
| Opérateurs                  | `listOperators()`                                                                                                                                                             |
| Page client                 | `getCheckout(id)` — public, aucune clé secrète envoyée                                                                                                                        |
| Simulateur (dev uniquement) | `listScenarios()`, `approveSimulated(id)`, `declineSimulated(id)`                                                                                                             |
| Santé                       | `health()` — public, aucune clé secrète envoyée                                                                                                                               |

Le paramètre `limit` permet de définir le nombre de résultats à récupérer. Sa valeur doit être comprise entre 1 et 100. Par défaut, il est fixé à 20.

Les identifiants sont automatiquement encodés au format URL avant d'être intégrés au chemin de la requête. Ainsi, même si un identifiant contient des caractères spéciaux comme `/` ou `?`, ceux-ci ne risquent pas de modifier le chemin de l'URL ni de rediriger la requête vers une autre route.

Les méthodes `refreshPayment(id)`, `refreshPayout(id)` et `refreshRefund(id)` permettent de demander immédiatement à l'opérateur une mise à jour du statut de la transaction concernée.

### Exemple : consulter un paiement et effectuer un remboursement

Le fonctionnement reste le même, quelle que soit la ressource manipulée. Voici un exemple qui montre comment récupérer un paiement, consulter son historique et effectuer un remboursement :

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

Si vous utilisez `RefundRequest.builder().build()`, le client envoie une requête vide (`{}`). Dans ce cas, Passerelle rembourse automatiquement la totalité du montant encore disponible au remboursement.

Un remboursement est également représenté par un objet `Transaction`.

Vous pouvez notamment :

- Utiliser `kind()` pour identifier le type de transaction, dont la valeur est `refund` pour un remboursement.
- Utiliser `paymentId()` pour retrouver l'identifiant du paiement auquel le remboursement est associé.
- Consulter `amountRefunded()` sur le paiement d'origine pour connaître le montant total déjà remboursé. Cette valeur est mise à jour à mesure que les remboursements aboutissent.

**Prise en charge des remboursements :** le simulateur Passerelle prend déjà en charge les remboursements. Pour les opérateurs réels, cette fonctionnalité est intégrée progressivement, connecteur par connecteur.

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

| Type                 | Ce que c'est                                                                                                                                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Transaction`        | Un paiement, un versement ou un remboursement. `amount()`, `currency()`, `operator()`, `phone()`, `status()`, `failureCode()`, `failureMessage()`, `reference()`, `description()`, `metadata()`, `amountRefunded()`, `nextAction()`, `livemode()`, dates |
| `Transition`         | Une ligne de l'historique d'une transaction : `from()`, `to()`, `source()`, `failureCode()`, `createdAt()`                                                                                                                                               |
| `Checkout`           | La vue publique qu'une page client peut montrer : sans metadata ni référence opérateur, téléphone masqué                                                                                                                                                 |
| `ConfiguredOperator` | Un opérateur que ce serveur atteint : `currencies()`, `payouts()`, `refunds()`, `livemode()`                                                                                                                                                             |
| `Scenario`           | Un scénario du simulateur : `suffix()`, `name()`, `description()`                                                                                                                                                                                        |
| `Event`              | Un webhook : `id()`, `type()`, `createdAt()`, `data()` (une `Transaction`)                                                                                                                                                                               |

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

| Exception                      | Quand                                                                                                                                                                           | Que faire                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `IllegalArgumentException`     | Un argument que le client peut vérifier lui-même est inutilisable : identifiant vide, `limit` hors de 1..100, montant, devise, téléphone, en-tête, timeout, URL ou clé invalide | Corriger l'appel ; rien n'a été envoyé                                                    |
| `ApiException`                 | Passerelle, ou un intermédiaire devant elle, a répondu avec un statut non 2xx, ou avec un corps 2xx qui n'est pas un objet JSON                                                 | Lire `status()`, `type()`, `param()`, `category()`, `retryable()`                         |
| `NetworkException`             | Pas de réponse : connexion refusée, coupée, délai dépassé, thread interrompu                                                                                                    | Retenter la même demande avec la même clé                                                 |
| `JsonException` (non vérifiée) | Un objet JSON 2xx n'avait pas les champs attendus par le modèle, ou un texte n'est pas du JSON                                                                                  | Le serveur a rompu son contrat : journaliser `raw` et regarder la réponse. Non retentable |
| `SignatureException`           | La signature d'un webhook manque, est fausse ou est trop ancienne                                                                                                               | Répondre 400 et ignorer le corps                                                          |
| `PasserelleException`          | Le parent vérifié ; l'intercepter en dernier                                                                                                                                    |                                                                                           |

Sur une `ApiException` :

| Accesseur             | Signification                                                                     |
| --------------------- | --------------------------------------------------------------------------------- |
| `status()`            | Le statut HTTP                                                                    |
| `type()` / `typeId()` | L'`ErrorType` quand il est connu (`Optional`), et le texte brut dans tous les cas |
| `param()`             | L'argument en cause, quand l'API en désigne un                                    |
| `category()`          | Le groupe ci-dessous                                                              |
| `retryable()`         | Si retenter le même appel peut aider                                              |
| `body()`              | L'objet `error` analysé, en lecture seule                                         |
| `idempotencyKey()`    | La clé de l'appel, ou `null` pour un appel qui ne crée rien                       |

| Catégorie        | En général                                                                           | `retryable()`                                          |
| ---------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `AUTHENTICATION` | 401, 403, `authentication_error`                                                     | non — corrigez la clé                                  |
| `VALIDATION`     | 400, 422, `invalid_request`, `operator_not_supported`                                | non — corrigez l'argument (`param()`)                  |
| `NOT_FOUND`      | 404, `not_found`                                                                     | non                                                    |
| `CONFLICT`       | 409, `idempotency_conflict`                                                          | non — attendez, puis relisez ou rappelez à l'identique |
| `OPERATOR`       | 502, `operator_error`                                                                | oui — l'opérateur a échoué ; rien n'a été créé         |
| `SERVER`         | 5xx, 429                                                                             | oui — Passerelle ou un proxy a échoué ; même clé       |
| `CLIENT`         | Un autre 4xx                                                                         | non                                                    |
| `UNKNOWN`        | Un 2xx qui n'était pas un objet JSON, ou un statut que le client ne sait pas classer | non                                                    |
| `NETWORK`        | `NetworkException` : le serveur n'a pas répondu                                      | oui — même demande, même clé                           |

Un refus qui ne vient pas de Passerelle (la page HTML 502 d'un proxy, par exemple) a un `type()`
vide et conserve le statut HTTP et le corps : `category()` vaut quand même `SERVER`, et le message
est `POST https://…/v1/payments: HTTP 502, not an answer from Passerelle`.

## Webhooks

Un webhook porte `Passerelle-Signature: t=<secondes unix>,v1=<hex HMAC-SHA256 de "t.body">`.
`Webhook.parse` vérifie cette signature, refuse un webhook plus vieux (ou plus dans le futur) que
cinq minutes, puis lit l'`Event`.

Vérifiez les **octets bruts** avant qu'une bibliothèque JSON ne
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
  soi). Passerelle renvoie un événement quand votre serveur ne répond pas 2xx en moins de 10 secondes, pendant un peu plus d'une heure (voir [Traitement des webhooks](#traitement-des-webhooks)).
- `payment.unconfirmed` / `payout.unconfirmed` / `refund.unconfirmed` ne sont pas des échecs : ne
  livrez pas, n'annulez pas. Attendez l'événement final. `event.type().isFinal()` les distingue.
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

| Niveau  | Événement          | Champs                                                                                                                |
| ------- | ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `DEBUG` | `request`          | méthode, chemin, authentifié, clé d'idempotence, en-têtes **masqués**, taille du corps, timeout                       |
| `INFO`  | `response`         | méthode, chemin, statut, durée, taille de la réponse, replayed, clé d'idempotence                                     |
| `WARN`  | `api_error`        | méthode, chemin, statut, type d'erreur, catégorie, param, durée, taille de la réponse, clé d'idempotence, l'exception |
| `WARN`  | `network_error`    | méthode, chemin, durée, clé d'idempotence, l'exception                                                                |
| `ERROR` | `invalid_response` | méthode, chemin, l'échec JSON                                                                                         |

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

La commande `mvn verify` lance un serveur HTTP local directement dans la JVM afin d'exécuter les tests d'intégration. Ces tests utilisent le véritable transport HTTP du JDK, de vraies connexions réseau (sockets) et le traitement réel des données JSON.

Le processus de compilation et de vérification échoue si le taux de couverture du code par les tests est inférieur à **80 %**, selon JaCoCo.

La suite de tests actuelle atteint environ **99 % de couverture des lignes de code** et **98 % de couverture des branches**.

Le rapport détaillé de couverture est disponible ici :

`target/site/jacoco/index.html`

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

## Bonnes pratiques avant la mise en production

### Sécurisation de la clé API

**Conservez toujours votre clé API côté serveur.** Ce SDK est destiné à être utilisé dans un environnement backend. Votre clé API ne doit jamais être exposée dans un navigateur, une application mobile, des journaux ou une page accessible aux clients.

Stockez-la dans une variable d'environnement ou dans un gestionnaire de secrets. Utilisez une clé distincte pour chaque environnement (développement, test et production) et prévoyez de pouvoir la renouveler sans interrompre le service.

Si vous devez afficher des informations de paiement sur une page destinée au client, appelez `getCheckout(id)` depuis votre backend. Cette méthode ne transmet aucune clé API et ne renvoie que les informations autorisées à être consultées par le client.

Toutes les communications avec Passerelle doivent utiliser HTTPS. Par défaut, le client s'appuie sur le magasin de certificats de confiance du JDK. Si votre infrastructure utilise une autorité de certification privée, vous pouvez configurer un `HttpClient` personnalisé pour la prendre en charge.

Enfin, les redirections HTTP ne sont jamais suivies automatiquement. Ainsi, une réponse de type 3xx ne peut pas rediriger la requête vers un autre serveur et exposer votre clé API.

### Gestion de l'instance du client

**Créez une seule instance de `Passerelle` et partagez-la entre vos différents traitements.**

La classe `Passerelle` est immuable et thread-safe (compatible avec une utilisation simultanée par plusieurs threads). Une seule instance par processus serveur suffit : elle réutilise automatiquement le même pool de connexions HTTP.

En Java 11, `HttpClient` ne dispose pas de méthode `close()`. Lors de l'arrêt de votre application, il suffit donc de libérer la référence à votre instance et de laisser les requêtes en cours se terminer.

Si vous avez fourni votre propre `HttpClient` avec un exécuteur de tâches (`Executor`), vous devez également gérer vous-même l'arrêt de cet exécuteur.

**À noter :** le client Passerelle fonctionne de manière synchrone. Utilisez-le depuis un thread de travail et évitez de l'appeler directement depuis un thread de boucle d'événements (event loop ou reactor), afin de ne pas bloquer le traitement des autres opérations.

### Configuration des délais d'attente

**Configurez soigneusement les deux délais d'attente :**

- `connectTimeout` : privilégiez un délai court, de quelques secondes, pour établir la connexion.
- `requestTimeout` : prévoyez un délai suffisamment long pour couvrir le temps de réponse des opérateurs, notamment les plus lents. La valeur par défaut de 30 secondes constitue un bon point de départ pour les paiements.

Si un délai d'attente est dépassé, le client lève une exception `NetworkException`. Cela ne signifie pas que l'opération a échoué : le paiement ou le transfert a peut-être déjà été créé.

En cas de nouvelle tentative, réutilisez impérativement la même clé d'idempotence.

### Activation des nouvelles tentatives automatiques

**Il est recommandé d'activer une politique de nouvelles tentatives en production.**

`RetryPolicy.standard()` constitue une configuration adaptée à la plupart des cas. Elle autorise jusqu'à trois tentatives, avec un délai d'attente progressif entre chacune (backoff exponentiel) et une légère variation aléatoire des délais (jitter).

Les nouvelles tentatives sont limitées aux erreurs réseau, aux réponses HTTP 5xx et au code HTTP 429 (trop de requêtes).

Cette politique est sûre, car chaque tentative renvoie exactement la même requête, avec la même clé d'idempotence. Elle évite ainsi de créer plusieurs transactions pour une seule opération métier.

Quelques règles à respecter :

- Si `retryable()` renvoie `false`, ne relancez pas la requête : corrigez d'abord le problème à l'origine de l'erreur.
- En cas de réponse HTTP `409`, ne relancez pas immédiatement la requête. Attendez, puis consultez l'état de la ressource ou renvoyez exactement la même requête avec la même clé.
- Si vous implémentez votre propre mécanisme de nouvelles tentatives, limitez le nombre d'essais et respectez les réponses HTTP 429.

### Gestion des clés d'idempotence

**La clé d'idempotence doit être associée à votre opération métier, et non simplement à une requête HTTP.**

Générez cette clé avant le premier appel à l'API et enregistrez-la avec la commande ou l'opération concernée avant d'envoyer la requête.

Réutilisez ensuite cette même clé en cas de délai d'attente dépassé ou d'erreur HTTP 5xx.

En revanche, si le paiement a échoué et que le client souhaite effectuer une nouvelle tentative, notamment avec un autre numéro de téléphone, générez une nouvelle clé d'idempotence.

Ne générez jamais une nouvelle clé simplement parce que la réponse de la tentative précédente n'a pas été reçue. La transaction initiale a peut-être déjà été créée.

### Traitement des webhooks

**Considérez les webhooks comme des notifications susceptibles d'être envoyées plusieurs fois.**

Un même événement peut arriver plusieurs fois : tant que votre serveur ne répond pas 2xx, Passerelle le renvoie, pendant un peu plus d'une heure. Il peut aussi ne jamais arriver, par exemple si Passerelle redémarre alors que des envois restent à refaire : ils sont gardés en mémoire. Si une transaction tarde à donner des nouvelles, lisez-la avec `getPayment(id)`, `getPayout(id)` ou `getRefund(id)`.

Pour traiter correctement ces notifications, respectez les étapes suivantes :

1. Vérifiez la signature du webhook à partir du corps brut de la requête.
2. Enregistrez durablement l'événement dans votre système.
3. Vérifiez son identifiant `event.id()` afin d'éviter de traiter plusieurs fois le même événement.
4. Renvoyez rapidement une réponse HTTP 2xx pour confirmer sa réception.

Évitez d'effectuer des traitements longs avant de renvoyer cette réponse. Les opérations plus lourdes peuvent être confiées à un traitement asynchrone.

Votre application doit également prendre en compte les particularités des statuts de transaction :

- Un événement `unconfirmed` peut être reçu avant l'événement final.
- L'événement final peut arriver avec un certain retard.
- Un statut `unconfirmed` ne signifie ni que le paiement a échoué ni qu'il doit être annulé. Ne livrez pas la commande et ne procédez pas à son annulation sur la base de ce seul statut.

Lors du renouvellement de votre secret webhook, configurez temporairement les deux secrets (ancien et nouveau) afin de permettre une transition sans interruption de service.

Conservez une fenêtre de validité des signatures de cinq minutes maximum et veillez à synchroniser l'horloge de votre serveur avec un service NTP.

### Configuration des journaux

**Choisissez un niveau de journalisation adapté à votre environnement.**

- `INFO` : enregistre une ligne par appel, avec notamment le statut HTTP et la durée d'exécution. C'est le niveau recommandé pour la production.
- `DEBUG` : ajoute les en-têtes des requêtes, après masquage des informations sensibles. Utilisez ce niveau uniquement lorsque vous devez diagnostiquer un problème.

Ne transmettez jamais vous-même les corps des requêtes ou des réponses à votre système de journalisation. Ils peuvent contenir des numéros de téléphone et des métadonnées sensibles.

Pour faciliter le suivi des opérations, vous pouvez ajouter un identifiant de trace personnalisé à chaque requête à l'aide d'un en-tête HTTP supplémentaire.

Dans un environnement conteneurisé, configurez `java.util.logging` pour envoyer les journaux vers la sortie standard (`stdout`), afin qu'ils puissent être récupérés par votre système centralisé de collecte des logs.

### Gestion de la mémoire et des performances

Le `HttpClient` du JDK réutilise les connexions HTTP et prend en charge le multiplexage HTTP/2 lorsque le serveur le permet.

Les réponses de l'API sont entièrement chargées en mémoire avant d'être traitées. Cette approche convient aux petites réponses JSON renvoyées par Passerelle, mais n'est pas destinée au transfert de fichiers volumineux ou au traitement de flux continus (l'API ne propose pas ce type de contenu).

Évitez de conserver inutilement les objets `raw()` lorsque vous n'avez plus besoin des données JSON d'origine. Privilégiez les objets typés du SDK pour manipuler les informations de vos transactions.

De même, ne créez pas une nouvelle instance du client pour chaque requête. Une instance partagée permet de réutiliser les connexions et de limiter la consommation de ressources.

Le client ne conserve par ailleurs aucun état interne dont la taille augmente au fil des requêtes.

### Déploiement

Le SDK est entièrement compatible avec Java 11 et les versions ultérieures. Il ne nécessite aucune bibliothèque native ni dépendance externe à l'exécution. Il peut donc être intégré à n'importe quel environnement d'exécution JVM.

Pour vérifier la disponibilité de Passerelle, utilisez `passerelle.health()`. Cette méthode est publique et ne nécessite aucune clé API.

Le serveur Passerelle peut également évoluer sans rendre votre client incompatible. De nouveaux champs ou de nouvelles valeurs d'énumération peuvent être ajoutés sans nécessiter immédiatement une mise à jour du SDK. Les valeurs inconnues sont conservées sous forme de texte et restent accessibles dans `raw()`.

Pour bénéficier des nouvelles méthodes et fonctionnalités introduites dans les versions ultérieures, pensez à mettre à jour votre SDK. L'historique des modifications est disponible dans CHANGELOG.md.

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

| Paquet                  | Rôle                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| `co.nativia.passerelle` | `Passerelle` (le client), `Webhook`                                                                           |
| `config`                | `PasserelleConfig`, `RetryPolicy`                                                                             |
| `http`                  | `Transport`, `JdkHttpTransport`, `HttpRequest`, `HttpResponse`, `HttpMethod`                                  |
| `request`               | `ApiRequest`, `RequestFactory`, `Retrier`, `IdempotencyKeys`, `TransactionRequest`, `RefundRequest`           |
| `response`              | `ResponseDecoder` (contrôle du statut, lecture JSON, modèles typés)                                           |
| `error`                 | `PasserelleException`, `ApiException`, `NetworkException`, `SignatureException`, `ErrorCategory`, `ErrorType` |
| `model`                 | `Transaction`, `Transition`, `Checkout`, `Event`, `ConfiguredOperator`, `Scenario`, `EnumValue` et les enums  |
| `logging`               | `PasserelleLogger`, `StructuredLogger`, `NoopLogger`, `LogEvent`, `LogLevel`, `Redactor`                      |
| `util`                  | `Json`, `Dates`, `Urls`, `Hex`, `Preconditions`                                                               |

Le contrat de l'API est défini dans le fichier spec/openapi.yaml. Les SDK Python, JavaScript et PHP s'appuient sur ce fichier pour générer les opérations disponibles.

Contrairement à ces SDK, le client Java est développé manuellement. Ce choix permet de proposer une API adaptée aux spécificités du langage Java, notamment des *builders* pour construire les requêtes, des objets `Optional` pour gérer les valeurs facultatives, des `EnumValue` pour prendre en charge les valeurs d'énumération inconnues, ainsi qu'une documentation Javadoc complète.

Cette implémentation permet également de garantir que le client fonctionne sans aucune dépendance externe à l'exécution.

## Licence

[Apache 2.0](LICENSE), comme le reste de Passerelle.
