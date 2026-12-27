import type { NestExpressApplication } from '@nestjs/platform-express'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { GroupPage } from '../src/groups/groups.dto.js'
import { startApp } from './app.js'
import { contractErrors } from './contract.js'

let app: NestExpressApplication
let url: string
beforeAll(async () => ({ app, url } = await startApp()))
afterAll(() => app.close())

async function get(params: Record<string, string> = {}): Promise<GroupPage> {
  const response = await fetch(`${url}/v1/groups?${new URLSearchParams(params)}`)
  expect(response.status).toBe(200)
  expect(await contractErrors('/v1/groups', response)).toEqual([])
  return (await response.json()) as GroupPage
}
const slugs = ({ data }: GroupPage) => data.map(({ slug }) => slug)
const find = async (q: string) => slugs(await get({ q }))

describe('la liste', () => {
  it('montre les groupes publiés, dans l’ordre, et eux seulement', async () => {
    // Absents : sans image, discret, sous-unité.
    expect(slugs(await get())).toEqual([
      'comet',
      'first-light',
      'halfcomet',
      'infinity',
      'last-tram',
      'low-tide-club',
      'mio',
      'n-ova',
      'paper-comet',
      'sundial',
      'velvet-static',
    ])
  })

  it('dit où en est chaque groupe', async () => {
    const { data } = await get()
    const statusOf = Object.fromEntries(data.map(({ slug, status }) => [slug, status]))
    expect(statusOf).toMatchObject({
      'paper-comet': 'active',
      sundial: 'hiatus',
      'last-tram': 'disbanded',
      'first-light': 'pre_debut',
    })
  })

  it('mène à la bonne page de KStage, celle de l’artiste pour un soliste', async () => {
    const { data } = await get()
    expect(data.find(({ slug }) => slug === 'paper-comet')).toEqual({
      slug: 'paper-comet',
      name: 'Paper Comet',
      kind: 'group',
      agency: 'Tidal Works',
      status: 'active',
      kstage_url: 'https://kstage.vercel.app/groups/paper-comet',
    })
    expect(data.find(({ slug }) => slug === 'mio')).toMatchObject({
      kind: 'soloist',
      kstage_url: 'https://kstage.vercel.app/artists/mio-of-paper-comet',
    })
  })
})

describe('la recherche', () => {
  it('met le nom exact d’abord, puis ceux qui commencent ainsi, puis les autres', async () => {
    expect(await find('comet')).toEqual(['comet', 'halfcomet', 'paper-comet', 'paper-comet-dawn'])
    expect(await find('paper')).toEqual(['paper-comet', 'paper-comet-dawn'])
  })

  it.each([
    ['une autre casse', 'PAPER comet', 'paper-comet'],
    ['sans la ponctuation', 'nova', 'n-ova'],
    ['un alias', 'ppct', 'paper-comet'],
    ['le nom coréen', '페이퍼코멧', 'paper-comet'],
    ['le nom coréen en lettres détachées, comme un Mac l’envoie', '미오'.normalize('NFD'), 'mio'],
    ['un nom sans lettre ni chiffre', '∞!', 'infinity'],
    ['un artiste discret', 'quiet', 'quiet-harbor'],
  ])('trouve par %s', async (_, q, slug) => {
    expect((await find(q))[0]).toBe(slug)
  })

  it('ne trouve jamais un groupe sans image', async () => {
    expect(await find('No Picture Yet')).toEqual([])
  })

  it('prend % et _ pour ce qu’ils sont', async () => {
    expect(await find('%')).toEqual([])
    expect(await find('_')).toEqual([])
  })
})

describe('les pages', () => {
  it.each<Record<string, string>>([{}, { q: 'comet' }])(
    'mises bout à bout, rendent la liste entière (%o)',
    async (filter) => {
      const seen: string[] = []
      let cursor: string | null = null
      do {
        const page: GroupPage = await get({ ...filter, limit: '2', ...(cursor ? { cursor } : {}) })
        expect(page.data.length).toBeLessThanOrEqual(2)
        seen.push(...slugs(page))
        cursor = page.next_cursor
      } while (cursor)
      expect(seen).toEqual(slugs(await get(filter)))
    },
  )

  it('la dernière page, pleine tout juste, n’en annonce pas une vide', async () => {
    const { data } = await get()
    expect((await get({ limit: String(data.length) })).next_cursor).toBeNull()
  })
})

describe('les erreurs', () => {
  const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

  it.each([
    ['limit trop grand', 'limit=101'],
    ['limit à zéro', 'limit=0'],
    ['limit en lettres', 'limit=beaucoup'],
    ['limit vide', 'limit='],
    ['paramètre inconnu', 'limt=20'],
    ['q en double', 'q=a&q=b'],
    ['q trop long', `q=${'a'.repeat(81)}`],
    ['caractère nul', 'q=%00'],
    ['curseur illisible', 'cursor=nimporte'],
    ['curseur d’une autre forme', `cursor=${encoded({ slug: 'comet' })}`],
    ['curseur bricolé', `cursor=${encoded([0, "x'; drop table groups"])}`],
    ['curseur au rang immense', `cursor=${encoded([1e15, 'comet'])}`],
  ])('%s : 400, au format commun', async (_, query) => {
    const response = await fetch(`${url}/v1/groups?${query}`)
    expect(response.status).toBe(400)
    expect(response.headers.get('content-type')).toMatch(/^application\/problem\+json/)
    expect(await contractErrors('/v1/groups', response)).toEqual([])
    expect(await response.json()).toMatchObject({ title: 'Bad Request', status: 400 })
  })

  it('adresse inconnue : 404, au même format', async () => {
    const response = await fetch(`${url}/v1/nothing-here`)
    expect(response.headers.get('content-type')).toMatch(/^application\/problem\+json/)
    expect(await response.json()).toMatchObject({ status: 404, instance: '/v1/nothing-here' })
  })
})
