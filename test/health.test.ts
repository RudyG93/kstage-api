import { afterEach, expect, it, vi } from 'vitest'
import { startApp } from './app.js'
import { contractErrors } from './contract.js'

afterEach(() => vi.unstubAllEnvs())

it('répond ok quand la base répond', async () => {
  const { app, url } = await startApp()
  const response = await fetch(`${url}/healthz`)
  expect(response.status).toBe(200)
  expect(await contractErrors('/healthz', response)).toEqual([])
  await app.close()
})

it('répond 503 quand la base est injoignable, sans dire pourquoi au visiteur', async () => {
  // Le port 1 : personne n'y écoute.
  vi.stubEnv('DATABASE_URL', 'postgres://kstage_api:secret@127.0.0.1:1/kstage')
  const { app, url } = await startApp()
  const response = await fetch(`${url}/healthz`)
  expect(response.status).toBe(503)
  expect(await contractErrors('/healthz', response)).toEqual([])
  expect(await response.text()).not.toMatch(/ECONNREFUSED|127\.0\.0\.1|secret/)
  await app.close()
})
