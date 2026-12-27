// Ce que la page de documentation dit à l'API, sans ouvrir de navigateur.
import { expect, it, vi } from 'vitest'
import { ask, monthsFrom, urlOf } from '../site/api.js'

const API = 'https://api.example'

it('écrit l’adresse, sans les champs vides, et sans se laisser piéger par un nom', () => {
  const values = { slug: 'a/b c', limit: '5', cursor: '' }
  expect(urlOf(API, '/v1/groups/{slug}/discs', values)).toBe(
    'https://api.example/v1/groups/a%2Fb%20c/discs?limit=5',
  )
  expect(urlOf(API, '/v1/groups', { q: '(G)I-DLE & co' })).toBe(
    'https://api.example/v1/groups?q=%28G%29I-DLE+%26+co',
  )
})

it('propose les mois à partir de celui de Séoul, avec leur vrai dernier jour', () => {
  // Encore le 31 décembre en Europe, déjà le 1er janvier à Séoul.
  const months = monthsFrom(3, new Date('2027-12-31T15:00:00Z'))
  expect(months).toEqual([
    { label: 'January 2028', from: '2028-01-01', to: '2028-01-31' },
    { label: 'February 2028', from: '2028-02-01', to: '2028-02-29' },
    { label: 'March 2028', from: '2028-03-01', to: '2028-03-31' },
  ])
})

const json = (status: number, type: string) =>
  new Response('{"ok":true}', { status, headers: { 'content-type': type } })
const pause = () => Promise.resolve()

it('attend que l’API se réveille : refus, page de l’hébergeur, puis vraie réponse', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce(
      new Response('<h1>Waking up</h1>', { headers: { 'content-type': 'text/html' } }),
    )
    .mockResolvedValueOnce(json(200, 'application/json'))
  const answer = await ask(API, () => {}, { fetch, pause })
  expect(answer).toMatchObject({ status: 200, body: { ok: true } })
  expect(fetch).toHaveBeenCalledTimes(3)
})

it('ne prend pas une erreur de l’API pour du sommeil', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(json(404, 'application/problem+json'))
  expect(await ask(API, () => {}, { fetch, pause })).toMatchObject({ status: 404 })
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('prévient si l’attente dure, et finit par renoncer', async () => {
  vi.useFakeTimers()
  const onSleeping = vi.fn()
  const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValue(new TypeError('Failed to fetch'))
  const answer = ask(API, onSleeping, { fetch })
  const failure = expect(answer).rejects.toThrow('The API did not answer')
  await vi.advanceTimersByTimeAsync(2_400)
  expect(onSleeping).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(200)
  expect(onSleeping).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(90_000)
  await failure
  vi.useRealTimers()
})
