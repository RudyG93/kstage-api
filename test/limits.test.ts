// Ce qui arrive à un visiteur qui abuse, et aux autres pendant ce temps.
import type { NestExpressApplication } from '@nestjs/platform-express'
import { afterEach, expect, it, vi } from 'vitest'
import { startApp } from './app.js'
import { contractErrors } from './contract.js'

let app: NestExpressApplication | undefined
afterEach(async () => {
  vi.unstubAllEnvs()
  await app?.close()
})

const warn = vi.fn()
const log = vi.fn()
const logger = { log, error: vi.fn(), warn }

/** Ouvre l'API avec ces limites. La fonction rendue fait une demande en se disant `from`. */
async function open(settings: Record<string, string>) {
  for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value)
  const started = await startApp(logger)
  app = started.app
  return (from: string, path = '/v1/groups', header = 'cf-connecting-ip') =>
    fetch(started.url + path, { headers: { [header]: from } })
}
const RENDER = { VISITOR_IP_HEADER: 'cf-connecting-ip' }

it('refuse au-delà de la limite par minute, toutes adresses confondues', async () => {
  const ask = await open({ ...RENDER, LIMIT_PER_MINUTE: '3' })
  const allowed = [
    await ask('192.0.2.1', '/v1/groups'),
    await ask('192.0.2.1', '/v1/releases'),
    await ask('192.0.2.1', '/healthz'),
  ]
  expect(allowed.map(({ status }) => status)).toEqual([200, 200, 200])
  expect(allowed.map(({ headers }) => headers.get('x-ratelimit-remaining'))).toEqual([
    '2',
    '1',
    '0',
  ])

  const refused = await ask('192.0.2.1', '/v1/concerts')
  expect(refused.status).toBe(429)
  expect(await contractErrors('/v1/concerts', refused)).toEqual([])
  expect(refused.headers.get('retry-after')).toBe('60')
  expect(refused.headers.get('cache-control')).toBe('no-store')
  expect(await refused.json()).toMatchObject({
    detail: 'Too many requests. Try again in 60 seconds.',
  })

  // Les autres ne le remarquent pas.
  expect((await ask('192.0.2.2')).status).toBe(200)
})

it('refuse aussi au-delà de la limite par jour', async () => {
  const ask = await open({ ...RENDER, LIMIT_PER_DAY: '2' })
  expect([(await ask('192.0.2.1')).status, (await ask('192.0.2.1')).status]).toEqual([200, 200])
  const refused = await ask('192.0.2.1')
  expect(refused.status).toBe(429)
  expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(86_000)
})

it('compte ensemble toutes les adresses IPv6 d’un même abonné', async () => {
  const ask = await open({ ...RENDER, LIMIT_PER_MINUTE: '1' })
  expect((await ask('2001:db8:1:1::1')).status).toBe(200)
  expect((await ask('2001:db8:1:1:ffff::2')).status).toBe(429)
  expect((await ask('2001:db8:1:2::1')).status).toBe(200)
})

it('ne se laisse pas tromper par un en-tête que le visiteur peut écrire lui-même', async () => {
  const ask = await open({ ...RENDER, LIMIT_PER_MINUTE: '1' })
  expect((await ask('192.0.2.1', '/v1/groups', 'x-forwarded-for')).status).toBe(200)
  expect((await ask('192.0.2.2', '/v1/groups', 'x-forwarded-for')).status).toBe(429)
})

it('sans hébergeur devant elle, ne croit aucun en-tête', async () => {
  const ask = await open({ LIMIT_PER_MINUTE: '1' })
  expect((await ask('192.0.2.1')).status).toBe(200)
  expect((await ask('192.0.2.2')).status).toBe(429)
})

it('note le dépassement une seule fois, sans dire de qui', async () => {
  const ask = await open({ ...RENDER, LIMIT_PER_MINUTE: '1' })
  warn.mockClear()
  for (let i = 0; i < 20; i++) await ask('192.0.2.1')
  expect(warn).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(warn.mock.calls)).not.toContain('192.0.2.1')
  // Dix-neuf refus, et aucune ligne de plus.
  expect(JSON.stringify(log.mock.calls)).not.toContain(' 429 ')
})
