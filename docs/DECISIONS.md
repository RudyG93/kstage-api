# Décisions

Chaque choix important, en trois lignes : ce qu'on fait, ce qu'on a écarté, pourquoi.

## Des vues, pas les tables

- **Choix** : l'API lit des vues dans un schéma `api`, avec un utilisateur qui ne voit rien d'autre.
- **Écarté** : lire les tables avec la clé d'administration de KStage.
- **Pourquoi** : si l'API est percée, on n'y trouve que ce qu'elle publie déjà. Ces vues ignorent les règles RLS de KStage, donc chaque règle est réécrite dedans et testée.

## Un seul fichier pour les vues

- **Choix** : `db/02-api.sql` sert tel quel à la base d'essai et à la migration de KStage.
- **Écarté** : une version pour les tests et une autre pour la vraie base.
- **Pourquoi** : deux versions finissent toujours par différer. Chaque jour, GitHub rejoue les migrations de KStage, compare ses vues à celles-ci, et relance tous les tests sur ses vraies tables.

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
- **Pourquoi** : celui qui lit l'API ne peut pas deviner qu'un minuit est faux. Prix à payer : chez MusicBrainz, un disque vraiment sorti un 1er du mois perd son jour.

## Des jours, pas des instants

- **Choix** : une date est un texte, « 2027-01-18 », de la base jusqu'à la réponse.
- **Écarté** : le type `Date` de JavaScript.
- **Pourquoi** : une `Date` a toujours une heure et un fuseau. Le 1er janvier à Séoul est encore le 31 décembre à Paris. Les tests passent aussi avec un serveur réglé sur Los Angeles.

## Chaque élément nomme sa source

- **Choix** : chaque élément dit d'où il vient, et sa licence s'il y en a une.
- **Écarté** : une seule licence pour toute l'API, et l'exclusion des sites sans licence.
- **Pourquoi** : les sources se mélangent, une licence unique serait fausse. Exclure les sites sans licence aurait vidé le calendrier.

## Une nouvelle source ne sort pas toute seule

- **Choix** : la vue `api.sources` liste les sources qu'on redonne. Tout le reste est refusé.
- **Écarté** : tout redonner, sauf une liste d'interdits. C'était le cas au début.
- **Pourquoi** : KStage a branché KOPIS, le registre coréen des spectacles, sans que l'API le sache. Ses pages ne disent pas si on peut redonner ses dates, et l'API l'aurait fait. Les billetteries en Corée sont vides pour la même raison. Le contrôle quotidien signale toute source inconnue.

## Les disques : la liste d'Apple Music, comme sur le site

- **Choix** : titre, type et date viennent d'Apple. Si Apple n'a rien d'un artiste, c'est MusicBrainz, puis Kpop Wiki. Aucun lien, image, extrait ou numéro d'Apple ne sort.
- **Écarté** : MusicBrainz seul, prévu au départ parce qu'il est libre de droits.
- **Pourquoi** : il ignore de gros albums, comme « OBSESSION » d'EXO. Les conditions d'Apple encadrent les images et les extraits ; un titre et une date sont des faits.

## Les règles recopiées de KStage sont comparées chaque jour

- **Choix** : trois règles existent en double : réunir les disques, nommer une sortie, dire qui la chante. Un test lance le vrai code de KStage et le nôtre sur les mêmes cas, tirés au hasard et pris dans les tests de KStage.
- **Écarté** : une note « à changer aussi dans l'API ». C'était le cas au début.
- **Pourquoi** : KStage a changé ces règles trois fois entre le 28 et le 30 décembre, et tous nos tests restaient verts. Le hasard ne suffit pas : il ne connaît que les règles d'hier. Les tests de KStage apportent les nouvelles.

## Le cache est dans la mémoire de l'API

- **Choix** : une `Map` de 500 réponses, gardées cinq minutes.
- **Écarté** : Redis, un service à part fait pour ça.
- **Pourquoi** : il sert quand plusieurs serveurs partagent un cache. Ici, il n'y en a qu'un. Prix à payer : le cache est vide à chaque réveil.

## La limite par visiteur lit un seul en-tête

- **Choix** : l'adresse du visiteur vient de l'en-tête de l'hébergeur, nommé dans `VISITOR_IP_HEADER`.
- **Écarté** : `X-Forwarded-For`, l'en-tête habituel.
- **Pourquoi** : chez Render, le visiteur peut le remplir d'avance, et changer d'identité à chaque demande. Render place Cloudflare devant tout le monde, et `CF-Connecting-IP` est écrit par lui.

## La connexion à la base est vérifiée

- **Choix** : l'API refuse de se connecter si le certificat reçu n'est pas signé par Supabase.
- **Écarté** : chiffrer sans vérifier, le réglage qu'on trouve dans beaucoup d'exemples.
- **Pourquoi** : sans vérification, on chiffre, mais sans savoir pour qui. Le certificat de Supabase est public, il est donc dans `certs/`.

## La documentation est une page à part

- **Choix** : une page statique sur GitHub Pages, écrite pour l'occasion, qui lit `openapi.json`.
- **Écarté** : Swagger UI, servi par l'API elle-même.
- **Pourquoi** : l'API dort après quinze minutes, et sa documentation dormirait avec elle. Cette page reste ouverte et explique l'attente. Elle ne compte pas non plus dans les 5 Go de Render.

## Render surveille une adresse qui ne lit pas la base

- **Choix** : le contrôle de santé de Render lit `/`, pas `/healthz`.
- **Écarté** : `/healthz`, qui dit si la base répond.
- **Pourquoi** : Render relance un serveur qui répond mal. Si la base tombe, relancer l'API ne répare rien, et vide le cache, qui était justement utile.

## Une panne n'est pas un bug

- **Choix** : 503 si la base ne répond pas, 500 si le code a tort.
- **Écarté** : 500 pour tout.
- **Pourquoi** : 503 veut dire « réessaie », 500 veut dire « il faut corriger ». Pour la même raison, une page déjà lue ressort pendant une panne, mais jamais pour cacher un bug.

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
| `@nestjs/swagger`                                         | Écrit `site/openapi.json` depuis le code                                       |
| `class-validator`, `class-transformer`                    | Vérifient et convertissent les paramètres ; ceux que NestJS attend             |
| `kysely`, `pg`                                            | Écrire le SQL, et l'envoyer                                                    |
| `vitest`, `ajv`, `ajv-formats` (développement)            | Les tests, et la comparaison des réponses au contrat                           |
| `typescript` 6 (développement)                            | Pas encore la 7 : `typescript-eslint` ne la lit pas                            |
| `eslint`, `typescript-eslint`, `prettier` (développement) | Les erreurs que TypeScript laisse passer, et une seule façon de mettre en page |
