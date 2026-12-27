// Le cache, d'abord seul avec une fausse horloge, puis dans l'application.
import http, { type IncomingMessage } from 'node:http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Cache } from '../src/common/cache.js'
import { useApi } from './app.js'

/** Une panne, telle que Node.js la décrit quand personne ne répond. */
const outage = () => Object.assign(new Error('connect ECONNREFUSED'), { syscall: 'connect' })

describe('le cache', () => {
  let cache: Cache
  beforeEach(() => {
    vi.useFakeTimers()
    cache = new Cache()
  })
  afterEach(() => vi.useRealTimers())

  const minutes = (count: number) => vi.advanceTimersByTime(count * 60_000)

  it('ne lit la base qu’une fois pour cent demandes simultanées', async () => {
    const load = vi.fn(() => Promise.resolve('page'))
    const answers = await Promise.all(Array.from({ length: 100 }, () => cache.read('/a', load)))
    expect(load).toHaveBeenCalledTimes(1)
    expect(new Set(answers.map(({ value }) => value))).toEqual(new Set(['page']))
  })

  it('garde une réponse cinq minutes, puis la relit', async () => {
    const load = vi.fn(() => Promise.resolve('page'))
    const state = async () => (await cache.read('/a', load)).state
    expect(await state()).toBe('MISS')
    minutes(4.9)
    expect(await state()).toBe('HIT')
    minutes(0.2)
    expect(await state()).toBe('MISS')
  })

  it('ne garde pas une erreur', async () => {
    await expect(cache.read('/a', () => Promise.reject(new Error('404')))).rejects.toThrow('404')
    expect(await cache.read('/a', () => Promise.resolve('page'))).toEqual({
      value: 'page',
      state: 'MISS',
    })
  })

  it('en cas de panne, ressort l’ancienne réponse, et réessaie toutes les 30 secondes', async () => {
    await cache.read('/a', () => Promise.resolve('old'))
    minutes(6)
    const load = vi.fn(() => Promise.reject(outage()))
    expect(await cache.read('/a', load)).toEqual({ value: 'old', state: 'STALE' })
    expect(await cache.read('/a', load)).toEqual({ value: 'old', state: 'STALE' })
    expect(load).toHaveBeenCalledTimes(1)
    minutes(0.6)
    expect(await cache.read('/a', () => Promise.resolve('new'))).toEqual({
      value: 'new',
      state: 'MISS',
    })
  })

  it('ne cache pas un bug, ni un groupe disparu, derrière une ancienne réponse', async () => {
    await cache.read('/a', () => Promise.resolve('old'))
    minutes(6)
    await expect(cache.read('/a', () => Promise.reject(new TypeError('oops')))).rejects.toThrow()
  })

  it('oublie la réponse qui n’a pas servi depuis le plus longtemps', async () => {
    const read = (key: string | number) => cache.read(`/${key}`, () => Promise.resolve(key))
    for (let i = 0; i < 500; i++) await read(i)
    // La plus vieille vient de resservir : c'est la suivante qui part.
    await read(0)
    await read('one more')
    expect((await read(0)).state).toBe('HIT')
    expect((await read(1)).state).toBe('MISS')
  })
})

describe('les réponses', () => {
  const { request } = useApi()

  it('disent d’où elles viennent, et combien de temps les garder', async () => {
    const [first, second] = [await request('/v1/groups?q=mio'), await request('/v1/groups?q=mio')]
    expect(first.headers.get('x-cache')).toBe('MISS')
    expect(second.headers.get('x-cache')).toBe('HIT')
    expect(second.headers.get('cache-control')).toBe('public, max-age=300')
    expect(await second.json()).toEqual(await first.json())
  })

  it('ne confondent pas deux demandes', async () => {
    const slugs = async (query: string) => {
      const { data } = (await (await request(`/v1/groups?${query}`)).json()) as { data: unknown[] }
      return data.length
    }
    expect(await slugs('limit=1')).toBe(1)
    expect(await slugs('limit=2')).toBe(2)
  })

  it('ne gardent ni une erreur, ni l’état du service', async () => {
    for (const path of ['/v1/groups?limit=0', '/v1/releases?group=nobody']) {
      const { headers } = await request(path)
      expect([headers.get('x-cache'), headers.get('cache-control')]).toEqual([null, 'no-store'])
    }
    expect((await request('/healthz')).headers.get('x-cache')).toBeNull()
  })

  it('voyagent compressées, ou pas du tout si le visiteur les a déjà', async () => {
    const first = await request('/v1/groups')
    expect(first.headers.get('content-encoding')).toBe('gzip')
    const etag = first.headers.get('etag')!
    // Pas `fetch` : dès qu'on lui donne cet en-tête, il ajoute « no-cache » et force l'envoi.
    const again = await new Promise<IncomingMessage>((resolve) =>
      http.get(first.url, { headers: { 'If-None-Match': etag } }, resolve),
    )
    expect(again.statusCode).toBe(304)
    again.resume()
  })
})
