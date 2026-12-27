// `npm run load` : que devient l'API quand on la pousse, et que devient le site pendant ce temps ?
// Tout se passe sur cet ordinateur, contre une copie de la base d'essai. Jamais contre la vraie.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import autocannon from 'autocannon'
import pg from 'pg'

const ADMIN = new URL(process.env.ADMIN_DATABASE_URL ?? 'postgres://postgres:demo@localhost:5433')
const LOCAL = ['localhost', '127.0.0.1']
if (!LOCAL.includes(ADMIN.hostname)) throw new Error('A load test only runs against localhost.')

const PORT = '3999'
const API = `http://127.0.0.1:${PORT}`
const COPY = 'kstage_load'
const VISITOR = 'x-load-visitor'
const SECONDS = 10

const on = (database: string, user = ADMIN.username, password = ADMIN.password) => {
  const url = new URL(ADMIN)
  Object.assign(url, { pathname: `/${database}`, username: user, password })
  return url.href
}

async function connect(database: string): Promise<pg.Client> {
  const client = new pg.Client({ connectionString: on(database) })
  await client.connect()
  return client
}

/** Une copie de la base d'essai, remplie comme la vraie. */
async function prepare(): Promise<pg.Client> {
  const server = await connect('postgres')
  await server.query(`drop database if exists ${COPY} with (force)`)
  await server.query(`create database ${COPY} template kstage`)
  await server.end()
  const copy = await connect(COPY)
  await copy.query(readFileSync('load/seed.sql', 'utf8'))
  return copy
}

/** L'API, telle qu'elle tournera en ligne, avec ses vraies limites. */
async function startApi() {
  const api = spawn('node', ['dist/main.js'], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      ...process.env,
      PORT,
      DATABASE_URL: on(COPY, 'kstage_api', 'demo'),
      VISITOR_IP_HEADER: VISITOR,
    },
  })
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(`${API}/healthz`).then(
        ({ ok }) => ok,
        () => false,
      )
    )
      return api
    await sleep(100)
  }
  throw new Error('The API did not start. Did you run `npm run build`?')
}

// Ce que lit la page « Comebacks » de KStage, à peu près.
const SITE_PAGE = `
  select e.*, g.name, g.slug from public.events as e join public.groups as g on g.id = e.group_id
  where e.type in ('release', 'mv') and e.start_at between now() and now() + interval '30 days'
  order by e.start_at limit 200`

const percentile = (values: number[], rank: number) =>
  values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) * rank)] ?? NaN

/** Répète `read` pendant `work`, et rend le temps de chaque lecture. */
async function during(read: () => Promise<unknown>, work: Promise<unknown>): Promise<number[]> {
  const times: number[] = []
  let isRunning = true
  void work.finally(() => (isRunning = false))
  while (isRunning) {
    const start = performance.now()
    await read()
    times.push(performance.now() - start)
    await sleep(50)
  }
  return times
}

const visitor = () => `10.${random(256)}.${random(256)}.${random(256)}`
const random = (max: number) => Math.floor(Math.random() * max)
const day = () => new Date(Date.UTC(2020, 0, 1 + random(2_000))).toISOString().slice(0, 10)

/** `ask` invente chaque demande. `async` : autocannon ne rend pas une vraie promesse. */
const flood = async (connections: number, ask: () => { path: string; visitor: string }) =>
  autocannon({
    url: API,
    connections,
    duration: SECONDS,
    requests: [
      {
        setupRequest: (request) => {
          const { path, visitor } = ask()
          return { ...request, path, headers: { [VISITOR]: visitor, 'accept-encoding': 'gzip' } }
        },
      },
    ],
  })

const PAGES = [
  '/v1/groups',
  '/v1/groups?q=load',
  '/v1/groups/load-7',
  '/v1/groups/load-7/discs',
  '/v1/releases',
  '/v1/concerts?country=france',
]

const ms = (value: number) => `${value < 10 ? value.toFixed(1) : Math.round(value)} ms`
const rows: Record<string, string | number>[] = []

const copy = await prepare()
const api = await startApi()
try {
  const site = () => copy.query(SITE_PAGE)
  const report = (name: string, result: autocannon.Result, siteTimes: number[]) => {
    const codes = result as unknown as { statusCodeStats: Record<string, { count: number }> }
    rows.push({
      Situation: name,
      'Demandes/s': Math.round(result.requests.average),
      Médiane: ms(result.latency.p50),
      '99 % sous': ms(result.latency.p99),
      Réponses: Object.entries(codes.statusCodeStats)
        .map(([code, { count }]) => `${count} × ${code}`)
        .join(', '),
      'Site, médiane': ms(percentile(siteTimes, 0.5)),
      'Site, 99 % sous': ms(percentile(siteTimes, 0.99)),
    })
  }
  /** Le relevé d'une situation, et du site pendant ce temps. */
  const measure = async (name: string, work: Promise<autocannon.Result>) => {
    const siteTimes = await during(site, work)
    report(name, await work, siteTimes)
  }

  const rest = await during(site, sleep(SECONDS * 1_000))
  rows.push({
    Situation: 'Personne',
    'Site, médiane': ms(percentile(rest, 0.5)),
    'Site, 99 % sous': ms(percentile(rest, 0.99)),
  })

  await measure(
    '50 visiteurs, pages courantes',
    flood(50, () => ({ path: PAGES[random(PAGES.length)]!, visitor: visitor() })),
  )

  // Un seul abuseur, et un visiteur normal qui demande une page par seconde ou presque.
  const abuse = flood(50, () => ({ path: `/v1/releases?from=${day()}`, visitor: '192.0.2.66' }))
  const normal: number[] = []
  let normalErrors = 0
  const polite = during(async () => {
    const response = await fetch(`${API}/v1/groups`, { headers: { [VISITOR]: visitor() } })
    await response.arrayBuffer()
    if (!response.ok) normalErrors++
  }, abuse).then((times) => normal.push(...times))
  await measure('Un abuseur, sur 50 connexions', abuse)
  await polite

  // Le pire : mille visiteurs différents, la plus grosse liste, jamais deux fois la même. Ni la
  // limite ni le cache ne servent ; il ne reste que les trois connexions.
  const attack = flood(100, () => ({
    path: `/v1/releases?limit=${100 - random(20)}&from=${day()}`,
    visitor: visitor(),
  }))
  let connections = 0
  const watch = during(async () => {
    const { rows } = await copy.query<{ n: number }>(
      `select count(*)::int as n from pg_stat_activity where usename = 'kstage_api'`,
    )
    connections = Math.max(connections, rows[0]!.n)
  }, attack)
  await measure('Attaque : 100 connexions, sans cache', attack)
  await watch

  console.table(rows)
  console.log(
    `Pendant l'abus, le visiteur normal : médiane ${ms(percentile(normal, 0.5))}, ` +
      `99 % sous ${ms(percentile(normal, 0.99))}, ${normalErrors} erreur(s) sur ${normal.length}.`,
  )
  console.log(`Pendant l'attaque, l'API n'a jamais pris plus de ${connections} connexions.`)
} finally {
  // Attendre sa fin : elle lit encore la copie, qu'on va supprimer.
  api.kill()
  await once(api, 'exit')
  await copy.end()
  const server = await connect('postgres')
  await server.query(`drop database if exists ${COPY} with (force)`)
  await server.end()
}
