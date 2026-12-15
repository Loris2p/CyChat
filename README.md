# CyChat

Application de communication temps réel de type Discord construite en architecture microservices et déployée sur **Clever Cloud**.

## Architecture & composants

Tous les services et add-ons Clever Cloud sont regroupés dans la console sous le tag `project:cychat`.

| Composant | Dossier | Technologie / Runtime Clever Cloud | URL Clever Cloud | Add-ons liés |
|---|---|---|---|---|
| **Front-End** (`cychat-front`) | `CyChat_Front/` | Angular 22 / Static | [cychat-front](https://app-131e4df5-0d18-40b2-9f35-41313bd2fd3a.cleverapps.io) | — |
| **API Gateway** (`cychat-gateway`) | `CyChat_backend/gateway/` | Java 25, Spring Boot 4.2 (WebFlux) / Docker | [cychat-gateway](https://app-7a32ea9e-28aa-4aa3-b1cf-b3c6b219c2ce.cleverapps.io) | `cychat-redis`, `cychat-config` |
| **User & Community** (`cychat-user`) | `CyChat_backend/user/` | Java 25, Spring Boot 4.2 (Web) / Docker | [cychat-user](https://app-6aed67e8-1987-4108-82ad-4f8ca78bc0e7.cleverapps.io) | `cychat-pg-general` (BDD générale), `cychat-redis`, `cychat-config` |
| **Messaging** (`cychat-messaging`) | `CyChat_backend/messaging/` | Java 25, Spring Boot 4.2 (Web) / Docker | [cychat-messaging](https://app-a081fcae-1de9-4cd9-8f07-f9c1756569e5.cleverapps.io) | `cychat-pg-messages` (BDD messages), `cychat-redis`, `cychat-config` |
| **Real-Time SSE** (`cychat-sse`) | `CyChat_backend/sse/` | Java 25, Spring Boot 4.2 (WebFlux) / Docker | [cychat-sse](https://app-a29ba2e2-74a7-4ee0-9abe-d4d8ad49252d.cleverapps.io) | `cychat-redis`, `cychat-config` |
| **AI Moderation** (`cychat-ai-moderation`, santé et métriques uniquement) | `CyChat_backend/ai-moderation/` | Python 3.12, FastAPI / Docker | [cychat-ai-moderation](https://app-a54d6249-6fca-4b78-aca2-5cb7fe936a08.cleverapps.io) | `cychat-redis`, `cychat-config` |
| **Prometheus** (`cychat-prometheus`) | `monitoring/prometheus/` | Prometheus / Docker (port `9090`) | [cychat-prometheus](https://app-ee8a8334-b612-456e-b6df-f26984545342.cleverapps.io) | — |
| **Grafana** (`cychat-grafana`) | `monitoring/grafana/` | Grafana / Docker (port `3000`) | [cychat-grafana](https://app-05d3d035-c1d1-4d5f-906e-0f49d5b02ac5.cleverapps.io) | — |

### Isolation des données & communication
- **Séparation stricte des bases PostgreSQL** ([ADR-0003](Documentation/ADR/0003-deux-bases-de-donnees.md), [ADR-0004](Documentation/ADR/0004-technologie-base-messages.md)) : seul `cychat-user` accède à la base générale (`cychat-pg-general`), et seul `cychat-messaging` accède à la base des messages (`cychat-pg-messages`). Les références croisées utilisent uniquement des UUID internes.
- **Temps réel & événements** : l'add-on Redis unique (`cychat-redis`) assure la diffusion des événements vers `cychat-sse` via **Redis Pub/Sub**, le suivi de la présence et la limitation de débit de la Gateway.
- **Configuration partagée** : l'add-on `cychat-config` (*Configuration Provider*) injecte les variables communes (`FIREBASE_PROJECT_ID`, `CORS_ALLOWED_ORIGINS`, `*_SERVICE_URL`) dans les microservices backend.

### Documentation d'architecture & contrats d'API
- **ADR :**
  - [ADR-0001 : Front-end Angular](Documentation/ADR/0001-front-end-angular.md)
  - [ADR-0002 : Back-end Java / Spring Boot](Documentation/ADR/0002-back-end-java-spring-boot.md)
  - [ADR-0003 : Deux bases de données séparées](Documentation/ADR/0003-deux-bases-de-donnees.md)
  - [ADR-0004 : Technologie de la base des messages (PostgreSQL)](Documentation/ADR/0004-technologie-base-messages.md)
  - [ADR-0005 : Authentification externalisée avec Firebase](Documentation/ADR/0005-authentification-firebase.md)
  - [ADR-0006 : Stockage des fichiers (Cellar)](Documentation/ADR/0006-stockage-fichiers-cellar.md)
  - [ADR-0007 : Mise à jour en direct par SSE et Redis](Documentation/ADR/0007-mise-a-jour-en-direct-sse.md)
  - [ADR-0008 : Découpage en services et passerelle d'API](Documentation/ADR/0008-decoupage-service.md)
  - [ADR-0009 : Collecte et visualisation des métriques avec Prometheus et Grafana](Documentation/ADR/0009-observabilite-prometheus-grafana.md)
- **Spécifications OpenAPI :**
  - [user-community.yaml](Documentation/api/user-community.yaml)
  - [messaging.yaml](Documentation/api/messaging.yaml)
  - [realtime.yaml](Documentation/api/realtime.yaml)

## Dépendance externe : Firebase Authentication

Conformément à l'[ADR-0005](Documentation/ADR/0005-authentification-firebase.md), l'authentification est externalisée auprès de **Firebase Authentication** avec **Google** comme fournisseur OAuth 2.0 / OpenID Connect :
- Aucun mot de passe n'est stocké dans nos services.
- Le front-end gère le login OIDC/PKCE via le SDK Firebase.
- Le back-end valide les JWT émis par Firebase via son `FIREBASE_PROJECT_ID` (injecté depuis `cychat-config`) et l'émetteur OIDC `https://securetoken.google.com/<FIREBASE_PROJECT_ID>`.
- Les domaines autorisés (*Authorized domains*) dans la console Firebase doivent inclure `localhost` (développement) et le domaine Clever Cloud de `cychat-front`.

## Développement local

### Prérequis
- **Frontend :** Node.js 24 (ou 22+) et npm
- **Microservices Java :** JDK 25 (Maven Wrapper `./mvnw` inclus dans chaque service)
- **AI Moderation :** Python 3.12+
- **Secrets & variables d'env :** fournis par l'administrateur Clever Cloud (aucun accès à la console Clever Cloud requis pour coder)

### Utiliser les secrets et variables en local (sans accès Clever Cloud)
Ne committez **jamais** de fichier `.env`, de clé privée Firebase ni de `.clever.json` (`.env`, `.env.*` et `.clever.json` sont ignorés dans `.gitignore` ; seul [`.env.example`](.env.example) est versionné comme modèle vide).

1. **Récupérer le `.env` unique auprès de l'administrateur :** demandez à l'administrateur Clever Cloud (Loris) le fichier `.env` prêt à l'emploi (transmis hors Git) et placez-le à la racine du dépôt sous le nom `.env`.
   - Pour éviter toute collision entre les deux PostgreSQL en local, ce fichier utilise `PG_GENERAL_*` (pour `user`) et `PG_MESSAGES_*` (pour `messaging`).
   - Les `application.properties` des microservices sont **déjà pré-configurés** avec le fallback automatique `${PG_GENERAL_*:${POSTGRESQL_ADDON_*}}` et `${PG_MESSAGES_*:${POSTGRESQL_ADDON_*}}` : votre code fonctionne à l'identique en local et sur Clever Cloud.
2. **Charger `.env` avant de lancer le service :**
   - **Linux / macOS (`bash` / `zsh`) :**
     ```bash
     set -a && source .env && set +a
     ```
   - **Windows (`PowerShell`) :**
     ```powershell
     Get-Content .env | ForEach-Object { if ($_ -match '^([^#=]+)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1].Trim(), $matches[2].Trim().Trim('"'), 'Process') } }
     ```
   - **IntelliJ IDEA :** dans *Run / Debug Configurations → Environment variables*, sélectionnez le fichier `.env` à la racine.
   - **Python (`ai-moderation`) :**
     ```bash
     uvicorn app.main:app --reload --port 8080 --env-file ../../.env
     ```

> **Piège JDBC PostgreSQL sur Clever Cloud :** dans `application.properties`, ne passez jamais `${POSTGRESQL_ADDON_URI}` directement à `spring.datasource.url` (format non JDBC). Les services `user` et `messaging` utilisent déjà les variables séparées (`*_HOST`, `*_PORT`, `*_DB`, `*_USER`, `*_PASSWORD`).

### Lancer un service localement
- **Frontend :**
  ```bash
  cd CyChat_Front
  npm ci
  node scripts/generate-env.mjs
  # Renseignez firebase.apiKey dans src/environments/environment.ts si nécessaire.
  npm start
  ```
- **Microservice Java (`gateway`, `user`, `messaging`, `sse`) :**
  ```bash
  cd CyChat_backend/<service>
  ./mvnw spring-boot:run
  # Pour lancer plusieurs services Java en même temps, surchargez PORT :
  # PORT=8081 ./mvnw spring-boot:run
  ```
- **AI Moderation (Python / FastAPI) :**
  ```bash
  cd CyChat_backend/ai-moderation
  pip install -r requirements.txt
  uvicorn app.main:app --reload --port 8080
  ```

## Workflow Git & CI/CD

La branche `main` est protégée par le ruleset **`main-protect`** :
1. Créez une branche depuis `main` et ouvrez une **Pull Request** vers `main`.
2. Le workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) vérifie automatiquement le build Angular, les tests des 4 services Java, la syntaxe Python et les images/configurations de monitoring.
3. Après merge sur `main`, le workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) détecte les dossiers modifiés et déploie **uniquement les applications Clever Cloud concernées**.

Pour forcer un déploiement manuel d'un service précis ou de toute la plateforme :
```bash
gh workflow run deploy.yml -f target=all
# ou : front | gateway | user | messaging | sse | ai-moderation | prometheus | grafana
```

## Observabilité

- Chaque microservice expose :
  - `GET /actuator/health` (statut de santé)
  - `GET /actuator/prometheus` (métriques au format Prometheus)

### En local avec Docker Compose

À la racine du dépôt, créez `.env` à partir du modèle si nécessaire (`cp .env.example .env`). Renseignez `FIREBASE_PROJECT_ID` et les paramètres des deux bases. Pour le profil `local-infra`, utilisez `PG_GENERAL_HOST=postgres-general` et `PG_MESSAGES_HOST=postgres-messages` (port `5432` pour les deux), ainsi que `REDIS_HOST=redis` et `REDIS_PORT=6379`, sans mot de passe Redis.

La commande suivante lance les quatre services Java, les deux bases PostgreSQL, Redis, Prometheus et Grafana.

```bash
docker compose --profile local-infra up --build
```

Prometheus est accessible sur [http://localhost:9090](http://localhost:9090) et Grafana sur [http://localhost:3000](http://localhost:3000). La configuration locale [`monitoring/prometheus/prometheus.local.yml`](monitoring/prometheus/prometheus.local.yml) collecte les services backend du Compose.

### En production sur Clever Cloud

- **[`cychat-prometheus`](https://app-ee8a8334-b612-456e-b6df-f26984545342.cleverapps.io)** collecte automatiquement les 5 microservices en HTTPS selon [`monitoring/prometheus/prometheus.yml`](monitoring/prometheus/prometheus.yml).
- **[`cychat-grafana`](https://app-05d3d035-c1d1-4d5f-906e-0f49d5b02ac5.cleverapps.io)** charge automatiquement la datasource Prometheus au démarrage via [`monitoring/grafana/provisioning/datasources/prometheus.yml`](monitoring/grafana/provisioning/datasources/prometheus.yml) et la variable `PROMETHEUS_URL`.
