# ADR-0006 : Stockage des fichiers (Cellar)

- Statut : Accepté (réunion du 2 décembre 2026)
- Date : 2026-12-02
- Décideurs : le groupe
- Auteur : Emma

## Contexte

Photos de profil, pièces jointes et médias ne doivent pas être stockés en
binaire dans PostgreSQL.

## Critères de décision

- Séparer la gestion des fichiers de celle des données relationnelles.
- Compatibilité avec un standard largement utilisé.
- Hébergement cohérent avec le reste de l'infrastructure (Clever Cloud).

## Options envisagées

1. Stocker les fichiers en binaire dans PostgreSQL.
2. Stockage objet sur Cellar (Clever Cloud), compatible avec l'API S3.

## Décision

Stockage objet sur Cellar (Clever Cloud), compatible avec l'API S3. Les bases
ne gardent que les références et les métadonnées. L'accès passe par des URL
pré-signées délivrées par un service Media.

## Conséquences

- Le service Media est documenté sans être développé, spécification à écrire :
  taille et types autorisés, durée de validité des URL, analyse de sécurité.
- Pour le MVP, la photo de profil peut provenir du compte Google, ce qui évite
  de dépendre de Cellar. À confirmer.

## Suivi

Revoir ce choix si le service Media est développé : mesurer alors les volumes
stockés et les coûts d'accès.