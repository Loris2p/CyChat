# ADR-0001 : Front-end en Angular

- Statut : Accepté
- Date : 2026-11-30
- Décideurs : les ICC (réunion du 1 décembre 2026)
- Auteur : Emma

## Contexte

Le sujet impose un front découpé en composants, responsive, accessible, avec
des thèmes, une mise à jour sans rechargement et une gestion propre des
erreurs. 

## Critères de décision

- Structure adaptée à une application comportant de nombreuses fonctionnalités.
- Facilité de communication avec les API du back-end.
- Réponse directe aux exigences du sujet (erreurs, pages inexistantes, flux en direct).
- Cohérence du travail à deux sur le front.

## Options envisagées

1. Lit
2. React
3. Vue
4. Angular
5. Composants web natifs

## Décision

Angular, pour structurer l'application en composants, faciliter la
communication avec les API du back-end et organiser le développement d'une
application comportant de nombreuses fonctionnalités.

## Conséquences

- Les thèmes passent par des variables CSS ; l'accessibilité s'appuie sur
  Angular CDK.
- Le front est construit par les deux étudiants ICC, comme l'exige le sujet.
- Déploiement de la SPA en hébergement statique (Clever Cloud).

## Suivi

Revoir ce choix si la gestion de l'état ou du temps réel devient trop lourde
à maintenir côté front.