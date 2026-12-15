# `cychat-sse` - Real-Time SSE Service

Microservice Spring Boot reactive qui ouvre les flux d'événements en direct des utilisateurs et expose l'état de présence.

- **Stack :** Java 25, Spring Boot 4.2, Spring WebFlux, Project Reactor, Spring Data Redis Reactive
- **Rôle :** recevoir les événements publiés sur Redis Pub/Sub et les transmettre aux navigateurs avec SSE
- **Contrat API :** [`Documentation/api/realtime.yaml`](../../Documentation/api/realtime.yaml)
- **Architecture :** [ADR-0007 - Mise à jour en direct par SSE](../../Documentation/ADR/0007-mise-a-jour-en-direct-sse.md)

---

## À quoi sert le service ?

Le front-end utilise le service SSE pour être mis à jour sans interroger régulièrement le backend :

- ouverture d'une connexion HTTP persistante au format `text/event-stream` ;
- réception des événements Redis sous forme d'événements SSE ;
- maintien de la présence en ligne grâce à des clés Redis avec expiration ;
- consultation des utilisateurs actuellement en ligne pour un serveur.

Les opérations d'écriture restent en REST. Ce microservice est donc principalement un **relayeur** entre Redis et les clients Web.

---

## Architecture

```mermaid
flowchart LR
    front["Angular / navigateur"] --> gateway["API Gateway"]
    gateway -->|"Authorization: Bearer JWT"| sse["cychat-sse"]

    publisher["Services producteurs"]
    publisher -->|"Pub/Sub"| redis[("Redis")]
    redis -->|"cychat:events"| subscriber["RedisEventSubscriber"]

    subscriber --> stream["Flux<ServerSentEvent<String>>"]
    stream --> front

    sse --> presence["PresenceService"]
    presence --> redis
```

Les classes principales sont regroupées dans [`src/main/java/org/cychat/sse/`](src/main/java/org/cychat/sse/) :

| Classe | Responsabilité |
|---|---|
| [`SseApplication`](src/main/java/org/cychat/sse/SseApplication.java) | Point d'entrée Spring Boot |
| [`StreamController`](src/main/java/org/cychat/sse/controller/StreamController.java) | Ouvre le flux SSE `/api/v1/stream/events` |
| [`PresenceController`](src/main/java/org/cychat/sse/controller/PresenceController.java) | Renvoie la liste des utilisateurs en ligne |
| [`RedisEventSubscriber`](src/main/java/org/cychat/sse/service/RedisEventSubscriber.java) | Souscrit au canal Redis, filtre par serveur et transforme les messages en `ServerSentEvent` |
| [`PresenceService`](src/main/java/org/cychat/sse/service/PresenceService.java) | Gère les clés de présence dans Redis |
| [`UserCommunityClient`](src/main/java/org/cychat/sse/service/UserCommunityClient.java) | Récupère l'UUID interne de l'utilisateur et la liste de ses serveurs auprès du service User |
| [`BearerTokenFilter`](src/main/java/org/cychat/sse/security/BearerTokenFilter.java) | Vérifie la présence d'un jeton Bearer sur les routes publiques |

---

## Endpoints

Toutes les routes ci-dessous attendent `Authorization: Bearer <token>`.

La [passerelle](../gateway/src/main/resources/application.yml) applique une limite commune aux ouvertures de flux et aux consultations de présence de chaque utilisateur (2 requêtes par seconde, avec une capacité de 5 en rafale). Elle répond `429` en cas de dépassement. Les événements reçus sur un flux déjà ouvert ne consomment pas ce quota.

### Ouvrir le flux d'événements

```http
GET /api/v1/stream/events
Accept: text/event-stream
Authorization: Bearer <jwt>
```

Le flux HTTP commence par un commentaire `connected`. Il transporte ensuite deux sortes de données :

- les messages publiés sur Redis, convertis en événements SSE ;
- un commentaire `keepalive` toutes les 25 secondes pour éviter qu'une infrastructure réseau ferme la connexion.

Exemple SSE :

```text
id: 0db87f8c-9f6a-4ac7-a6d7-7e74e0aa0f51
event: message.created
data: {"id":"...","channelId":"...","authorId":"...","content":"...","createdAt":"..."}

: keepalive
```

À l'ouverture du flux, la passerelle valide le jeton Firebase et transmet l'en-tête `Authorization` à SSE. SSE appelle `GET /api/v1/users/me` auprès du service User avec ce jeton pour obtenir l'UUID interne de l'utilisateur.

SSE utilise cet UUID pour récupérer les identifiants des serveurs de l'utilisateur. Il filtre les événements Redis en fonction de cette liste. Les événements `member.joined` et `member.left` concernant cet utilisateur mettent aussi la liste à jour pendant la connexion.

Un utilisateur peut ouvrir plusieurs flux, par exemple dans deux onglets. SSE publie `presence.updated` pour chaque serveur de l'utilisateur à l'ouverture du premier flux (`online: true`) et à la fermeture du dernier (`online: false`). Fermer un seul des deux onglets laisse l'utilisateur en ligne.

### Consulter la présence d'un serveur

```http
GET /api/v1/presence/servers/{serverId}
Authorization: Bearer <jwt>
```

Réponse JSON :

```json
{
  "serverId": "4ea27c70-7f5e-4ed3-b9cc-a0d8cb3ef7b5",
  "onlineUserIds": []
}
```

La passerelle authentifie le demandeur. Le [service de présence](src/main/java/org/cychat/sse/service/PresenceService.java) applique le filtre d'appartenance au serveur uniquement aux utilisateurs en ligne renvoyés dans `onlineUserIds`.

---

## Flux Redis Pub/Sub

Les producteurs publient leurs événements au format JSON :

```json
{
  "event": "channel.created",
  "serverId": "<uuid>",
  "data": {
    "id": "<uuid>",
    "serverId": "<uuid>",
    "name": "announcements"
  }
}
```

Le canal écouté par défaut est **`cychat:events`**, comme dans le contrat. Il peut être configuré avec `CYCHAT_REDIS_EVENTS_CHANNEL`; toute valeur personnalisée doit aussi être utilisée par le producteur Redis.

`RedisEventSubscriber` lit le champ `event` comme type d'événement SSE et sérialise le champ `data` comme contenu SSE. Le `serverId` de l'enveloppe Redis sert au filtrage et n'est pas recopié dans le contenu SSE. Chaque événement reçoit un `id` UUID aléatoire. Dans le flux utilisateur, les enveloppes sans `serverId` UUID valide ne sont pas transmises.

### Présence dans Redis

La présence et le nombre de connexions ont chacun une clé Redis :

```text
cychat:presence:user:<userId> = "1"
cychat:presence:connections:<userId> = <nombre de flux ouverts>
```

Le commentaire `keepalive` renouvelle toutes les 25 secondes la durée de vie des deux clés (60 secondes). À la fermeture d'un flux, le compteur diminue. SSE supprime les deux clés quand il atteint zéro. Si les clés expirent sans fermeture explicite du flux, leur expiration seule ne publie pas d'événement `presence.updated`.

Pour `GET /api/v1/presence/servers/{serverId}`, SSE récupère les utilisateurs en ligne dans Redis et vérifie, auprès du service User, quels utilisateurs appartiennent au serveur demandé. Cela implique un appel au service User pour chaque utilisateur en ligne.

Redis Pub/Sub ne conserve pas les messages : si un client est déconnecté, il ne rejouera pas automatiquement les événements manqués. Il doit ensuite récupérer l'historique via les endpoints REST du service Messaging.

---

## Sécurité

`BearerTokenFilter` vérifie la présence et la forme d'un Bearer sur les routes commençant par :

- `/api/v1/stream/`
- `/api/v1/presence/`

La passerelle vérifie la signature et les claims du JWT Firebase sur ces routes. Le service User valide également le jeton quand SSE l'appelle pour résoudre l'identité de l'utilisateur à l'ouverture du flux. Transmettez le jeton dans l'en-tête `Authorization`.

Sans token, la réponse est `401` au format `application/problem+json` :

```json
{
  "title": "Unauthorized",
  "status": 401,
  "detail": "Jeton Bearer absent ou invalide."
}
```

---

## Configuration

| Variable | Défaut | Description |
|---|---:|---|
| `PORT` | `8080` | Port HTTP du microservice |
| `REDIS_HOST` | `localhost` | Hôte Redis |
| `REDIS_PORT` | `6379` | Port Redis |
| `REDIS_PASSWORD` | vide | Mot de passe Redis |
| `CYCHAT_REDIS_EVENTS_CHANNEL` | `cychat:events` | Canal Redis écouté; il doit correspondre à celui du producteur |
| `USER_SERVICE_URL` | `http://localhost:8081` | URL du service User, utilisé pour récupérer l'UUID interne et les serveurs de l'utilisateur |
| `FIREBASE_PROJECT_ID` | vide | Projet Firebase, non utilisé actuellement pour valider le JWT dans SSE |

Configuration dans [`src/main/resources/application.properties`](src/main/resources/application.properties).

---

## Développement local

Utilisez le port `8083` pour SSE, comme dans Docker Compose et la configuration locale de la passerelle. Le port `8082` est réservé à Messaging.

Démarrez Redis sur le port `6379` et le service User sur le port `8081`. Dans un autre terminal, depuis la racine du dépôt, lancez SSE.

```bash
cd CyChat_backend/sse
PORT=8083 ./mvnw spring-boot:run
```

Récupérez un jeton Firebase de test, puis renseignez `TOKEN` dans le terminal qui exécutera les commandes `curl`. [Obtenir un jeton de test](../gateway/README.md#vérification-rapide)

```bash
read -rsp 'Jeton Firebase : ' TOKEN
printf '\n'
```

Ces exemples appellent directement SSE. Pour tester la validation du jeton et la limitation de débit par la passerelle, remplacez `8083` par `8080` dans les deux URL.

Ouvrez le flux et laissez la commande tourner.

```bash
curl -N \
  -H "Accept: text/event-stream" \
  -H "Authorization: Bearer $TOKEN" \
  http://localhost:8083/api/v1/stream/events
```

Dans un autre terminal, renseignez à nouveau `TOKEN` puis saisissez l'UUID d'un serveur dont vous êtes membre. Votre UUID utilisateur doit apparaître dans `onlineUserIds`.

```bash
read -rp 'UUID du serveur : ' SERVER_ID
curl \
  -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8083/api/v1/presence/servers/$SERVER_ID"
```

Exécuter les tests :

```bash
cd CyChat_backend/sse
./mvnw test
```

Endpoints techniques :

- `GET /actuator/health`
- `GET /actuator/prometheus`

---

## Docker

Construire et lancer l'image :

```bash
cd CyChat_backend/sse
docker build -t cychat-sse .
docker run --rm -p 8083:8080 \
  --add-host=host.docker.internal:host-gateway \
  -e REDIS_HOST=host.docker.internal \
  -e REDIS_PORT=6379 \
  -e USER_SERVICE_URL=http://host.docker.internal:8081 \
  cychat-sse
```

`USER_SERVICE_URL` doit pointer vers une instance joignable du service User.

---

## Points d'attention actuels

1. **Rejeu** : `Last-Event-ID` est accepté, mais n'est pas utilisé. Les identifiants SSE sont aléatoires et Redis Pub/Sub ne conserve pas les événements; il n'y a donc pas de rejeu après une déconnexion.
2. **Dépendance au service User** : l'ouverture du flux et la consultation de présence nécessitent que le service User soit joignable. La consultation de présence fait un appel par utilisateur en ligne.
3. **Événements publiés** : SSE ne peut transmettre que les événements reçus sur Redis. La disponibilité des types annoncés par le contrat dépend de leurs producteurs respectifs.
