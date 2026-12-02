# ADR-0002 : Back-end en Java avec Spring Boot

- Statut : Accepté (réunion du 30 novembre 2026)
- Date : 2026-11-30
- Décideurs : le groupe
- Auteur : Emma

## Contexte

Le back-end est développé par plusieurs personnes ; il doit être compris et
repris par chacune. Trois langages étaient envisagés : Java, Rust, Python.

## Critères de décision

- Langage maîtrisé par l'ensemble des participants.
- Facilité de collaboration, de relecture et de maintenance.

## Options envisagées

1. Java : compétence commune à tout le groupe.
2. Python : certaines personnes ne le maîtrisent pas.
3. Rust : d'autres personnes ne le maîtrisent pas.

## Décision

Java, avec Spring Boot. Certaines personnes ne maîtrisent pas Python, d'autres
pas Rust ; Java est la compétence commune.

## Conséquences

- Le critère est humain et organisationnel plutôt que de performance, et c'est
  assumé.
- Facilite la collaboration, la relecture, la maintenance et les interventions
  croisées.
- L'écosystème Spring fournit la passerelle (Spring Cloud Gateway), la sécurité
  (Spring Security OAuth2 Resource Server) et l'accès aux données (Spring Data).

## Suivi

Revoir ce choix si un service précis a des contraintes de performance que Java
ne peut pas tenir.