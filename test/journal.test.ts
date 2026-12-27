// Le journal : lisible, et muet sur la personne qui demande.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { startApp } from './app.js'

const log = vi.fn()
const error = vi.fn()
let started: Awaited<ReturnType<typeof startApp>>
beforeAll(async () => (started = await startApp({ log, error, warn: vi.fn() })))
afterAll(() => started.app.close())
beforeEach(() => log.mockClear())

/** Les lignes écrites pour cette demande. */
async function linesOf(path: string): Promise<string[]> {
  await (await fetch(started.url + path)).text()
  // La ligne s'écrit une fois la réponse partie, donc parfois juste après l'avoir reçue.
  await new Promise((resolve) => setTimeout(resolve, 20))
  return log.mock.calls.filter(([, name]) => name === 'Request').map(([line]) => String(line))
}

it('dit ce qui est demandé, la réponse, le temps, et d’où elle vient', async () => {
  const path = '/v1/groups?q=%EB%AF%B8%EC%98%A4'
  expect(await linesOf(path)).toEqual([
    expect.stringMatching(/^GET \/v1\/groups\?q=%EB%AF%B8%EC%98%A4 200 \d+ ms MISS$/),
  ])
  expect((await linesOf(path)).at(-1)).toMatch(/ 200 \d+ ms HIT$/)
  expect((await linesOf('/v1/nothing')).at(-1)).toMatch(/^GET \/v1\/nothing 404 \d+ ms$/)
})

it('ne dit pas qui demande', async () => {
  expect((await linesOf('/v1/groups')).join()).not.toMatch(/127\.0\.0\.1|::1|node/)
})

it('ne se remplit pas des visites de contrôle réussies', async () => {
  expect(await linesOf('/')).toEqual([])
  expect(await linesOf('/healthz')).toEqual([])
})

it('laisse la page d’un autre site lire combien de temps attendre', async () => {
  const { headers } = await fetch(started.url + '/v1/groups')
  expect(headers.get('access-control-allow-origin')).toBe('*')
  expect(headers.get('access-control-expose-headers')).toContain('Retry-After')
})
