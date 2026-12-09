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
| [`RedisEventSubscriber`](src/main/java/org/cychat/sse/service/RedisEventSubscriber.java) | Souscrit au canal Redis et transforme les messages en `ServerSentEvent` |
| [`PresenceService`](src/main/java/org/cychat/sse/service/PresenceService.java) | Gère les clés de présence dans Redis |
| [`BearerTokenFilter`](src/main/java/org/cychat/sse/security/BearerTokenFilter.java) | Vérifie la présence d'un jeton Bearer sur les routes publiques |

---

## Endpoints

Toutes les routes ci-dessous attendent `Authorization: Bearer <token>`.

### Ouvrir le flux d'événements

```http
GET /api/v1/stream/events
Accept: text/event-stream
Authorization: Bearer <jwt>
```

Cette route retourne un flux HTTP WebFlux avec deux sortes de données :

- les messages publiés sur Redis, convertis en événements SSE ;
- un commentaire `keepalive` toutes les 25 secondes pour éviter qu'une infrastructure réseau ferme la connexion.

Exemple SSE :

```text
id: 0db87f8c-9f6a-4ac7-a6d7-7e74e0aa0f51
event: message.created
data: {"event":"message.created","serverId":"...","data":{"id":"..."}}

: keepalive
```

L'identifiant de présence est lu depuis l'en-tête `X-User-Id` (UUID). Si l'en-tête est absent, le service utilise l'identifiant de repli `00000000-0000-0000-0000-000000000001`. La gateway actuelle relaie le Bearer JWT mais ne transmet pas encore cet UUID : le filtre SSE ne décode pas le jeton. Le jeton reste dans l'en-tête `Authorization`, jamais dans l'URL. Tant que la gateway n'injecte pas un UUID fiable et ne neutralise pas une valeur fournie par le client, `X-User-Id` ne doit pas être considéré comme authentifié.

Lorsque le flux se ferme, la clé de présence de cet utilisateur est supprimée. Tant que la gateway ne transmet pas l'UUID, le repli local ne distingue pas les utilisateurs et ne convient pas à la présence en production.

### Consulter la présence d'un serveur

```http
GET /api/v1/presence/servers/{serverId}
Authorization: Bearer <jwt>
```

Réponse JSON :

```json
{
  "serverId": "4ea27c70-7f5e-4ed3-b9cc-a0d8cb3ef7b5",
  "onlineUserIds": [
    "00000000-0000-0000-0000-000000000001"
  ]
}
```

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

Le nom du canal Redis doit être le même côté publieur et abonné. La convention prévue par le contrat est **`cychat:events`**.

`RedisEventSubscriber` écoute Redis avec `ReactiveStringRedisTemplate`, puis construit un `ServerSentEvent<String>`. Chaque événement reçoit automatiquement un `id` UUID aléatoire.

### Presence Redis

Le TTL est fixé à 60 secondes :

```text
cychat:presence:user:<userId> = "1"
```

À l'ouverture du SSE puis toutes les 25 secondes, `PresenceService.markOnline()` renouvelle la clé. Une clé disparaît donc après 60 secondes si aucune connexion active ne la renouvelle.

Redis Pub/Sub ne conserve pas les messages : si un client est déconnecté, il ne rejouera pas automatiquement les événements manqués. Il doit ensuite récupérer l'historique via les endpoints REST du service Messaging.

---

## Sécurité

`BearerTokenFilter` protège toutes les routes commençant par :

- `/api/v1/stream/`
- `/api/v1/presence/`

Il vérifie uniquement la présence et la forme du header `Authorization: Bearer ...`. Il ne valide pas encore un vrai JWT Firebase et n'extrait pas encore l'identifiant utilisateur. C'est une authentification de base à remplacer ou compléter par une validation OIDC/JWKS comme dans les autres microservices.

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
| `FIREBASE_PROJECT_ID` | vide | Projet Firebase, réservé à une future validation JWT |

Configuration dans [`src/main/resources/application.properties`](src/main/resources/application.properties).

---

## Développement local

Depuis la racine du dépôt :

```bash
# Redis doit écouter sur localhost:6379
redis-server

# Démarrer le service
cd CyChat_backend/sse
PORT=8082 ./mvnw spring-boot:run
```

Tester rapidement l'ouverture SSE :

```bash
curl -N \
  -H "Accept: text/event-stream" \
  -H "Authorization: Bearer test-token" \
  http://localhost:8082/api/v1/stream/events
```

Tester la présence :

```bash
curl \
  -H "Authorization: Bearer test-token" \
  http://localhost:8082/api/v1/presence/servers/4ea27c70-7f5e-4ed3-b9cc-a0d8cb3ef7b5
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
docker run --rm -p 8082:8080 \
  -e REDIS_HOST=host.docker.internal \
  -e REDIS_PORT=6379 \
  cychat-sse
```

---

## Points d'attention actuels

Avant d'utiliser ce service en production ou en démonstration complète, plusieurs implémentations restent à finaliser :

1. **Nom du canal Redis** : le publieur utilise `cychat:events`, tandis que [`RedisEventSubscriber`](src/main/java/org/cychat/sse/service/RedisEventSubscriber.java) lit actuellement `cychat.events` avec un point. Les deux noms doivent être alignés.
2. **Type d'événement SSE** : le subscriber associe actuellement tous les messages reçus à `message.created`. Il doit lire le champ `event` de l'enveloppe JSON pour transmettre tous les types réels (`channel.created`, `presence.updated`, etc.).
3. **Identité Firebase** : le filtre ne valide pas encore le JWT et `StreamController` utilise un UUID utilisateur fixe.
4. **Fermeture de connexion** : aucune méthode ne supprime explicitement la clé de présence lors de la fermeture du flux. Le TTL de 60 secondes assure cependant une expiration tardive.
5. **Filtrage par serveur** : `findOnlineUsersForServer()` retourne actuellement tous les utilisateurs connus en ligne, sans filtrer leurs serveurs.
6. **Rejeu** : `Last-Event-ID` est accepté par la signature du contrôleur mais n'est pas encore utilisé pour rejouer les événements.
