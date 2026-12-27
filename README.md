# KStage API

A public, read-only API for [KStage](https://kstage.vercel.app), a K-pop calendar.

> Work in progress: every address below works, but the API is not online yet.

| Address                       | What you get                                        |
| ----------------------------- | --------------------------------------------------- |
| `GET /v1/groups`              | Groups and soloists. `q` searches names and aliases |
| `GET /v1/groups/{slug}`       | One of them, with its members                       |
| `GET /v1/groups/{slug}/discs` | Its albums, EPs and singles                         |
| `GET /v1/releases`            | Announced releases, by `group`, `from` and `to`     |
| `GET /v1/concerts`            | Concerts, by `group`, `country`, `from` and `to`    |

“Paper Comet releases in January 2027”:

```sh
curl "http://localhost:3000/v1/releases?group=paper-comet&from=2027-01-01&to=2027-01-31"
```

```json
{
  "data": [
    {
      "id": "00000000-0000-4000-8000-000000000201",
      "title": "Third Orbit",
      "date": "2027-01-18",
      "time": "18:00",
      "is_cancelled": false,
      "group": { "slug": "paper-comet", "name": "Paper Comet" },
      "kstage_url": "https://kstage.vercel.app/groups/paper-comet",
      "source": { "name": "Kpop Official", "url": null, "license": null }
    }
  ],
  "next_cursor": null
}
```

Dates never claim more than what is known: `time` is `null` when only the day was announced, and
a disc dated “May 2025” says `2025-05`. Every item names its source and its licence.

## Limits

- 60 requests per minute and 2,000 per day for each visitor. Beyond that: `429`, with
  `Retry-After` in seconds.
- Answers are cached for five minutes. `X-Cache` says where yours came from; `STALE` means the
  database is down and you got the last known answer.
- Data can be up to ten minutes behind KStage, counting your own browser's cache.

## Run it

You only need Docker. The database is filled with made-up artists.

```sh
docker compose up
```

The API answers on http://localhost:3000, and its documentation is on http://localhost:8080.

## Work on it

Node.js 26 and Docker.

```sh
npm ci
docker compose up --detach --wait db   # the test database, on port 5433
npm test
npm run check                          # types, lint, formatting
npm run openapi                        # rewrite site/openapi.json after changing a route
npm run load                           # load test, on a copy of the test database
test/kstage/run.sh ../kstage           # every test again, on the real KStage tables
npm run dev                            # rebuild and restart on every change
```

## How it works

```mermaid
flowchart LR
  client[Client] --> api[NestJS]
  api -->|kstage_api, read-only| views[Views, schema api]
  views --> tables[KStage tables]
```

- The documentation is a static page in [`site/`](site/), built from the contract. It stays up when
  the API sleeps.
- The API never reads a table. A dedicated PostgreSQL user sees a few views, and nothing else.
- The views in [`db/02-api.sql`](db/02-api.sql) decide what is public.
- [`site/openapi.json`](site/openapi.json) is generated from the code. Tests check real responses against it.
- Tests run on a real PostgreSQL, not a mock. Outages are played for real.
- At most three connections to the database, whatever the traffic: the site always comes first.
  Measurements are in [`docs/CHARGE.md`](docs/CHARGE.md) (in French).

More, in French:

- [`docs/COMPRENDRE.md`](docs/COMPRENDRE.md): one request from start to finish, and where to start reading.
- [`docs/DECISIONS.md`](docs/DECISIONS.md): each choice, what was ruled out, and why.
- [`docs/EN-LIGNE.md`](docs/EN-LIGNE.md): how to put it online.
