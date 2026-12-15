# `cychat-user` — User & Community Service

Microservice Spring Boot gérant les **utilisateurs**, **serveurs (communautés)**, **salons**, **membres/rôles**, ainsi que les endpoints internes de contrôle d'accès et la publication des événements communautaires sur Redis.

- **Stack :** Java 25, Spring Boot 4.2, Spring Data JPA, Flyway, Spring Security (OAuth2 Resource Server), Spring Data Redis
- **Base de données dédiée :** PostgreSQL (`cychat-pg-general`) — isolation stricte ([ADR-0003](../../Documentation/ADR/0003-deux-bases-de-donnees.md))
- **Contrat OpenAPI :** [`Documentation/api/user-community.yaml`](../../Documentation/api/user-community.yaml)

---

## Architecture interne

```mermaid
flowchart LR
    gw["Gateway / Client (Bearer JWT)"] --> sec["SecurityFilterChain (Validation JWT Firebase)"]
    msg["cychat-messaging / cychat-sse"] --> int_ctrl["InternalController (/internal/**)"]

    sec --> ctrl["REST Controllers (/api/v1/users, /servers, /channels)"]
    ctrl --> err["GlobalExceptionHandler (RFC 7807 ProblemDetail)"]

    ctrl --> svc["Couche Service (Règles métier, rôles, transactions)"]
    int_ctrl --> svc

    svc --> repo["Spring Data JPA Repositories"]
    repo --> pg[("PostgreSQL (cychat-pg-general)")]

    svc --> pub["RedisEventPublisher (AFTER_COMMIT)"]
    pub --> redis[("Redis Pub/Sub (cychat:events)")]
```

---

## Modèle de données (`cychat-pg-general`)

Le schéma est géré par Flyway ([`V1__init_schema.sql`](src/main/resources/db/migration/V1__init_schema.sql)) et validé au démarrage par Hibernate (`spring.jpa.hibernate.ddl-auto=validate`).

```mermaid
erDiagram
    USERS {
        uuid id PK "Identifiant interne partagé"
        varchar firebase_uid UK "Claim sub du JWT Firebase"
        varchar pseudo UK "3..32 chars"
        text avatar_url "Nullable"
        timestamptz created_at
    }

    SERVERS {
        uuid id PK
        varchar name "1..50 chars"
        varchar invite_code UK "Code généré + régénérable"
        timestamptz created_at
    }

    CHANNELS {
        uuid id PK
        uuid server_id FK "Unique (server_id, name)"
        varchar name "1..50 chars"
        timestamptz created_at
    }

    MEMBERS {
        uuid server_id PK, FK
        uuid user_id PK, FK
        varchar role "ADMIN | MEMBER"
        timestamptz joined_at
    }

    SERVERS ||--o{ CHANNELS : "contient"
    SERVERS ||--o{ MEMBERS : "possède"
    USERS ||--o{ MEMBERS : "appartient à"
```

---

## Endpoints principaux

### API publique (`/api/v1`, JWT Firebase requis)

| Domaine | Méthode & Route | Description |
|---|---|---|
| **Users** | `GET /api/v1/users/me` | Profil courant (création automatique au premier appel) |
| **Users** | `PATCH /api/v1/users/me` | Modifier son pseudo (`3..32`, `^[A-Za-z0-9_.-]+$`) ou son avatar (URL HTTP ou HTTPS, 2 048 caractères max). Une chaîne vide supprime l'avatar, `null` conserve sa valeur |
| **Users** | `GET /api/v1/users?ids=...` | Résolution batch de profils (1 à 50 UUID, ignore les inconnus) |
| **Servers** | `GET /api/v1/servers` | Lister mes serveurs avec `myRole` |
| **Servers** | `POST /api/v1/servers` | Créer un serveur (créateur `ADMIN` + salon `general` + code d'invitation) |
| **Servers** | `POST /api/v1/servers/join` | Rejoindre un serveur par `inviteCode` (idempotent) |
| **Servers** | `GET /api/v1/servers/{serverId}` | Détail d'un serveur (membre requis) |
| **Servers** | `POST /api/v1/servers/{serverId}/leave` | Quitter un serveur (`409` si dernier `ADMIN`) |
| **Servers** | `GET` / `POST /api/v1/servers/{serverId}/invite` | Lire / régénérer le code d'invitation (`ADMIN`) |
| **Channels** | `GET` / `POST /api/v1/servers/{serverId}/channels` | Lister (membre) / créer (`ADMIN`, nom unique → `409`) |
| **Channels** | `PATCH` / `DELETE /api/v1/channels/{channelId}` | Renommer / supprimer un salon (`ADMIN`) |
| **Members** | `GET /api/v1/servers/{serverId}/members` | Lister les membres et leurs rôles (membre) |
| **Members** | `PATCH` / `DELETE /api/v1/servers/{serverId}/members/{userId}` | Changer de rôle / retirer un membre (`ADMIN`, protège le dernier `ADMIN` → `409`) |

### API interne (inter-services, non exposée par la Gateway)

| Méthode & Route | Consommateur | Description |
|---|---|---|
| `GET /internal/channels/{channelId}/members/{userId}` | `cychat-messaging` | Renvoie `{ allowed: true, role, serverId }` pour un membre, `{ allowed: false }` pour un non-membre et `404` si le salon est introuvable |
| `GET /internal/users/{userId}/servers` | `cychat-sse` | Liste les UUID des serveurs dont l'utilisateur est membre |

### Observabilité (public)
- `GET /actuator/health`
- `GET /actuator/prometheus`

---

## Sécurité & Erreurs
- La passerelle limite les appels publics au service User à 20 requêtes par seconde et par utilisateur, avec une capacité de 40 requêtes en rafale. Elle renvoie `429` en cas de dépassement.
- **JWT Firebase :** validation stateless via JWKS, émetteur `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` et audience `aud == ${FIREBASE_PROJECT_ID}`.
- **Erreurs RFC 7807 :** toutes les erreurs métier (`400`, `403`, `404`, `409`) et de validation (`@Valid`) retournent `application/problem+json` (`ProblemDetail`).

## Événements temps réel (Redis Pub/Sub)
Publiés **après commit transactionnel** (`@TransactionalEventListener(AFTER_COMMIT)`) sur le canal Redis **`cychat:events`** au format :

```json
{
  "event": "channel.created",
  "serverId": "<uuid>",
  "data": { "id": "<uuid>", "serverId": "<uuid>", "name": "announcements" }
}
```

Événements émis : `channel.created`, `channel.updated`, `channel.deleted`, `member.joined`, `member.left`, `member.role_changed` (schémas dans [`Documentation/api/realtime.yaml`](../../Documentation/api/realtime.yaml)).

---

## Développement local & tests

```bash
# Depuis la racine du dépôt (après avoir placé .env)
set -a && source .env && set +a

# Lancer le service sur le port 8081
cd CyChat_backend/user
PORT=8081 ./mvnw spring-boot:run

# Exécuter les tests unitaires (sans dépendance BDD/Redis)
./mvnw -B test
```
