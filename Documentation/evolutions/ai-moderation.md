# Évolution proposée : modération IA locale

> **Statut : proposition d’architecture — non implémentée.** Ce document décrit
> une intégration possible de la modération des messages texte à CyChat. Il ne
> décrit pas une fonctionnalité actuellement disponible.

Ce fichier est placé dans `Documentation/evolutions/` : les décisions déjà
adoptées ou proposées sont numérotées dans `Documentation/ADR/`, tandis que les
contrats REST existants sont regroupés dans `Documentation/api/`. La présente
évolution précise un flux transversal qui reste à concevoir et à développer ;
elle ne constitue pas un nouvel ADR accepté.

## 1. Contexte, périmètre et choix d’inférence

### État actuel

Le service `ai-moderation` est aujourd’hui un squelette FastAPI. Son
[`main.py`](../../CyChat_backend/ai-moderation/app/main.py) expose seulement
`GET /actuator/health` et `GET /actuator/prometheus`. Le fichier
[`requirements.txt`](../../CyChat_backend/ai-moderation/requirements.txt)
déclare FastAPI, Uvicorn, `prometheus-client` et `redis`, mais ne déclare ni
librairie d’inférence ni modèle. Le
[`Dockerfile`](../../CyChat_backend/ai-moderation/Dockerfile) construit une
image Python 3.12 contenant l’application, pas un modèle.

Le service n’est pas lancé par le
[`compose.yaml`](../../compose.yaml), et aucune route vers lui n’est définie
dans [`gateway/application.yml`](../../CyChat_backend/gateway/src/main/resources/application.yml).
`MODERATION_SERVICE_URL` existe dans
[`gateway/application.properties`](../../CyChat_backend/gateway/src/main/resources/application.properties),
mais n’est pas utilisée par une route Gateway.

Le périmètre proposé est la classification des **messages texte** pour
repérer toxicité, harcèlement, spam et catégories de contenu interdit définies
par la politique CyChat. La modération d’images et de pièces jointes est hors
périmètre : le service Media prévu par
[`ADR-0006`](../ADR/0006-stockage-fichiers-cellar.md) n’est pas développé.

### Inférence locale

Le modèle est chargé dans le processus `ai-moderation` et exécuté sur CPU,
sans appel à un service d’inférence ou à un LLM externe. Une première
implémentation pourrait convertir un modèle de classification léger en ONNX,
puis le quantifier après mesure de qualité et de latence. Le choix du modèle,
ses seuils et ses catégories restent à évaluer ; aucun modèle précis n’est
actuellement approuvé par le dépôt.

Avantages visés : le texte ne quitte pas l’infrastructure CyChat pour
l’inférence, absence de coût par requête auprès d’un fournisseur externe,
latence plus prévisible et possibilité de fonctionner sans API distante.
Contraintes : consommation CPU/RAM par réplica, temps de chargement initial,
distribution et mise à jour contrôlées des poids, et qualité potentiellement
inférieure à un grand modèle généraliste — notamment pour l’argot, le
multilinguisme, l’ironie et le contexte conversationnel.

Les poids du modèle ne devraient pas être committés dans Git. Ils peuvent être
fournis comme artefact versionné (version et empreinte cryptographique
contrôlées), monté en lecture seule ou incorporé à une image construite depuis
un registre d’artefacts maîtrisé. Une fois l’artefact fourni, l’inférence à
l’exécution n’appelle aucun service tiers. Le chemin du modèle, sa version,
les seuils et les limites de threads doivent être configurables.

### Mode retenu : asynchrone après publication

Le choix proposé est une **modération asynchrone post-publication** : le
message est persisté et l’envoi REST répond sans attendre l’inférence. Le
service de messagerie ne dépend donc pas de la disponibilité ou du temps de
calcul du modèle pour accepter un message. Cela évite d’ajouter le temps
d’inférence à la latence du `POST` existant
([`MessageController`](../../CyChat_backend/messaging/src/main/java/org/cychat/messaging/controller/MessageController.java)).

Compromis explicite : un message `PENDING` peut être visible pendant la fenêtre
entre sa publication et le verdict. Le client devrait signaler cet état ;
`BLOCKED` doit ensuite retirer le contenu de la conversation. Une
pré-modération synchrone réduirait cette fenêtre, mais couplerait la disponibilité
de l’envoi à l’inférence et allongerait la requête. Le choix asynchrone ne
garantit donc pas qu’un contenu problématique ne soit jamais vu.

## 2. Architecture cible et flux

Les services déjà présents sont le Gateway, Messaging, SSE et Redis. Le
Gateway route actuellement vers User, Messaging et SSE ; Messaging publie
actuellement les événements de chat sur Redis Pub/Sub via
[`MessageEventPublisher`](../../CyChat_backend/messaging/src/main/java/org/cychat/messaging/event/MessageEventPublisher.java),
et SSE les relaie aux clients avec
[`RedisEventSubscriber`](../../CyChat_backend/sse/src/main/java/org/cychat/sse/service/RedisEventSubscriber.java).
Le flux ci-dessous est une proposition d’évolution, pas la topologie actuelle.

```mermaid
flowchart LR
    FE[Front Angular] -->|HTTPS + Firebase Bearer| GW[Gateway]
    GW -->|REST POST message| MSG[Messaging]
    MSG -->|transaction| PG[(PostgreSQL messages)]
    MSG -->|outbox après commit| DISP[Dispatcher d'outbox]
    DISP -->|XADD cychat:moderation:requests| RS[(Redis Stream)]
    RS -->|Consumer Group at-least-once| AI[ai-moderation worker]
    AI -->|modèle local CPU / ONNX| MODEL[Modèle chargé en mémoire]
    AI -->|POST résultat interne| MSG
    MSG -->|transaction : statut + événement| PG
    MSG -->|Redis Pub/Sub cychat:events| SSE[SSE]
    SSE -->|message.moderated / message.deleted| FE
```

Le dispatcher d’outbox peut être un composant de fond dans le processus
Messaging ; il ne nécessite pas un nouveau service. Le modèle reste dans
`ai-moderation`, qui combine un worker Redis Streams et le serveur HTTP de
santé/métriques FastAPI.

Flux proposé :

1. `POST /api/v1/channels/{channelId}/messages` conserve les validations et
   vérifications d’accès actuelles de
   [`DefaultMessageService`](../../CyChat_backend/messaging/src/main/java/org/cychat/messaging/service/DefaultMessageService.java).
   Dans une transaction PostgreSQL, Messaging insère le message avec
   `moderation_status = PENDING`, sa révision de contenu, et un événement
   d’outbox.
2. Après commit, le client reçoit la réponse REST et l’événement
   `message.created` existant est enrichi de `moderationStatus: "PENDING"`.
   L’outbox est publié sous forme d’entrée Redis Stream. Une panne entre
   commit et publication ne perd ainsi pas la demande : le dispatcher peut la
   reprendre.
3. Un consumer `ai-moderation` lit le stream dans un Consumer Group, effectue
   l’inférence locale, puis appelle le endpoint interne de résultat de
   Messaging.
4. Messaging vérifie que le message existe encore et que sa révision et son
   empreinte de contenu correspondent à la demande. Dans une transaction, il
   applique le verdict si celui-ci est encore pertinent, puis ajoute un
   événement de résultat à publier sur `cychat:events`.
5. Après commit, Messaging publie `message.moderated` pour tous les verdicts.
   Pour `BLOCKED`, il publie ensuite `message.deleted` afin que le client
   retire le contenu déjà affiché. La ligne peut être conservée avec son statut
   `BLOCKED` pour l’audit ; les lectures normales ne la retournent pas.
6. Le worker acquitte l’entrée par `XACK` seulement après un résultat appliqué,
   reconnu comme doublon/obsolète, ou placé en dead-letter selon la politique
   d’échec. SSE continue d’utiliser Pub/Sub pour le push navigateur ; le stream
   n’est pas un remplacement de ce canal temps réel.

## 3. Données, événements et endpoint interne

### Évolution PostgreSQL proposée

Ajouter une migration Flyway
`CyChat_backend/messaging/src/main/resources/db/migration/V3__add_message_moderation.sql`.
Exemple de colonnes pour `messages` :

```sql
ALTER TABLE messages
    ADD COLUMN moderation_status VARCHAR(16) NOT NULL DEFAULT 'APPROVED'
        CHECK (moderation_status IN ('PENDING', 'APPROVED', 'FLAGGED', 'BLOCKED')),
    ADD COLUMN moderation_score DOUBLE PRECISION,
    ADD COLUMN moderation_reason VARCHAR(64),
    ADD COLUMN moderated_at TIMESTAMPTZ,
    ADD COLUMN moderation_revision BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN moderation_model_version VARCHAR(128);

CREATE INDEX idx_messages_channel_visible
    ON messages (channel_id, created_at DESC, id DESC)
    WHERE moderation_status IN ('PENDING', 'APPROVED', 'FLAGGED');
```

Le défaut `APPROVED` conserve l’affichage des messages historiques lors de la
migration ; le code d’insertion doit explicitement fixer `PENDING` pour les
nouveaux messages. Chaque modification de contenu incrémente
`moderation_revision`, remet le statut à `PENDING` et crée une nouvelle demande
d’outbox. `moderation_score` est borné à `[0,1]` par validation applicative ou
contrainte DB. Le score et la raison sont absents pour les lignes jamais
traitées.

Pour fermer la fenêtre de perte entre commit PostgreSQL et `XADD`, créer aussi
une table outbox dans cette migration, ou dans une migration distincte. Champs
minimaux proposés : `id UUID PRIMARY KEY`, `event_type`, `aggregate_id`,
`payload JSONB`, `created_at`, `published_at`, `attempts`. Le dispatcher prend
les entrées non publiées de manière concurrente et les marque publiées après
un `XADD` confirmé. La transaction qui crée le message insère aussi la ligne
d’outbox.

### Entrée Redis Stream

Redis Streams stocke une map de champs. Proposition : champs `event` et
`payload`, où `payload` contient le JSON suivant :

```json
{
  "schemaVersion": 1,
  "correlationId": "c1d9e643-3dd7-4ab2-a283-17ee7f703d3d",
  "messageId": "a2f9ccf9-46d4-48d3-8f36-b8fd801791e1",
  "messageRevision": 3,
  "serverId": "173950c5-918c-4f34-8832-c454204199cd",
  "channelId": "b7ee5650-74f9-4c63-b65d-bf20ee4a94dd",
  "authorId": "8da08d95-c419-4e31-bba0-79a561c7b668",
  "contentHash": "sha256:4d967...",
  "content": "Texte du message à classifier",
  "createdAt": "2026-12-14T14:00:00Z"
}
```

Le champ Redis `event` vaut `message.moderation.requested`. Le stream proposé
est `cychat:moderation:requests`, le groupe `cychat-ai-moderation`. Le texte
est nécessaire à l’inférence et constitue une donnée sensible : accès Redis
restreint, chiffrement réseau, rétention limitée et absence de texte brut dans
les logs. `contentHash` et `messageRevision` permettent de détecter une
modification concurrente.

### Résultat de modération

Le worker appelle `POST /internal/messages/{messageId}/moderation` sur
Messaging avec :

```json
{
  "correlationId": "c1d9e643-3dd7-4ab2-a283-17ee7f703d3d",
  "messageRevision": 3,
  "contentHash": "sha256:4d967...",
  "status": "FLAGGED",
  "score": 0.87,
  "reason": "HARASSMENT",
  "modelVersion": "cychat-text-moderation-1.0.0",
  "moderatedAt": "2026-12-14T14:00:00.420Z"
}
```

`status` est l’un de `APPROVED`, `FLAGGED`, `BLOCKED`. `reason` est une
catégorie stable, par exemple `TOXICITY`, `HARASSMENT`, `SPAM` ou
`PROHIBITED_CONTENT`, et non une explication libre générée par le modèle.
`score` représente le score de décision retenu ; les seuils séparant
`APPROVED`, `FLAGGED` et `BLOCKED` doivent être mesurés et configurables.

L’opération doit être idempotente. Réponse `200 application/json` :

```json
{
  "applied": true,
  "disposition": "APPLIED"
}
```

`disposition` peut aussi valoir `DUPLICATE` ou `STALE`; ces résultats
terminaux permettent au worker d’acquitter le stream sans réappliquer le
verdict. Un message supprimé peut répondre `404`, traité comme terminal par le
worker. Les erreurs de validation et d’authentification utilisent
`application/problem+json` avec `ProblemDetail` (RFC 9457) ; par exemple
`400` pour une requête invalide, `401/403` pour un appel interne non autorisé
et `503` si le résultat ne peut être persisté. Les réponses temporaires `5xx`
ne doivent pas être acquittées.

### Événements publiés vers SSE

Les événements de sortie gardent l’enveloppe déjà consommée par SSE :
`event`, `serverId`, `data`.

```json
{
  "event": "message.moderated",
  "serverId": "173950c5-918c-4f34-8832-c454204199cd",
  "data": {
    "id": "a2f9ccf9-46d4-48d3-8f36-b8fd801791e1",
    "channelId": "b7ee5650-74f9-4c63-b65d-bf20ee4a94dd",
    "moderationStatus": "BLOCKED",
    "moderationScore": 0.99,
    "moderationReason": "THREAT",
    "moderatedAt": "2026-12-14T14:00:00.420Z"
  }
}
```

Pour `BLOCKED`, événement suivant :

```json
{
  "event": "message.deleted",
  "serverId": "173950c5-918c-4f34-8832-c454204199cd",
  "data": {
    "id": "a2f9ccf9-46d4-48d3-8f36-b8fd801791e1",
    "channelId": "b7ee5650-74f9-4c63-b65d-bf20ee4a94dd"
  }
}
```

Le front doit ajouter `message.moderated` à son union de types et à
`KNOWN_EVENT_TYPES` dans
[`sse.service.ts`](../../CyChat_Front/src/app/core/realtime/sse.service.ts).
Il doit afficher l’état `PENDING`, traiter `FLAGGED` selon la politique
produit, et retirer le message sur `message.deleted`. Le contrat
[`realtime.yaml`](../api/realtime.yaml) doit documenter ces événements ; le
contrat Messaging doit documenter `moderationStatus` dans la réponse message.

## 4. Résilience, concurrence et dimensionnement

### Pourquoi Redis Streams plutôt que Pub/Sub pour le travail

Le Pub/Sub actuellement utilisé par Messaging et SSE est éphémère : un
consommateur absent ne reçoit pas les publications manquées. Il n’offre ni
pending entries ni acquittement de traitement. Ce comportement convient au
push temps réel best-effort, pas à une tâche qui doit être reprise si le worker
redémarre ou est saturé.

Le Consumer Group Redis Streams permet de distribuer les entrées entre
plusieurs workers, de suivre les entrées non acquittées et de les reprendre.
Le contrat reste **at-least-once**, pas exactly-once. Après redémarrage, un
worker reprend les pending entries avec `XAUTOCLAIM` (Redis 7 est utilisé par
le Compose local) et acquitte avec `XACK` seulement après traitement terminal.

Un Stream seul ne garantit toutefois pas la persistance : le Redis local du
[`compose.yaml`](../../compose.yaml) n’a pas de volume ni de configuration AOF
visible. L’outbox PostgreSQL rend les demandes republiables après perte du
Stream ; en production, configurer aussi la persistance et la politique de
rétention Redis adaptées. Ne supprimer/trim les entrées qu’après acquittement
et selon une rétention définie.

### Idempotence et concurrence

- L’identité logique d’une demande est `(messageId, messageRevision,
  contentHash)`. Le résultat contient les mêmes valeurs.
- Messaging applique le verdict par mise à jour conditionnelle : message
  existant, révision identique, empreinte identique et statut encore
  `PENDING`. Si une édition a incrémenté la révision, le résultat est `STALE`
  et ne remplace pas le nouveau statut.
- Une suppression entre publication et callback rend le résultat obsolète :
  l’absence de ligne est terminale, pas une erreur à retenter indéfiniment.
- Un doublon de callback ne répète ni sanction ni événement : la première
  transition de statut gagne ; les suivantes renvoient `DUPLICATE`.
- Les éditions remettent le message en `PENDING` et créent une nouvelle
  demande. Les événements et callbacks doivent conserver `correlationId` et
  révision pour suivre cette course.

### Échecs et back-pressure

Pour les erreurs transitoires (Redis, callback HTTP indisponible), conserver
l’entrée pending et retenter avec backoff exponentiel et jitter, par exemple
`min(base × 2^attempt, maxDelay) + jitter`, avec maximum de tentatives défini
par configuration. Après `N` échecs, écrire une entrée dans
`cychat:moderation:dead-letter` (stream d’origine, ID, tentative, catégorie
d’erreur, horodatage) puis acquitter l’original. Restreindre l’accès et fixer
une rétention à la dead-letter ; éviter d’y recopier le texte si sa présence
n’est pas nécessaire au diagnostic. Une erreur de modèle persistante ou un
payload invalide ne doit pas bloquer éternellement le groupe.

L’inférence CPU est bornée : une seule charge du modèle par processus, nombre
de threads ONNX défini selon les cœurs alloués, file locale bornée et
concurrence limitée (sémaphore ou pool d’exécution). Ne pas créer un thread par
entrée. Les micro-batchs sont une optimisation ultérieure, uniquement s’ils
respectent la latence visée. Ajouter des réplicas augmente le parallélisme :
les membres d’un même Consumer Group se partagent les entrées ; chaque
réplica supporte toutefois sa propre empreinte mémoire du modèle.

## 5. Sécurité, observabilité et cycle de vie

### Sécurité interservices et artefact

- Ne pas ajouter de route publique Gateway vers le worker. Le service
  `ai-moderation` n’a besoin que d’accéder au Redis Stream et d’appeler
  l’endpoint interne Messaging.
- Ne pas ouvrir les routes `/internal/**` par défaut. Dans le service User,
  `SecurityConfig` autorise actuellement ce préfixe ; ce constat concerne le
  service User existant et ne doit pas être copié pour la nouvelle route.
- Authentifier worker → Messaging par identité de service (jeton court signé,
  mTLS ou mécanisme équivalent), vérifier l’autorisation propre à cet endpoint
  et garder le trafic sur un réseau interne. Ne pas réutiliser un JWT utilisateur.
- Le Compose racine publie les ports des services backend ; pour cette
  évolution, ne pas publier le port `ai-moderation` à l’hôte en production.
  L’ajouter au Compose sur le seul réseau privé, avec ses variables et
  dépendances explicites.
- Ne pas versionner les poids du modèle dans Git. Vérifier version et
  checksum de l’artefact, charger en lecture seule et documenter licence,
  provenance, taille et procédure de mise à jour/retour arrière.

### Métriques et logs

`ai-moderation` expose déjà `/actuator/prometheus`, mais uniquement les
métriques Prometheus génériques de la bibliothèque dans le code actuel.
Ajouter notamment :

| Métrique proposée | Type / labels |
|---|---|
| `moderation_inference_duration_seconds` | Histogramme de latence d’inférence |
| `moderation_messages_total` | Counter par verdict (`APPROVED`, `FLAGGED`, `BLOCKED`, `ERROR`) |
| `moderation_inference_in_flight` | Gauge de traitements actifs |
| `moderation_model_loaded` | Gauge readiness modèle |
| `moderation_consumer_lag` | Gauge d’entrées en attente/retard du groupe Redis |
| `moderation_retries_total` | Counter par catégorie d’erreur et tentative terminale |

Calculer les p50/p95/p99 depuis l’histogramme Prometheus ; ne pas créer un
label par `messageId`, utilisateur ou `correlationId` (cardinalité non bornée).
Ajouter des logs structurés avec `correlationId`, `messageId`, ID Stream,
tentative, verdict et version modèle. **Ne pas journaliser le texte brut** ni
les en-têtes d’authentification en production.

### Santé et arrêt

Le `/actuator/health` actuel répond `UP` sans vérifier modèle ou Redis. Séparer
les notions :

- **Liveness** : processus Python vivant et event loop fonctionnelle ; ne pas
  tuer le conteneur uniquement parce que Redis est temporairement indisponible.
- **Readiness** : modèle chargé et validé, connexion Redis opérationnelle et
  Consumer Group prêt. Ne recevoir aucune entrée avant readiness.

Le chargement du modèle se fait dans le lifespan FastAPI au démarrage ; échec
de chargement = readiness négative et worker inactif, avec erreur explicite.
À `SIGTERM`, arrêter les lectures du Stream, laisser finir ou annuler selon un
délai borné l’inférence en cours, poster le résultat et `XACK` si terminal,
puis fermer Redis et sortir. Si le délai expire avant l’acquittement,
l’entrée doit rester récupérable par le groupe.

## 6. Plan incrémental et limites

1. **Contrats et politique** — fixer langues/catégories, seuils, comportement
   de `FLAGGED` et `BLOCKED`, visibilité du `PENDING`, schémas de messages et
   d’événements ; compléter OpenAPI et tests contractuels.
2. **Données et publication fiable** — migration Flyway avec statuts,
   révision/hash et outbox ; les nouveaux messages deviennent `PENDING`,
   restent idempotents, et les lectures filtrent `BLOCKED`. Ajouter le
   dispatcher outbox vers `cychat:moderation:requests`.
3. **Worker local** — intégrer un modèle approuvé et évalué, l’artefact ONNX
   versionné, chargement au démarrage, Consumer Group, limites CPU/concurrence,
   retries, `XAUTOCLAIM`, `XACK` et dead-letter.
4. **Application du résultat** — endpoint interne idempotent dans Messaging,
   authentification service-à-service, validation de révision/hash, mise à
   jour transactionnelle et publication du résultat vers `cychat:events`.
5. **SSE et interface** — enrichir la réponse et `message.created`, ajouter
   `message.moderated` au contrat et au parseur SSE ; afficher `PENDING`,
   signaler `FLAGGED`, retirer `BLOCKED` via `message.deleted`.
6. **Exploitation et tests** — métriques, logs redacted, readiness/liveness,
   tests de redelivery, doublons, édition/suppression concurrente, panne Redis,
   modèle indisponible, seuils de classification et mesure CPU/RAM/latence.
   Ajouter `ai-moderation` et Redis Streams au Compose privé, et à la
   configuration de scrape Prometheus.

Limites assumées : faux positifs et faux négatifs, performance variable sur
l’argot et les langues peu représentées, besoin d’un jeu d’évaluation propre
au produit, et mémoire/CPU multipliés par les réplicas. `FLAGGED` ne constitue
pas à lui seul une procédure de revue : il faut définir qui le traite. La
modération reste texte uniquement jusqu’au développement du service Media
décrit dans [`ADR-0006`](../ADR/0006-stockage-fichiers-cellar.md). Enfin, le
mode post-publication laisse une fenêtre pendant laquelle un message qui sera
ensuite bloqué peut être visible ; ce compromis doit être validé par le produit.
