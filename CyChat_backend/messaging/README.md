# `cychat-messaging` — Messaging Service

Microservice Spring Boot qui gère l'envoi, l'historique, la modification et la suppression des messages des salons.

- **Stack** — Java 25, Spring Boot 4.2, Spring Data JPA, Flyway, Spring Security (OAuth2 Resource Server) et Spring Data Redis.
- **Base dédiée** — PostgreSQL (`cychat-pg-messages`). [ADR sur la séparation des bases](../../Documentation/ADR/0003-deux-bases-de-donnees.md) · [ADR sur la base des messages](../../Documentation/ADR/0004-technologie-base-messages.md)
- **Contrat OpenAPI** — [Messaging API](../../Documentation/api/messaging.yaml).

## Architecture interne

```mermaid
flowchart LR
    front["Front Angular"] --> gateway["API Gateway"]
    gateway --> controller["MessageController"]
    controller --> service["DefaultMessageService"]
    service -->|"Identité et accès au salon"| user["User & Community"]
    service --> repository["MessageRepository"]
    repository --> postgres[("PostgreSQL messages")]
    service --> publisher["MessageEventPublisher"]
    publisher --> redis[("Redis Pub/Sub")]
    redis --> sse["Service SSE"]
    sse --> front
```

Le front envoie ses requêtes à la passerelle, qui vérifie le jeton Firebase, applique la limite de débit et transmet la requête à Messaging. Messaging valide le jeton à son tour, puis contacte directement le service User à l'adresse `USER_SERVICE_URL`. [Rôle de la passerelle](../gateway/README.md) · [Client HTTP de Messaging](src/main/java/org/cychat/messaging/client/UserServiceClient.java)

| Appel de Messaging vers User | Utilité |
|---|---|
| `GET /api/v1/users/me` | Récupère l'UUID interne de l'utilisateur avec le jeton Firebase de la requête |
| `GET /internal/channels/{channelId}/members/{userId}` | Vérifie l'accès au salon et récupère le rôle et l'identifiant du serveur si l'accès est accordé |

Lors d'un envoi accepté, Messaging enregistre le texte avec l'UUID de l'auteur et celui du salon. Le front peut récupérer le pseudo et l'avatar de l'auteur auprès de User via `GET /api/v1/users?ids=...`. [Service Messaging](src/main/java/org/cychat/messaging/service/DefaultMessageService.java) · [API User & Community](../user/README.md)

## Modèle de données (`cychat-pg-messages`)

Flyway applique les migrations au démarrage. La [migration V1](src/main/resources/db/migration/V1__create_messages.sql) crée la table et l'index de l'historique. La [migration V2](src/main/resources/db/migration/V2__add_message_idempotency.sql) ajoute les colonnes d'idempotence et leur index unique partiel. Hibernate valide ensuite le schéma avec `spring.jpa.hibernate.ddl-auto=validate`.

```mermaid
erDiagram
    MESSAGES {
        uuid id PK
        uuid channel_id "UUID du salon"
        uuid author_id "UUID interne de l'auteur"
        varchar content "1 à 2000 caractères"
        timestamptz created_at
        varchar idempotency_key "Optionnelle, 64 caractères max"
        bytea idempotency_content_hash "Empreinte optionnelle du texte d'origine"
    }
```

`channel_id` et `author_id` sont des références logiques vers la base générale. Le service User contrôle ces références via HTTP. L'index `(channel_id, created_at DESC, id DESC)` sert à lire l'historique par salon. L'identifiant départage les messages qui ont la même date. [Requêtes du dépôt JPA](src/main/java/org/cychat/messaging/repository/MessageRepository.java)

## Endpoints principaux

### API publique avec jeton Firebase

| Méthode et route | Description |
|---|---|
| `GET /api/v1/channels/{channelId}/messages` | Lire l'historique du plus récent au plus ancien. `limit` vaut 50 par défaut et accepte de 1 à 100 |
| `POST /api/v1/channels/{channelId}/messages` | Envoyer un message avec un corps JSON contenant `content`. Renvoie `201` avec l'en-tête `Location` |
| `GET /api/v1/messages/{messageId}` | Récupérer un message par son UUID si l'utilisateur a accès au salon |
| `PATCH /api/v1/messages/{messageId}` | Remplacer le texte du message. Seul l'auteur peut le modifier s'il a accès au salon |
| `DELETE /api/v1/messages/{messageId}` | Supprimer un message. L'auteur ou un administrateur du serveur peut le faire s'il a accès au salon. Renvoie `204` |

Pour charger les messages plus anciens, transmettez le `nextCursor` de la page précédente dans le paramètre `before`. Une valeur `null` indique la fin de l'historique.

### Idempotence de l'envoi des messages

**Le backend prend en charge l'en-tête facultatif `Idempotency-Key`. Son intégration côté frontend est reportée.** Le frontend CyChat envoie actuellement les messages sans cette clé. Si le serveur enregistre un message mais que la réponse se perd, une nouvelle tentative peut donc créer un doublon.

Pour utiliser cette protection, le client génère une clé par nouvel envoi et réutilise la même clé avec le texte d'origine en cas de nouvelle tentative. Pour un même auteur et un même salon, le service renvoie alors le message existant dans sa version actuelle. Si le texte envoyé diffère du texte d'origine, le service renvoie `400`.

Lors de la première modification du texte d'un message créé avec une clé, le service conserve une empreinte SHA-256 du texte d'origine dans `idempotency_content_hash`. Il peut ainsi reconnaître la requête initiale même après plusieurs modifications. [Contrat de création](../../Documentation/api/messaging.yaml)

### Observabilité

- `GET /actuator/health` donne l'état du service.
- `GET /actuator/prometheus` expose les métriques collectées par Prometheus sous le nom `cychat-messaging`. [Configuration Prometheus locale](../../monitoring/prometheus/prometheus.local.yml)

## Sécurité et erreurs

Le client envoie `Authorization: Bearer <jeton Firebase>`. Messaging valide le JWT avec l'émetteur `https://securetoken.google.com/<FIREBASE_PROJECT_ID>` et l'audience `FIREBASE_PROJECT_ID`.

| Code | Cas courant |
|---|---|
| `400` | Texte vide, trop long, curseur invalide ou clé d'idempotence réutilisée avec un autre texte |
| `401` | Jeton Firebase absent, invalide ou expiré |
| `403` | Accès au salon refusé ou droits insuffisants sur le message |
| `404` | Salon ou message introuvable |
| `429` | Limite de débit atteinte sur la passerelle |
| `503` | Service temporairement indisponible, par exemple si User ne répond pas |

Le contrat décrit les réponses d'erreur au format `application/problem+json`. [Contrat OpenAPI](../../Documentation/api/messaging.yaml)

## Événements temps réel (Redis Pub/Sub)

Messaging publie `message.created`, `message.updated` et `message.deleted` sur le canal `cychat:events` par défaut. SSE écoute ce canal et transmet les événements aux clients concernés. Le canal est configurable via la propriété `cychat.redis.events-channel`. [Contrat SSE](../../Documentation/api/realtime.yaml)

Les événements de création et de modification contiennent le message complet. L'événement de suppression contient `id` et `channelId`. Un nouvel envoi avec la même clé d'idempotence peut republier `message.created`. Le publisher journalise les erreurs de publication Redis. [Modèle d'événement](src/main/java/org/cychat/messaging/event/MessageEvent.java) · [Publisher Redis](src/main/java/org/cychat/messaging/event/MessageEventPublisher.java)

## Développement local et tests

### Avec Docker Compose

Placez le fichier `.env` à la racine du dépôt. Pour utiliser les conteneurs locaux, configurez `PG_GENERAL_HOST=postgres-general` et `PG_MESSAGES_HOST=postgres-messages` avec le port `5432` pour les deux bases. Renseignez leurs noms, utilisateurs et mots de passe. Pour Redis, utilisez `REDIS_HOST=redis`, `REDIS_PORT=6379` et laissez `REDIS_PASSWORD` vide. Le projet Firebase doit correspondre à celui utilisé pour le jeton. [Modèle d'environnement](../../.env.example) · [Configuration Docker Compose](../../compose.yaml)

Depuis la racine du dépôt, lancez la passerelle et ses services dépendants.

```bash
docker compose --profile local-infra up -d --build gateway
```

La passerelle est accessible sur `localhost:8080`. Messaging écoute sur `localhost:8082` pour les vérifications directes.

### Avec Maven

Utilisez le JDK 25. Pour un lancement hors Docker, le fichier `.env` doit indiquer des hôtes PostgreSQL et Redis joignables depuis votre machine. Démarrez aussi User, accessible par défaut sur `http://localhost:8081`. Sur Clever Cloud, Messaging utilise les variables `POSTGRESQL_ADDON_*` lorsque les variables `PG_MESSAGES_*` correspondantes sont absentes. [Configuration Spring Boot](src/main/resources/application.properties)

Depuis la racine du dépôt, chargez la configuration avant de lancer Messaging.

```bash
set -a
source .env
set +a
cd CyChat_backend/messaging
PORT=8082 ./mvnw spring-boot:run
```

### Vérification rapide via la passerelle

Récupérez un jeton Firebase de test et l'UUID d'un salon dont vous êtes membre. Les routes `GET /api/v1/servers` et `GET /api/v1/servers/{serverId}/channels` permettent de retrouver cet UUID. [Obtenir un jeton de test](../gateway/README.md#vérification-rapide)

```bash
read -rsp 'Jeton Firebase : ' TOKEN
printf '\n'
read -rp 'UUID du salon : ' CHANNEL_ID
MESSAGES_URL="http://localhost:8080/api/v1/channels/$CHANNEL_ID/messages"

curl -i -H "Authorization: Bearer $TOKEN" "$MESSAGES_URL?limit=1"

curl -i -X POST "$MESSAGES_URL" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"content":"Bonjour depuis curl !"}'
```

### Tests automatisés

Depuis la racine du dépôt, lancez les tests du contrôleur, du service, du client HTTP et du modèle d'événement.

```bash
cd CyChat_backend/messaging
./mvnw -B test
```
