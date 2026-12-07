# ADR-0008 : Découpage en services et passerelle d'API

- Statut : Accepté (réunion du 2 décembre 2026)
- Date : 2026-12-02
- Décideurs : le groupe
- Auteur : Emma

## Contexte

Le sujet demande une architecture en microservices qui montre disponibilité et tenue de la charge. Le profil de charge est très inégal : les messages et les connexions en direct dominent, les comptes et salons changent peu.

## Décision

L'architecture cible repose sur quatre briques applicatives :

- **Spring Cloud Gateway** : point d'entrée unique, routage, CORS, limitation de débit;
- **User & Community** : utilisateurs, profils, serveurs, salons, membres, rôles et permissions;
- **Messaging** : écriture et historique paginé des messages;
- **Real-Time SSE** : flux de mise à jour en direct vers les clients.

## Options écartées

- **Monolithe** : ne répond pas à l'objectif du cours.
- **Un service par concept** (comptes, salons, rôles séparés) : trop de composants pour le délai. Regrouper utilisateurs et communautés évite deux services partageant une base.

## Conséquences

- Messaging et Real-Time se mettent à l'échelle indépendamment du reste.
- Chaque service sera sans état pour pouvoir être répliqué derrière la passerelle.

## Conséquences

- Messaging et Real-Time SSE peuvent être mis à l'échelle indépendamment selon leur charge respective.
- La diffusion des événements en temps réel ne dépend pas directement du dimensionnement du service Messaging.
- Chaque service est sans état pour pouvoir être répliqué derrière la passerelle.
- L'architecture comporte quatre services à développer, déployer et maintenir dès le MVP.