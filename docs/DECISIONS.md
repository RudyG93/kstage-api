# Décisions

Chaque choix important, en trois lignes : ce qu'on fait, ce qu'on a écarté, pourquoi.

## Des vues, pas les tables

- **Choix** : l'API lit des vues dans un schéma `api`, avec un utilisateur qui ne voit rien d'autre.
- **Écarté** : lire les tables avec la clé d'administration de KStage.
- **Pourquoi** : si l'API est percée, on n'y trouve que ce qu'elle publie déjà. Ces vues ignorent les règles RLS de KStage, donc chaque règle est réécrite dedans et testée.

## Un seul fichier pour les vues

- **Choix** : `db/02-api.sql` sert tel quel à la base d'essai et à la migration de KStage.
- **Écarté** : une version pour les tests et une autre pour la vraie base.
- **Pourquoi** : deux versions finissent toujours par différer. Le fichier a été essayé sur les 102 migrations de KStage, rejouées en local.

## Kysely, sans ORM

- **Choix** : du SQL écrit en TypeScript, dont les colonnes sont vérifiées à la compilation.
- **Écarté** : Prisma.
- **Pourquoi** : on lit des vues sans jamais rien créer. Les migrations de Prisma ne serviraient à rien.

## Une pagination par curseur

- **Choix** : chaque page donne l'adresse de la suivante (`next_cursor`).
- **Écarté** : les numéros de page.
- **Pourquoi** : un artiste ajouté entre deux demandes décalerait tout. Un élément serait vu deux fois, ou jamais.

## Ne jamais inventer une date

- **Choix** : `time` est vide si l'heure n'est pas connue, et un disque dit `2025-05` quand le jour n'est pas sûr.
- **Écarté** : rendre la date telle que KStage la range, à minuit ou le 1er du mois.
- **Pourquoi** : celui qui lit l'API ne peut pas deviner qu'un minuit est faux. Prix à payer : un disque vraiment sorti un 1er du mois perd son jour.

## Des jours, pas des instants

- **Choix** : une date est un texte, « 2027-01-18 », de la base jusqu'à la réponse.
- **Écarté** : le type `Date` de JavaScript.
- **Pourquoi** : une `Date` a toujours une heure et un fuseau. Le 1er janvier à Séoul est encore le 31 décembre à Paris. Les tests passent aussi avec un serveur réglé sur Los Angeles.

## Toutes les sources, chacune nommée

- **Choix** : on garde toutes les sources de KStage. Chaque élément dit la sienne, et sa licence si elle en a une.
- **Écarté** : une seule licence pour toute l'API, et l'exclusion des sites sans licence.
- **Pourquoi** : les sources se mélangent, une licence unique serait fausse. Exclure aurait vidé le calendrier. Une source se retire en une ligne, dans la vue.

## Un groupe inconnu est une erreur

- **Choix** : `?group=aespaa` répond 404.
- **Écarté** : une liste vide.
- **Pourquoi** : une liste vide veut dire « rien de prévu ». Une faute de frappe ne doit pas y ressembler.

## Un paramètre inconnu est refusé

- **Choix** : `?limt=20` répond 400.
- **Écarté** : l'ignorer, comme le font beaucoup d'API.
- **Pourquoi** : une faute de frappe ignorée fait croire que le filtre a marché.

## Les tests sur une vraie base

- **Choix** : PostgreSQL dans Docker, rempli de données inventées.
- **Écarté** : une fausse base écrite en JavaScript.
- **Pourquoi** : l'essentiel des règles est dans le SQL. Une imitation ne les testerait pas.

## Les dépendances

| Paquet                                                    | Raison                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `@nestjs/common`, `core`, `platform-express`              | Le cadre de l'application, au-dessus d'Express                                 |
| `reflect-metadata`, `rxjs`                                | Exigés par NestJS                                                              |
| `@nestjs/swagger`                                         | Écrit `openapi.json` depuis le code                                            |
| `class-validator`, `class-transformer`                    | Vérifient et convertissent les paramètres ; ceux que NestJS attend             |
| `kysely`, `pg`                                            | Écrire le SQL, et l'envoyer                                                    |
| `vitest`, `ajv`, `ajv-formats` (développement)            | Les tests, et la comparaison des réponses au contrat                           |
| `typescript` 6 (développement)                            | Pas encore la 7 : `typescript-eslint` ne la lit pas                            |
| `eslint`, `typescript-eslint`, `prettier` (développement) | Les erreurs que TypeScript laisse passer, et une seule façon de mettre en page |
