# ADR-0007 : Mise à jour en direct par SSE et Redis

- Statut : Proposé 
- Date : 2026-12-02
- Décideurs : le groupe
- Auteur : Emma

## Contexte

L'interface doit se mettre à jour sans rechargement. Il faut aussi diffuser les
nouveaux messages quand plusieurs instances du service tournent.

## Critères de décision

- Mise à jour de l'interface sans rechargement, avec une latence faible.
- Charge supportable quand le nombre d'utilisateurs augmente.
- Simplicité de mise en œuvre et de robustesse dans le délai du projet.
- Fonctionnement avec plusieurs instances du service.

## Options envisagées

1. **Polling HTTP** : simple, mais latence et charge inutile qui grandit avec le
   nombre d'utilisateurs.
2. **SSE (Server-Sent Events)** : flux unidirectionnel serveur vers client,
   adapté à la diffusion de messages ; l'envoi reste en REST.
3. **WebSocket** : bidirectionnel, plus complet (saisie en cours, etc.), plus
   long à rendre robuste.

## Décision

Le service WebFlux permet à un même utilisateur d'ouvrir plusieurs flux SSE
simultanés. Redis Pub/Sub
assure la diffusion entre plusieurs instances (« fan-out multi-pod »), un
battement de cœur (heartbeat) de 25 secondes maintient la connexion.

## Conséquences

- **Authentification du flux** : le client ouvre le flux avec `fetch` pour
  transmettre le jeton Firebase dans l'en-tête `Authorization: Bearer <jeton>`.
- **Redis Pub/Sub ne conserve rien** : un client déconnecté rate les messages
  envoyés entre-temps. C'est acceptable car l'historique est en base, à la
  reconnexion, le front se resynchronise.
- **Présence** : un utilisateur est considéré en ligne tant qu'au moins un
  de ses flux est ouvert, avec une clé Redis qui expire.
- Redis sert aussi à la limitation de débit de la passerelle.
- Passage à WebSocket documenté comme évolution (saisie en cours, besoins
  bidirectionnels).

## Suivi

Revoir ce choix si le besoin devient réellement bidirectionnel (par exemple
l'indicateur « en train d'écrire »), ou si le nombre de connexions ouvertes par
instance pose problème.
