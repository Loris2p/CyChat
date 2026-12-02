# ADR-0005 : Authentification externalisée avec Firebase (OAuth 2.0 / OpenID Connect)

- Statut : Accepté (réunion du 2 décembre 2026)
- Date : 2026-12-02
- Décideurs : le groupe
- Auteur : Emma

## Contexte

Le groupe ne veut pas développer un système complet d'authentification ni gérer
des mots de passe.

## Critères de décision

- Ne pas stocker ni gérer de mots de passe.
- Simplicité et rapidité de mise en place dans le délai du projet.
- Coût.

## Options envisagées

1. Système d'authentification développé par le groupe (pseudo et mot de passe).
2. OAuth 2.0 / OpenID Connect géré directement avec Google Cloud.
3. Firebase Authentication, avec la connexion Google comme fournisseur.

## Décision

Authentification déléguée à Firebase Authentication, avec la connexion Google
comme fournisseur, via OAuth 2.0 / OpenID Connect. Firebase a été retenu parce
qu'il est gratuit pour ce besoin et parce qu'il est plus simple à mettre en
place qu'un OAuth géré directement avec Google Cloud.

Les informations métier (pseudo, photo de profil) restent gérées par
l'application. La table des utilisateurs conserve l'identifiant externe de
l'utilisateur et un identifiant interne (UUID) que tout le reste du système
référence.

## Conséquences

- Pas de mot de passe stocké ni transitant par nos services.
- Un utilisateur sans compte Google ne peut pas se connecter.
- Le compte applicatif est créé automatiquement à la première connexion, avec
  le pseudo et l'avatar issus du profil Google.
- Dépendance externe à Firebase : à documenter dans le README.

## Suivi

Revoir ce choix si Firebase devient payant pour notre usage ou si la
dépendance à un service externe pose problème.