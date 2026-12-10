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
| [`UserCommunityClient`](src/main/java/org/cychat/sse/service/UserCommunityClient.java) | Récupère les serveurs d'un utilisateur auprès du service User |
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
data: {"id":"...","channelId":"...","authorId":"...","content":"...","createdAt":"..."}

: keepalive
```

L'UUID utilisateur est lu depuis l'en-tête `X-User-Id`. Si cet en-tête est absent, le service utilise l'identifiant local de repli `00000000-0000-0000-0000-000000000001`. La gateway relaie le Bearer JWT, mais ne transmet pas encore cet UUID. Le filtre SSE vérifie seulement la forme de l'en-tête Bearer : il ne valide pas le JWT.

`X-User-Id` ne doit donc pas être considéré comme authentifié tant que la gateway ne l'injecte pas à partir d'une identité vérifiée et ne remplace pas toute valeur fournie par le client. Le repli local est destiné au développement et ne distingue pas les utilisateurs. Le jeton reste dans l'en-tête `Authorization`, jamais dans l'URL.

À l'ouverture du flux, SSE récupère les identifiants des serveurs de l'utilisateur depuis le service User. Les événements Redis ne sont envoyés que si leur `serverId` fait partie de cette liste. Les événements `member.joined` et `member.left` concernant cet utilisateur mettent aussi la liste à jour pendant la connexion.

Plusieurs flux peuvent être ouverts pour le même utilisateur. Un compteur Redis est incrémenté pour chaque flux et décrémenté à sa fermeture; la présence n'est supprimée qu'à la fermeture du dernier flux. Le keepalive, envoyé toutes les 25 secondes, renouvelle la durée de vie du compteur et de la clé de présence.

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

### Presence Redis

La présence et le nombre de connexions ont chacun une clé Redis :

```text
cychat:presence:user:<userId> = "1"
cychat:presence:connections:<userId> = <nombre de flux ouverts>
```

Le TTL est de 60 secondes et est renouvelé par le keepalive toutes les 25 secondes. À la fermeture d'un flux, le compteur diminue; les deux clés sont supprimées quand il atteint zéro. Le TTL permet aussi aux clés d'expirer si un processus s'arrête sans pouvoir fermer ses flux correctement.

Pour `GET /api/v1/presence/servers/{serverId}`, SSE récupère les utilisateurs en ligne dans Redis et vérifie, auprès du service User, quels utilisateurs appartiennent au serveur demandé. Cela implique un appel au service User pour chaque utilisateur en ligne.

Redis Pub/Sub ne conserve pas les messages : si un client est déconnecté, il ne rejouera pas automatiquement les événements manqués. Il doit ensuite récupérer l'historique via les endpoints REST du service Messaging.

---

## Sécurité

`BearerTokenFilter` vérifie la présence et la forme d'un Bearer sur les routes commençant par :

- `/api/v1/stream/`
- `/api/v1/presence/`

Il ne valide pas la signature ni les claims du JWT Firebase. En principe, la gateway valide le jeton avant de router la requête, mais l'UUID `X-User-Id` n'est pas encore injecté par celle-ci et reste falsifiable lorsqu'il vient directement du client. Ne placez jamais le jeton dans l'URL.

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
| `USER_SERVICE_URL` | `http://localhost:8081` | URL du service User, utilisé pour lire les serveurs d'un utilisateur |
| `FIREBASE_PROJECT_ID` | vide | Projet Firebase, non utilisé actuellement pour valider le JWT dans SSE |

Configuration dans [`src/main/resources/application.properties`](src/main/resources/application.properties).

---

## Développement local

Depuis la racine du dépôt :

```bash
# Redis doit écouter sur localhost:6379 et le service User sur localhost:8081.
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
  -e USER_SERVICE_URL=http://host.docker.internal:8081 \
  cychat-sse
```

`USER_SERVICE_URL` doit pointer vers une instance joignable du service User.

---

## Points d'attention actuels

1. **Identité utilisateur** : SSE vérifie seulement la forme du Bearer. La gateway ne transmet pas encore un `X-User-Id` fiable; sans cet en-tête, SSE utilise le même UUID de repli local pour tous les utilisateurs.
2. **Rejeu** : `Last-Event-ID` est accepté, mais n'est pas utilisé. Les identifiants SSE sont aléatoires et Redis Pub/Sub ne conserve pas les événements; il n'y a donc pas de rejeu après une déconnexion.
3. **Dépendance au service User** : l'ouverture du flux et la consultation de présence nécessitent que le service User soit joignable. La consultation de présence fait un appel par utilisateur en ligne.
4. **Événements publiés** : SSE ne peut transmettre que les événements reçus sur Redis. La disponibilité des types annoncés par le contrat dépend de leurs producteurs respectifs.
