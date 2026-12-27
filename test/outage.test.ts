// Ce que voit un visiteur quand la base va mal. Chaque panne est jouée pour de vrai.
import { setTimeout } from 'node:timers/promises'
import { Logger } from '@nestjs/common'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { sql } from 'kysely'
import pg from 'pg'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Cache } from '../src/common/cache.js'
import { Database } from '../src/database/database.js'
import { isOutage } from '../src/database/outage.js'
import { startApp } from './app.js'
import { contractErrors } from './contract.js'
import { openRelay, type Relay } from './relay.js'

let relay: Relay
let app: NestExpressApplication
let url: string
beforeEach(async () => {
  relay = await openRelay()
  vi.stubEnv('DATABASE_URL', relay.databaseUrl)
  ;({ app, url } = await startApp())
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  await relay.restore()
  await app.close()
  await relay.stop()
})

const ask = (path: string) => fetch(url + path)

async function expectOutage(response: Response, route: string) {
  expect(response.status).toBe(503)
  expect(await contractErrors(route, response)).toEqual([])
  expect(response.headers.get('retry-after')).toBe('30')
  expect(response.headers.get('cache-control')).toBe('no-store')
  // Ni adresse, ni nom d'utilisateur, ni message de PostgreSQL.
  expect(await response.text()).not.toMatch(/ECONN|127\.0\.0\.1|kstage_api|terminated/)
}

it('base arrêtée : 503 partout, puis tout repart sans relancer l’API', async () => {
  await relay.stop()
  await expectOutage(await ask('/healthz'), '/healthz')
  await expectOutage(await ask('/v1/groups'), '/v1/groups')
  await expectOutage(await ask('/v1/groups/comet'), '/v1/groups/{slug}')
  await expectOutage(await ask('/v1/groups/comet/discs'), '/v1/groups/{slug}/discs')
  await expectOutage(await ask('/v1/releases'), '/v1/releases')
  await expectOutage(await ask('/v1/concerts'), '/v1/concerts')
  await relay.restore()
  expect((await ask('/v1/groups')).status).toBe(200)
})

it('base arrêtée : une page déjà lue répond encore, et le dit', async () => {
  const before = await ask('/v1/groups')
  await relay.stop()
  // Six minutes plus tard, elle n'est plus fraîche.
  const now = Date.now()
  vi.spyOn(Date, 'now').mockImplementation(() => now + 360_000)
  const during = await ask('/v1/groups')
  expect([during.status, during.headers.get('x-cache')]).toEqual([200, 'STALE'])
  expect(await during.json()).toEqual(await before.json())
})

it('base gelée : personne n’attend plus de huit secondes', { timeout: 20_000 }, async () => {
  await ask('/v1/groups')
  relay.freeze()
  const start = performance.now()
  // Cinq lectures différentes, pour trois connexions.
  const answers = await Promise.all([1, 2, 3, 4, 5].map((n) => ask(`/v1/groups?limit=${n}`)))
  expect(performance.now() - start).toBeLessThan(8_000)
  for (const answer of answers) await expectOutage(answer, '/v1/groups')
  await relay.restore()
  expect((await ask('/v1/groups?limit=9')).status).toBe(200)
})

it('connexion coupée en pleine lecture : l’API reste debout', async () => {
  await ask('/healthz')
  relay.freeze()
  const reading = ask('/v1/groups')
  // Le temps que la lecture soit partie vers la base.
  await setTimeout(200)
  await relay.stop()
  await expectOutage(await reading, '/v1/groups')
  await relay.restore()
  expect((await ask('/v1/groups')).status).toBe(200)
})

it('le délai repart de zéro à chaque lecture', { timeout: 10_000 }, async () => {
  // Deux lectures permises, à la suite, sur la même connexion : cinq secondes en tout.
  for (let i = 0; i < 2; i++) await sql`select pg_sleep(2.5)`.execute(app.get(Database))
  expect(relay.connections()).toBe(1)
})

describe('une panne n’est pas un bug', () => {
  it('une lecture trop longue est une panne', async () => {
    const reading = sql`select pg_sleep(5)`.execute(app.get(Database))
    await expect(reading).rejects.toSatisfy(isOutage)
  })

  it('une base qui n’a plus de place est une panne', async () => {
    const connectionString = process.env.DATABASE_URL
    const clients = Array.from({ length: 6 }, () => new pg.Client({ connectionString }))
    const results = await Promise.allSettled(clients.map((client) => client.connect()))
    const errors = results.flatMap((result) =>
      result.status === 'rejected' ? [result.reason as unknown] : [],
    )
    await Promise.allSettled(clients.map((client) => client.end()))
    expect(errors.length).toBeGreaterThan(0)
    expect(errors.every(isOutage)).toBe(true)
  })

  it('une faute dans le SQL, ou dans le code, est un bug', async () => {
    const reading = sql`select nothing from api.groups`.execute(app.get(Database))
    await expect(reading).rejects.toSatisfy((error) => !isOutage(error))
    expect(isOutage(new TypeError('x is not a function'))).toBe(false)
  })
})

it('un bug répond 500, sans rien révéler, et va dans le journal', async () => {
  vi.spyOn(app.get(Cache), 'read').mockRejectedValue(new TypeError('secret detail'))
  const error = vi.spyOn(Logger.prototype, 'error')
  const response = await ask('/v1/groups')
  expect(response.status).toBe(500)
  expect(await response.text()).not.toContain('secret detail')
  expect(error).toHaveBeenCalledWith(expect.stringContaining('secret detail'))
})
