# ADR-0004 : Technologie de la base des messages

- Statut : Accepté (réunion du 2 décembre 2026)
- Date : 2026-12-02
- Décideurs : le groupe
- Auteur : Emma

## Contexte

Le groupe a tranché : PostgreSQL pour les deux bases, après avoir hésité avec
MongoDB pour les messages. 

## Critères de décision

- Nombre de technologies à maîtriser, installer et exploiter.
- Adéquation au volume attendu et au modèle d'accès (lecture par salon, ordre
  chronologique).
- Possibilité de faire évoluer la technologie plus tard.

## Options envisagées

1. **PostgreSQL** : une seule technologie à maîtriser et à exploiter ;
   transactions et contraintes ; partitionnement par salon et par date
   possible, index sur le salon et l'horodatage, pagination par curseur ;
   suffisant pour le volume attendu.
2. **MongoDB** : le message s'y représente naturellement comme un document ;
   sharding par salon possible ; mais une technologie de plus à installer,
   sécuriser, sauvegarder et expliquer.

## Décision

PostgreSQL, conformément au compte rendu : cela limite le nombre de
technologies, et la séparation des bases
([ADR-0003](0003-deux-bases-de-donnees.md)) garde la possibilité de migrer plus
tard sans toucher au reste.

## Conséquences

- Quelle que soit l'option, le modèle d'accès conditionne le schéma : lecture
  par salon, ordre chronologique, pagination par curseur.

## Suivi

Revoir ce choix si ces seuils sont atteint : saturation du débit
d'écriture d'une seule instance ou volume de la table au-delà de ce que le
partitionnement gère confortablement.