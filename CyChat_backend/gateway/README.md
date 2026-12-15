# `cychat-gateway` - Passerelle d'API

Point d'entrée unique de CY Chat. Le front Angular n'appelle que la gateway, qui vérifie le jeton Firebase, applique le CORS et la limitation de débit, puis route chaque requête vers le bon microservice.

- **Stack :** Java 25, Spring Boot 4.2, Spring Cloud Gateway (serveur réactif WebFlux, Spring Cloud 2026.0), Spring Security (OAuth2 Resource Server), Spring Data Redis réactif
- **Contrats d'API :** [`Documentation/api/`](../../Documentation/api/) (`user-community.yaml`, `messaging.yaml`, `realtime.yaml`)
- **Décisions d'architecture :** [`Documentation/ADR/`](../../Documentation/ADR/)

---

## Rôle et architecture

```mermaid
flowchart LR
    front["Front Angular"] -->|"HTTPS + Bearer JWT"| gw

    subgraph gw["Gateway (:8080)"]
        direction TB
        cors["CORS"] --> sec["Validation JWT Firebase"] --> rl["Limitation de débit"] --> route["Routage"]
    end

    sec -. "clés publiques (JWKS)" .-> fb[("Google / Firebase")]
    rl <--> redis[("Redis")]

    route --> user["cychat-user"]
    route --> msg["cychat-messaging"]
    route --> sse["cychat-sse (temps réel)"]
```

La gateway :
- **valide le jeton** Firebase avant de laisser passer une requête;
- **gère le CORS** à un seul endroit;
- **limite le débit** par utilisateur grâce à Redis;
- **route** vers les services en ne laissant passer que les routes listées ci-dessous;
- **uniformise les erreurs** au format RFC 7807 et produit des journaux JSON en production.

Elle ne possède aucune base de données métier. Les compteurs de limitation de débit sont stockés dans Redis.

---

## Routes exposées

Les chemins ne sont pas réécrits : chaque service sert déjà le préfixe `/api/v1`. Les endpoints inter-services (`/internal/**`) ne sont pas exposés par la gateway.

| Chemin | Méthodes | Service | Limite (requêtes/s, rafale) |
|---|---|---|---|
| `/api/v1/users/**` | toutes | User & Community | 20, 40 |
| `/api/v1/servers/**` | toutes | User & Community | 20, 40 |
| `/api/v1/channels/{id}` | toutes | User & Community | 20, 40 |
| `/api/v1/channels/{id}/messages` | `GET` | Messaging | 20, 40 |
| `/api/v1/channels/{id}/messages` | `POST` | Messaging | 5, 10 |
| `/api/v1/messages/{id}` | `GET` | Messaging | 20, 40 |
| `/api/v1/messages/{id}` | `PATCH` | Messaging | 5, 10 |
| `/api/v1/messages/{id}` | `DELETE` | Messaging | 5, 10 |
| `/api/v1/stream/**` | toutes | Real-Time (SSE) | 2, 5  |
| `/api/v1/presence/**` | toutes | Real-Time (SSE) | 2, 5 |

`/channels/{id}` (User & Community) et `/channels/{id}/messages` (Messaging) ne se chevauchent pas : le joker `*` ne correspond qu'à un seul segment de chemin.

La limitation est comptée **par utilisateur** ou, à défaut, par adresse IP. Au-delà de la limite, la gateway répond `429` avec les en-têtes `X-RateLimit-*`.

---

## Sécurité

- Toute requête sous `/api/v1/**` exige l'en-tête `Authorization: Bearer <jeton Firebase>`. Sans jeton valide, la gateway répond `401` sans solliciter le service.
- Le jeton est vérifié avec les clés publiques de Google : signature, expiration, émetteur `https://securetoken.google.com/<FIREBASE_PROJECT_ID>` et audience égale à `FIREBASE_PROJECT_ID`. Aucun secret ni compte de service n'est nécessaire.
- Le jeton est **transmis tel quel** aux services. User et Messaging le valident à leur tour. SSE vérifie la forme de l'en-tête Bearer. La correspondance entre l'identifiant Firebase et l'UUID interne de l'utilisateur est faite par le service User & Community.
- Les pré-vérifications CORS sont traitées par la gateway sans jeton. Origines autorisées : variable `CORS_ALLOWED_ORIGINS`.

### Format des erreurs

La gateway utilise `application/problem+json` (RFC 7807) pour les exceptions qu'elle traite et les réponses d'erreur sans corps ni type de contenu.

```json
{
  "type": "about:blank",
  "title": "Unauthorized",
  "status": 401,
  "detail": "Jeton d'authentification manquant, invalide ou expiré.",
  "instance": "/api/v1/users/me",
  "requestId": "45fb0407-2"
}
```

| Code | Cas |
|---|---|
| `401` | Jeton absent, invalide ou expiré |
| `403` | Origine CORS refusée |
| `404` | Aucune route correspondante |
| `429` | Limite de débit dépassée |
| `503` / `504` | Service en aval indisponible ou trop lent |

Les erreurs déjà formatées par les services (par exemple `409`) passent telles quelles.

---

## Observabilité

| Endpoint | Accès | Contenu |
|---|---|---|
| `GET /actuator/health` | public | état de santé de la gateway |
| `GET /actuator/prometheus` | public | métriques au format Prometheus |

Tout le reste d'Actuator est bloqué. Avec le profil `prod`, les journaux sont écrits au format JSON, un objet par ligne.

---

## Configuration (variables d'environnement)

| Variable | Défaut | Rôle |
|---|---|---|
| `FIREBASE_PROJECT_ID` | — (obligatoire) | Projet Firebase : sert à valider l'émetteur et l'audience des jetons |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:4200` | Origines autorisées, séparées par des virgules |
| `USER_SERVICE_URL` | `http://localhost:8081` | URL du service User & Community |
| `MESSAGING_SERVICE_URL` | `http://localhost:8082` | URL du service Messaging |
| `SSE_SERVICE_URL` | `http://localhost:8083` | URL du service Real-Time |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | `localhost`, `6379`, vide | Redis (limitation de débit) |
| `PORT` | `8080` | Port d'écoute |
| `SPRING_PROFILES_ACTIVE` | — | `prod` active les journaux JSON |

`MODERATION_SERVICE_URL` figure dans le `.env` mais n'est pas utilisée : la modération n'a pas de route (fonctionnalité documentée uniquement). Un modèle de configuration est fourni dans [`.env.example`](../../.env.example) ; le vrai `.env` ne doit **jamais** être commité.

---

## Lancer la gateway

### Avec Docker Compose (recommandé)

Depuis la racine du dépôt, après `cp .env.example .env` et renseigné `FIREBASE_PROJECT_ID` :

```bash
# Bases et Redis en conteneurs locaux
docker compose --profile local-infra up --build

# ou : bases et Redis du cloud (valeurs du .env)
docker compose up --build
```

La gateway est alors disponible sur `http://localhost:8080`.

### En local, sans Docker

```bash
# Depuis la racine du dépôt (là où se trouve le .env)
set -a && source .env && set +a

cd CyChat_backend/gateway
./mvnw spring-boot:run
```

Sans variables `*_SERVICE_URL`, la gateway cible les services sur `localhost:8081` à `8083`. Les variables doivent être chargées **dans le même terminal** que `spring-boot:run`.

### Vérification rapide

```bash
curl -i localhost:8080/actuator/health          # 200
curl -i localhost:8080/api/v1/users/me          # 401 (problem+json) sans jeton
curl -i -H "Authorization: Bearer $TOKEN" localhost:8080/api/v1/users/me   # 200 : profil
```

Pour obtenir un jeton de test : copier [`dev/get-token.example.html`](dev/get-token.example.html) en `dev/get-token.html`, y renseigner la configuration web du projet Firebase, puis la servir (`cd dev && python3 -m http.server 5000`) et se connecter avec Google. Le jeton est valable environ une heure. `dev/get-token.html` n'est pas versionné.

---

## Tests

```bash
./mvnw test
```

18 tests, sans dépendance externe (ni Redis, ni services, ni Firebase) :
- **Routage et sécurité** (`GatewayRoutingTest`) : la gateway démarre avec de faux services en aval et un décodeur de jeton de test. Elle vérifie que chaque chemin atteint le bon service, que le jeton est transmis, que `/internal/**` n'est pas exposé, que les erreurs `401` et `404` sont au format `problem+json` et que le CORS accepte ou refuse les origines.
- **Erreurs** (`ProblemJsonWebFilterTest`, `ProblemExceptionHandlerTest`) : les réponses `401` et `429`, et les exceptions (`404`, `503`, `500`), sont converties en `problem+json`, sans fuite de détail interne.

---
