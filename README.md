# KStage API

A public, read-only API for [KStage](https://kstage.vercel.app), a K-pop calendar.

> Work in progress. Available today: `GET /v1/groups` and `GET /healthz`.
> Next: group details, discographies, releases and concerts.

```sh
curl "http://localhost:3000/v1/groups?q=comet&limit=1"
```

```json
{
  "data": [
    {
      "slug": "comet",
      "name": "COMET",
      "kind": "group",
      "agency": "Orbit Line",
      "status": "active",
      "kstage_url": "https://kstage.vercel.app/groups/comet"
    }
  ],
  "next_cursor": "WzAsImNvbWV0Il0"
}
```

## Run it

You only need Docker. The database is filled with made-up artists.

```sh
docker compose up
```

The API answers on http://localhost:3000.

## Work on it

Node.js 26 and Docker.

```sh
npm ci
docker compose up --detach --wait db   # the test database, on port 5433
npm test
npm run check                          # types, lint, formatting
npm run openapi                        # rewrite openapi.json after changing a route
npm run dev                            # rebuild and restart on every change
```

## How it works

```mermaid
flowchart LR
  client[Client] --> api[NestJS]
  api -->|kstage_api, read-only| views[Views, schema api]
  views --> tables[KStage tables]
```

- The API never reads a table. A dedicated PostgreSQL user sees a few views, and nothing else.
- The views in [`db/02-api.sql`](db/02-api.sql) decide what is public.
- [`openapi.json`](openapi.json) is generated from the code. Tests check real responses against it.
- Tests run on a real PostgreSQL, not a mock.

The reasons behind these choices are in [`docs/DECISIONS.md`](docs/DECISIONS.md) (in French).
