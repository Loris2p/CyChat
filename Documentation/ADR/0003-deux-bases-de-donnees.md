# ADR-0003 : Deux bases de données séparées

- Statut : Accepté (réunion du 2 décembre 2026)
- Date : 2026-12-02
- Décideurs : le groupe
- Auteur : Emma

## Contexte

Les données ont deux profils : très relationnelles et peu volumineuses
(utilisateurs, serveurs, salons, rôles), ou très sollicitées en lecture et en
écriture (messages). Plusieurs personnes travaillent en parallèle.

## Critères de décision

- Organisation du développement en parallèle.
- Fréquence d'accès différente selon les données.
- Possibilité de dimensionner et de faire évoluer chaque partie séparément.

## Options envisagées

1. Une seule base pour toutes les données.
2. Deux bases distinctes : une base générale et une base des messages.

## Décision

Deux bases distinctes :

- **Base générale** : utilisateurs et profils, relations entre utilisateurs,
  serveurs, salons, membres, rôles et permissions. PostgreSQL, car les données
  sont fortement relationnelles et le volume attendu ne justifie pas du NoSQL.
- **Base des messages** : dédiée à la messagerie (PostgreSQL, voir
  [ADR-0004](0004-technologie-base-messages.md)).

### Raisons de la séparation

- Organisation du développement : moins de conflits sur les schémas.
- Fréquence d'accès : les messages sont bien plus lus et écrits que le reste.
- Scalabilité : dimensionnement indépendant de la messagerie.
- Évolutivité : la technologie des messages peut changer sans toucher à la base
  générale.

## Conséquences

- Pas de clé étrangère entre les deux bases : un message référence l'auteur et
  le salon par un identifiant interne (UUID), jamais par un identifiant externe.
- La cohérence est gérée par l'application : vérification des droits,
  suppression en cascade d'un utilisateur.
- Aucun service autre que le propriétaire n'accède directement à une base.

## Suivi

Revoir cette séparation si la gestion de la cohérence entre les deux bases
devient trop coûteuse par rapport aux bénéfices attendus.