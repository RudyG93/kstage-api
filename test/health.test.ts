// Les deux adresses de service, `/` et `/healthz`, y compris quand la base est arrêtée.
import { afterEach, expect, it, vi } from 'vitest'
import { startApp } from './app.js'
import { contractErrors } from './contract.js'

afterEach(() => vi.unstubAllEnvs())

it('dit où est la documentation, même base arrêtée, et sans limite', async () => {
  vi.stubEnv('DATABASE_URL', 'postgres://kstage_api:secret@127.0.0.1:1/kstage')
  vi.stubEnv('LIMIT_PER_MINUTE', '1')
  const { app, url } = await startApp()
  for (let i = 0; i < 3; i++) {
    const response = await fetch(url)
    expect(response.status).toBe(200)
    expect(await contractErrors('/', response)).toEqual([])
  }
  await app.close()
})

it('n’accepte jamais une connexion en clair quand un certificat est attendu', async () => {
  // La base d'essai ne sait pas chiffrer : c'est justement ce qu'il faut ici.
  vi.stubEnv('DATABASE_CA_FILE', 'certs/supabase-root-2021.crt')
  const { app, url } = await startApp()
  const response = await fetch(`${url}/healthz`)
  expect(response.status).toBeGreaterThanOrEqual(500)
  await app.close()
})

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

it('une adresse inconnue répond 404, au format commun', async () => {
  const { app, url } = await startApp()
  const response = await fetch(`${url}/v1/nothing-here`)
  expect(response.headers.get('content-type')).toMatch(/^application\/problem\+json/)
  expect(await response.json()).toMatchObject({ status: 404, instance: '/v1/nothing-here' })
  await app.close()
})
