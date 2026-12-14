# CY Chat — Front

Interface web de **CY Chat**, une messagerie communautaire (serveurs, salons, messages en direct), réalisée en **Angular 22**.
Elle dialogue avec le back-end par la gateway (`/api/v1`) et reçoit les événements en temps réel par SSE.

Application déployée : <https://app-131e4df5-0d18-40b2-9f35-41313bd2fd3a.cleverapps.io/>

## Fonctionnalités

- Connexion avec Google (Firebase Authentication)
- Serveurs : création, rejoindre avec un code ou un **lien d'invitation**, quitter
- Salons : création, renommage, suppression (administrateurs)
- Messages : envoi, modification, suppression, chargement des messages plus anciens, GIF
- **Temps réel** : nouveaux messages, présence (en ligne / hors ligne), arrivées, départs et changements de rôle
- Membres : liste par rôle, promotion, rétrogradation, exclusion (administrateurs)
- Profil : modification du pseudo
- Thèmes clair, sombre et système
- Responsive : panneaux latéraux repliables en tiroirs sur petit écran
- Accessibilité : navigation au clavier, rôles et libellés ARIA, focus visible, contrastes, `prefers-reduced-motion`
- Gestion des erreurs : messages clairs, notifications, boutons « Réessayer », page 404

## Prérequis

- **Node.js** récent et compatible avec Angular 22 (développé avec Node 26.13.1) et **npm**
- Un accès au projet Firebase du groupe pour récupérer la clé web (`apiKey`), sauf en mode données fictives
- Pour le mode « vrai back-end » : la gateway et les services lancés (voir le `compose.yaml` à la racine du dépôt)

## Installation et lancement

```bash
git clone <url-du-dépôt>
cd CyChat/CyChat_Front
npm install
node scripts/generate-env.mjs
```

La dernière commande crée `src/environments/environment.ts` à partir de `environment.example.ts`.
Ouvrez ce fichier et renseignez au minimum `firebase.apiKey` (voir [Configuration](#configuration)), puis :

```bash
ng serve
```

L'application est disponible sur <http://localhost:4200/> et se recharge à chaque modification.

> `ng serve` et `npm start` ne génèrent **pas** `environment.ts` : seule la commande `npm run build` lance le script `scripts/generate-env.mjs` (script `prebuild`). Pour le développement, créez le fichier une fois avec la commande ci-dessus.

### Sans back-end (données fictives)

Pour voir l'interface sans lancer aucun service, mettez `useMockData: true` dans `src/environments/environment.ts`, puis `npm start`.
L'application utilise alors des données locales (`core/data`) à la place de l'API.

### Avec le vrai back-end

1. Lancez la pile à la racine du dépôt (gateway sur le port 8080) : `docker compose up --build`.
2. Dans `environment.ts` : `useMockData: false` et `apiBaseUrl: 'http://localhost:8080/api/v1'`.
3. `http://localhost:4200` doit figurer parmi les origines autorisées de la gateway (`CORS_ALLOWED_ORIGINS`, c'est la valeur par défaut) et `localhost` parmi les **domaines autorisés** de Firebase Authentication.

## Configuration

`src/environments/environment.ts` n'est pas versionné : ne le commitez pas.

| Clé | Rôle |
|---|---|
| `apiBaseUrl` | Adresse de l'API, gateway comprise (`http://localhost:8080/api/v1` par défaut) |
| `useMockData` | `true` : données fictives, sans back-end |
| `klipyApiKey` | Clé de l'API Klipy utilisée par le sélecteur de GIF |
| `firebase.*` | Configuration web Firebase (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`) |

Seule `firebase.apiKey` est vide dans l'exemple : elle se trouve dans la console Firebase, sous *Paramètres du projet → Vos applications → Application Web*.
Ces valeurs se retrouvent dans le code envoyé au navigateur : ce ne sont pas des secrets, mais elles n'ont pas à figurer dans le dépôt.

## Tests

```bash
npm test
```

Les tests unitaires utilisent [Vitest](https://vitest.dev/) (via `ng test`).

## Build

```bash
npm run build
```

Le résultat est produit dans `dist/` (le dossier `browser` contient les fichiers à servir).
Utilisez bien `npm run build` : c'est lui qui exécute `prebuild` et génère `environment.ts` à partir des variables d'environnement (voir ci-dessous).

## Déploiement (Clever Cloud)

Le front est une application monopage servie en fichiers statiques. Au moment du build, `scripts/generate-env.mjs` écrit `src/environments/environment.ts` à partir des variables d'environnement de la plateforme.
Le script génère le fichier dès qu'une des variables `FIREBASE_API_KEY`, `API_BASE_URL` ou `KLIPY_API_KEY` est définie ; sans elles, il copie le fichier d'exemple s'il n'y a pas de `environment.ts`, sinon il le laisse tel quel.

| Variable | Valeur par défaut | Rôle |
|---|---|---|
| `API_BASE_URL` | `http://localhost:8080/api/v1` | Adresse de la gateway déployée |
| `USE_MOCK_DATA` | `false` | `true` pour des données fictives |
| `FIREBASE_API_KEY` | vide | Clé web Firebase |
| `FIREBASE_AUTH_DOMAIN` | `cychat-firebase.firebaseapp.com` | Domaine d'authentification |
| `FIREBASE_PROJECT_ID` | `cychat-firebase` | Identifiant du projet |
| `FIREBASE_STORAGE_BUCKET` | `cychat-firebase.firebasestorage.app` | Stockage Firebase |
| `FIREBASE_MESSAGING_SENDER_ID` | valeur du projet | Identifiant d'envoi Firebase |
| `FIREBASE_APP_ID` | valeur du projet | Identifiant de l'application Web |
| `KLIPY_API_KEY` | vide | Clé de l'API Klipy (GIF) |

Points à respecter pour que tout fonctionne en production :

- **Gateway** : l'adresse du front doit figurer dans `CORS_ALLOWED_ORIGINS`.
- **Firebase** : le domaine du front doit être dans *Authentication → Paramètres → Domaines autorisés*, sinon la connexion Google est refusée.
- **Routes côté client** : l'application utilise des routes comme `/chat` ou `/invite/CODE`. L'hébergeur doit renvoyer `index.html` pour toute adresse inconnue, sinon un rechargement de la page ou l'ouverture directe d'un lien d'invitation donne une erreur 404 du serveur.

Choix principaux :

- **Composants autonomes et signaux** : l'état local est géré avec les signaux d'Angular (`signal`, `computed`, `input`, `output`).
- **Conteneur et présentation** : `chat-page` charge les données et reçoit les événements ; les autres composants reçoivent leurs données en entrée et signalent les actions en sortie, ce qui les rend simples à tester.
- **Service de données abstrait** : `ChatDataService` définit le contrat avec l'API ; l'implémentation HTTP ou fictive est choisie par `useMockData`.
- **Temps réel par `fetch`** : `EventSource` ne permet pas d'envoyer l'en-tête `Authorization`. Le client SSE lit le flux avec `fetch` et `ReadableStream`, envoie le jeton, reprend avec `Last-Event-ID` et se reconnecte avec un délai croissant. Son état (Connecté, Reconnexion…, Hors ligne) s'affiche dans le menu de l'utilisateur.
- **Thèmes par variables CSS** : couleurs, espacements et rayons sont des variables définies dans `_themes.scss` ; aucun composant n'écrit de couleur en dur, ce qui permet le clair, le sombre et le thème système.
- **Responsive** : au-dessus de 1024 px, quatre colonnes ; entre 768 et 1024 px, la liste des membres devient un tiroir ; sous 768 px, les serveurs et les salons aussi. Les tiroirs se ferment avec Échap, un clic à l'extérieur ou le choix d'un salon.
- **Erreurs** : un intercepteur convertit les réponses `problem+json` de la gateway et des services en messages lisibles, affichés sous forme de notifications, avec un bouton « Réessayer » pour les chargements ; une page 404 couvre les adresses inconnues.
- **Authentification** : `authGuard` protège `/chat` et mémorise l'adresse demandée (`returnUrl`) pour y revenir après la connexion, ce qui permet d'ouvrir un lien d'invitation sans être connecté ; `guestGuard` renvoie un utilisateur connecté vers le chat.

## Limites connues

- Pas encore de pièces jointes autres que les GIF.
- Les tests unitaires couvrent surtout les services et les composants de base ; il n'y a pas de tests de bout en bout.