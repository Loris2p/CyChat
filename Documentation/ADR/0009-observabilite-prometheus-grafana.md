# ADR-0009 : Collecte et visualisation des métriques avec Prometheus et Grafana

- Statut : Accepté
- Date : 2026-12-14
- Décideurs : le groupe
- Auteur : Équipe CyChat

## Contexte

CyChat est composé de plusieurs services dont il faut suivre la disponibilité
et l'activité : Gateway, User & Community, Messaging et Real-Time SSE. La
supervision doit fonctionner en local comme dans l'environnement déployé, et
pourra inclure `ai-moderation` ainsi que l'infrastructure.

Une partie de l'instrumentation est déjà en place :

- Les quatre services Java déclarent Spring Boot Actuator et
  `micrometer-registry-prometheus` dans leurs `pom.xml`. Leurs
  `application.properties` exposent notamment `health`, `metrics` et
  `prometheus` sous `/actuator/`.
- `ai-moderation` expose `GET /actuator/health` et
  `GET /actuator/prometheus` avec `prometheus-client` dans
  [`main.py`](../../CyChat_backend/ai-moderation/app/main.py). Ce endpoint
  retourne actuellement les métriques génériques de la bibliothèque, sans
  métriques métier spécifiques.
- [`prometheus.yml`](../../monitoring/prometheus/prometheus.yml) définit des
  scrapes toutes les 15 secondes vers Prometheus, Gateway, User, Messaging,
  SSE et `ai-moderation`. Les services applicatifs sont ciblés en HTTPS avec
  le chemin `/actuator/prometheus`.
- [`prometheus.local.yml`](../../monitoring/prometheus/prometheus.local.yml)
  scrape Prometheus et les quatre services Java par leur nom Compose. Il
  n’inclut pas `ai-moderation`.
- [`compose.yaml`](../../compose.yaml) lance Prometheus sur `9090` et Grafana
  sur `3000`. En Compose, Prometheus monte la configuration locale à la place
  de celle copiée dans son image.
- Grafana provisionne la datasource Prometheus depuis
  [`provisioning/datasources/prometheus.yml`](../../monitoring/grafana/provisioning/datasources/prometheus.yml)
  et un provider de dashboards depuis
  [`provisioning/dashboards/cychat.yml`](../../monitoring/grafana/provisioning/dashboards/cychat.yml).
  Le dashboard `cychat-api` est dans
  [`dashboards/cychat-api.json`](../../monitoring/grafana/dashboards/cychat-api.json).
- La CI construit les images Prometheus et Grafana et exécute `promtool check
  config` sur la configuration incluse dans l’image Prometheus. Le workflow de
  déploiement connaît aussi les cibles `prometheus` et `grafana`.

Cette configuration supervise actuellement des endpoints de métriques
applicatifs ; elle ne configure pas d’exporter PostgreSQL, Redis ou système.

## Critères de décision

- Disposer d’un format et d’un protocole de métriques communs aux services
  Java et Python.
- Pouvoir collecter les métriques en local et dans l’environnement déployé.
- Centraliser la consultation et les tableaux de bord sans instrumenter chaque
  service avec un outil propriétaire.
- Garder la configuration exploitable et adaptée à la taille actuelle du
  projet.

## Options envisagées

1. **Prometheus et Grafana** : Prometheus collecte les endpoints par scrape ;
   Grafana interroge Prometheus pour afficher les métriques et tableaux de
   bord. Les composants et configurations nécessaires existent déjà dans le
   dépôt.
2. **Supervision managée uniquement** (par exemple les fonctions de
   supervision de l’hébergeur) : réduit l’exploitation de Prometheus, mais
   rend les tableaux de bord et la collecte dépendants des fonctionnalités et
   de la rétention offertes par le fournisseur. Ce n’est pas le mécanisme
   configuré pour le projet.
3. **ELK ou Loki/Tempo seuls** : ces solutions couvrent principalement les
   logs ou le tracing. Elles ne remplacent pas à elles seules la collecte et
   l’interrogation de métriques temporelles. Elles pourraient compléter la
   supervision plus tard, mais ajouteraient des composants à exploiter.
4. **Autre backend de métriques** (par exemple une offre SaaS ou InfluxDB) :
   techniquement possible, mais impose un autre modèle d’intégration,
   d’exploitation et potentiellement de coût, sans avantage identifié qui
   justifie de remplacer l’instrumentation Prometheus déjà présente.

## Décision

Adopter **Prometheus pour la collecte et le stockage temporel des métriques**
et **Grafana pour leur visualisation et les tableaux de bord**.

La collecte suit le modèle pull : Prometheus scrape les endpoints exposés par
les services. Spring Boot Actuator/Micrometer fournit l’intégration Java et
`prometheus-client` fournit le format d’exposition Python. Grafana utilise
Prometheus comme datasource.

Le socle existe déjà, mais la décision ne signifie pas que toute la supervision
est achevée :

- le scrape local couvre Gateway, User, Messaging et SSE ;
- le scrape de production déclare aussi `ai-moderation`, alors que ce service
  n’est pas présent dans le Compose racine et que son endpoint actuel n’expose
  que les métriques génériques ;
- une datasource et un dashboard Grafana sont provisionnés ;
- les métriques personnalisées, les alertes, l’observabilité des dépendances
  PostgreSQL/Redis et la persistance explicite des données Prometheus restent à
  compléter.

Les services ne doivent pas placer d’identifiants à forte cardinalité tels que
`user_id`, `message_id` ou `request_id` dans les labels Prometheus. Ces valeurs
conviennent aux logs structurés ou aux traces, pas aux séries temporelles à
cardinalité bornée.

## Conséquences

### Positives

- Prometheus et son format d’exposition sont des standards ouverts largement
  intégrés à l’écosystème.
- L’intégration est directe avec Spring Boot Actuator et Micrometer côté Java,
  ainsi qu’avec `prometheus-client` côté Python.
- Les configurations distinctes permettent de cibler les noms DNS Compose en
  local et les hôtes HTTPS en déploiement.
- Grafana centralise la consultation des métriques et permet de versionner la
  datasource et les dashboards dans le dépôt.
- La CI valide la configuration Prometheus de l’image et construit les images
  de supervision.

### Négatives et points d’attention

- Il faut maintenir les deux listes de cibles,
  `prometheus.yml` et `prometheus.local.yml`, et les faire évoluer à chaque
  ajout ou renommage de service.
- La CI valide actuellement le fichier `prometheus.yml` copié dans l’image ;
  elle ne valide pas explicitement `prometheus.local.yml`.
- Le Compose racine ne monte aucun volume pour les données TSDB de Prometheus.
  La configuration actuelle ne garantit donc pas leur conservation lors du
  remplacement du conteneur.
- Les Dockerfiles utilisent `prom/prometheus:latest` et
  `grafana/grafana:latest` ; les versions ne sont pas figées, ce qui réduit la
  reproductibilité des builds.
- Les cibles des services applicatifs sont configurées en statique. Leur
  disponibilité dépend donc de la validité des hôtes et de l’exposition réseau
  des endpoints.
- Les métriques seules ne remplacent ni les logs structurés, nécessaires au
  diagnostic détaillé, ni le tracing distribué, nécessaire au suivi d’une
  requête entre services. Ces deux capacités ne sont pas apportées par cette
  décision.
- Les exporters PostgreSQL, Redis et système, les règles d’alerte et
  Alertmanager ne sont pas configurés dans le socle observé.

## Suivi

- Figer les versions des images Prometheus et Grafana avant un déploiement
  reproductible.
- Ajouter un volume et une politique de rétention Prometheus adaptées à
  l’environnement de déploiement.
- Valider en CI les deux fichiers de configuration Prometheus.
- Ajouter les cibles/exporters nécessaires avant de prétendre superviser
  PostgreSQL, Redis ou les ressources système.
- Compléter les dashboards et définir les métriques et alertes à partir des
  objectifs de disponibilité et de latence des services.
