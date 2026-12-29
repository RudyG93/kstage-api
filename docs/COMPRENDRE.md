# Comprendre le code

Ce document suit une demande du début à la fin, puis donne l'ordre dans lequel lire les fichiers. Il suppose que tu connais TypeScript et Next.js, pas NestJS.

## Le trajet d'une demande

Quelqu'un ouvre cette adresse : les sorties de Paper Comet en janvier 2027.

```
/v1/releases?group=paper-comet&from=2027-01-01&to=2027-01-31
```

```mermaid
flowchart LR
  A[Demande] --> B[Journal]
  B --> C{Guard :<br>trop de demandes ?}
  C -- oui --> E429[429]
  C -- non --> D{Cache :<br>déjà connue ?}
  D -- oui --> R[Réponse]
  D -- non --> P{Pipe :<br>paramètres justes ?}
  P -- non --> E400[400]
  P -- oui --> F[Controller]
  F --> G[Service]
  G --> H[(Vues)]
  H --> R
```

| Étape                                                                | Fichier                               | Dans un projet Next.js, ce serait…            |
| -------------------------------------------------------------------- | ------------------------------------- | --------------------------------------------- |
| 1. L'heure d'arrivée est notée, pour le journal                      | `src/common/request-log.ts`           | `proxy.ts`                                    |
| 2. Le **guard** compte les demandes de ce visiteur                   | `src/common/visitor-limit.guard.ts`   | un `if` dans `proxy.ts`                       |
| 3. L'**interceptor** cherche la réponse dans le cache                | `src/common/cache.interceptor.ts`     | `unstable_cache(…)`                           |
| 4. Le **pipe** vérifie les paramètres : `2027-02-30` s'arrête ici    | `src/calendar/calendar.dto.ts`        | des `if` au début de la route                 |
| 5. Le **controller** reçoit la demande et appelle le service         | `src/calendar/calendar.controller.ts` | `export async function GET()` dans `route.ts` |
| 6. Le **service** vérifie que le groupe existe, puis lit ses sorties | `src/calendar/calendar.service.ts`    | une fonction de `src/lib/`                    |
| 7. La base ne montre que ce qui est public                           | `db/02-api.sql`                       | les règles RLS de Supabase                    |
| 8. Le service donne leur forme aux lignes reçues                     | `src/calendar/calendar.service.ts`    | la même fonction de `src/lib/`                |
| 9. La réponse entre dans le cache, et part                           | `src/common/cache.ts`                 | `unstable_cache(…)`                           |

À l'étape 6, PostgreSQL reçoit ces deux demandes, et rien d'autre :

```sql
select * from api.groups where slug = 'paper-comet';

select releases.*, groups.kstage_path as group_path
from api.releases join api.groups on groups.slug = group_slug
where date >= '2027-01-01' and date <= '2027-01-31' and group_slug = 'paper-comet'
order by sort_key, releases.id
limit 51;
```

Pourquoi 51, alors qu'une page a 50 lignes ? La 51e n'est jamais montrée : si elle existe, il y a une page suivante.

Le journal garde une ligne par demande. La deuxième fois, les étapes 4 à 8 n'ont pas lieu :

```
GET /v1/releases?group=paper-comet&from=2027-01-01&to=2027-01-31 200 46 ms MISS
GET /v1/releases?group=paper-comet&from=2027-01-01&to=2027-01-31 200 2 ms HIT
```

## Quand ça tourne mal

À n'importe quelle étape, une erreur part avec `throw`. Le **filter** (`src/common/problem.filter.ts`) les attrape toutes et leur donne la même forme.

| Ce qui arrive                              | Qui s'en aperçoit       | Réponse                                         |
| ------------------------------------------ | ----------------------- | ----------------------------------------------- |
| `from=2027-02-30`                          | le pipe                 | 400                                             |
| `group=nobody`                             | le service              | 404                                             |
| Une 61e demande dans la même minute        | le guard                | 429, avec le temps à attendre                   |
| La base est arrêtée, et la page est connue | le cache                | 200, avec l'ancienne réponse (`X-Cache: STALE`) |
| La base est arrêtée, et la page inconnue   | `database/outage.ts`    | 503, « réessaie »                               |
| Un bug chez nous                           | personne ne l'attendait | 500, et le détail va seulement dans le journal  |

## L'ordre de lecture

Chaque notion est expliquée dans le premier fichier où tu la croises, si tu suis cet ordre.

1. **Ce que l'API a le droit de voir** : `db/02-api.sql`. Toutes les règles de visibilité sont là. C'est le fichier le plus important.
2. **Le démarrage** : `src/main.ts`, `src/create-app.ts`, `src/app.module.ts`, `src/core.module.ts`, `src/config.ts`. Tu y verras les modules, les décorateurs, les pipes et l'injection de dépendances.
3. **Le plus petit controller** : `src/health/health.controller.ts`.
4. **Un domaine complet** : `src/groups/`, dans l'ordre `groups.module.ts`, `groups.controller.ts`, `groups.dto.ts`, `groups.service.ts`. Garde `discography.ts` pour la fin.
5. **Ce qui entoure chaque demande** : `src/common/`, dans l'ordre `visitor-limit.guard.ts`, `cache.interceptor.ts`, `cache.ts`, `problem.filter.ts`, `request-log.ts`.
6. **Les petits outils** : `pagination.ts`, `day.ts`, `source.ts` et `plain-name.ts`, dans le même dossier.
7. **La connexion à la base** : `src/database/`.
8. **Le deuxième domaine** : `src/calendar/`. Même organisation que `src/groups/`, donc plus rapide.
9. **Le plus difficile** : `src/groups/discography.ts`, qui réunit les disques vendus plusieurs fois.
10. **Les tests** : `test/releases.test.ts` d'abord. Puis `test/outage.test.ts`, où la base tombe pour de vrai.

Le reste se lit quand tu en as besoin : `Dockerfile` et `compose.yaml` pour lancer, `.github/workflows/ci.yml` pour les contrôles, `render.yaml` pour la mise en ligne, `site/` pour la page de documentation.

## Pour vérifier que tu as compris

Change une ligne, lance `npm test`, et regarde quel test échoue. Essaie de le deviner avant. Pour tout remettre : `git restore .`.

1. Dans `src/common/day.ts`, retire la ligne `Temporal.PlainDate.from(value)`. Quel jour impossible est maintenant accepté ?
2. Dans `src/calendar/calendar.service.ts`, change le premier `.limit(limit + 1)` en `.limit(limit)`. Pourquoi la lecture page par page s'arrête-t-elle trop tôt ?
3. Dans `src/common/cache.ts`, remplace `if (!known || !isOutage(error)) throw error` par `throw error`. Que voit un visiteur quand la base est arrêtée ?
4. Dans `src/app.module.ts`, retire la ligne `providers`. Que peut faire un abuseur ?
5. Dans `db/02-api.sql`, retire `and not e.hidden` de la vue `api.releases`. Relance la base avant le test : `docker compose down`, puis `docker compose up --detach --wait db`. Qu'est-ce qui devient public ?

Il faut Node.js 26 et la base d'essai : voir « Work on it » dans le `README.md`.
