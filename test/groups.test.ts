// Les groupes, leur fiche et leurs disques : qui se voit, dans quel ordre, et comment on cherche.
import { describe, expect, it } from 'vitest'
import type { DiscPage, GroupPage, GroupResponse } from '../src/groups/groups.dto.js'
import { forge, readByTwos, useApi, type Params } from './app.js'

const { request, get } = useApi()
const list = (params: Params = {}) => get<GroupPage>('/v1/groups', params)
const slugs = ({ data }: GroupPage) => data.map(({ slug }) => slug)
const find = async (q: string) => slugs(await list({ q }))

describe('la liste', () => {
  it('montre les groupes publiés, dans l’ordre, et eux seulement', async () => {
    // Absents : sans image, discret, sous-unité.
    expect(slugs(await list())).toEqual([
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
    const { data } = await list()
    const statusOf = Object.fromEntries(data.map(({ slug, status }) => [slug, status]))
    expect(statusOf).toMatchObject({
      'paper-comet': 'active',
      sundial: 'hiatus',
      'last-tram': 'disbanded',
      'first-light': 'pre_debut',
    })
  })

  it('mène à la bonne page de KStage, celle de l’artiste pour un soliste', async () => {
    const { data } = await list()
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

  it.each<Params>([{}, { q: 'comet' }])('se lit page par page, sans trou (%o)', async (filter) => {
    const pages = await readByTwos((params) => list({ ...filter, ...params }))
    expect(pages).toEqual((await list(filter)).data)
  })

  it('n’annonce pas de suite quand la dernière page est pleine tout juste', async () => {
    const { data } = await list()
    expect((await list({ limit: String(data.length) })).next_cursor).toBeNull()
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

describe('la fiche', () => {
  const read = async (slug: string) =>
    (await get<GroupResponse>(`/v1/groups/${slug}`, {}, '/v1/groups/{slug}')).data

  it('donne les membres, ceux d’aujourd’hui d’abord, et les crédits', async () => {
    expect(await read('paper-comet')).toEqual({
      slug: 'paper-comet',
      name: 'Paper Comet',
      kind: 'group',
      agency: 'Tidal Works',
      status: 'active',
      debut_date: '2024-05-02',
      disbanded_year: null,
      kstage_url: 'https://kstage.vercel.app/groups/paper-comet',
      members: [
        { stage_name: 'Haneul', status: 'active' },
        { stage_name: 'Mio', status: 'hiatus' },
        { stage_name: 'Sol', status: 'active' },
        { stage_name: 'Ari', status: 'former' },
      ],
      sources: [
        {
          name: 'Kpop Wiki',
          url: 'https://kpop.fandom.com/wiki/Paper_Comet',
          license: 'CC BY-SA 3.0',
        },
        {
          name: 'MusicBrainz',
          url: 'https://musicbrainz.org/artist/00000000-0000-4000-8000-0000000000aa',
          license: 'CC0',
        },
      ],
    })
  })

  it('ne donne que l’année d’une séparation', async () => {
    expect(await read('last-tram')).toMatchObject({ status: 'disbanded', disbanded_year: 2024 })
  })

  it('ne présente pas un soliste comme son propre membre', async () => {
    expect((await read('mio')).members).toEqual([])
  })

  it('existe pour un artiste discret et pour une sous-unité', async () => {
    expect((await read('quiet-harbor')).name).toBe('Quiet Harbor')
    expect((await read('paper-comet-dawn')).name).toBe('Paper Comet Dawn')
  })
})

describe('la discographie', () => {
  const read = (slug: string, params: Params = {}) =>
    get<DiscPage>(`/v1/groups/${slug}/discs`, params, '/v1/groups/{slug}/discs')

  it('va du plus récent au plus ancien, sans jamais inventer un jour', async () => {
    const { data } = await read('paper-comet')
    expect(data.map((disc) => [disc.title, disc.release_date, disc.date_precision])).toEqual([
      ['Second Orbit', '2026-03-09', 'day'],
      ['Second Orbit (Inst.)', '2026-03-09', 'day'],
      ['Night Ferry', '2025-05', 'month'],
      ['Demo Tape', '2024', 'year'],
    ])
    expect(data[2]).toEqual({
      title: 'Night Ferry',
      kind: 'ep',
      release_date: '2025-05',
      date_precision: 'month',
      kstage_url: 'https://kstage.vercel.app/groups/paper-comet',
      source: {
        name: 'MusicBrainz',
        url: 'https://musicbrainz.org/release-group/00000000-0000-4000-8000-000000000103',
        license: 'CC0',
      },
    })
  })

  it('se lit page par page, sans trou, même avec deux disques le même jour', async () => {
    const one = await read('paper-comet', { limit: '1' })
    const next = await read('paper-comet', { limit: '1', cursor: one.next_cursor! })
    expect([one, next].map(({ data }) => data[0]!.title)).toEqual([
      'Second Orbit',
      'Second Orbit (Inst.)',
    ])
    const pages = await readByTwos((params) => read('paper-comet', params))
    expect(pages).toEqual((await read('paper-comet')).data)
  })

  it('vient d’Apple Music s’il connaît l’artiste, sans doublon, ni lien, ni numéro', async () => {
    const { data } = await read('comet')
    expect(data.map((disc) => [disc.title, disc.release_date, disc.date_precision])).toEqual([
      ['Long Way Round', '2026-01-16', 'day'],
      // Un 1er du mois chez Apple est un vrai jour.
      ['First Contact', '2021-10-01', 'day'],
      ['Ice Core', '2020', 'year'],
    ])
    expect(data[0]).toEqual({
      title: 'Long Way Round',
      kind: 'album',
      release_date: '2026-01-16',
      date_precision: 'day',
      kstage_url: 'https://kstage.vercel.app/groups/comet',
      source: { name: 'Apple Music', url: null, license: null },
    })
    expect(JSON.stringify(data)).not.toMatch(/900\d/)
    expect(await readByTwos((params) => read('comet', params))).toEqual(data)
  })

  it('vient de Kpop Wiki quand lui seul connaît l’artiste, sans les autres versions', async () => {
    expect((await read('low-tide-club')).data).toEqual([
      {
        title: 'Ebb',
        kind: 'ep',
        // Le wiki écrit toujours un jour complet : ce 1er du mois en est un vrai.
        release_date: '2025-09-01',
        date_precision: 'day',
        kstage_url: 'https://kstage.vercel.app/groups/low-tide-club',
        source: {
          name: 'Kpop Wiki',
          url: 'https://kpop.fandom.com/wiki/Low_Tide_Club',
          license: 'CC BY-SA 3.0',
        },
      },
    ])
  })

  it.each([
    ['quiet-harbor', 'MusicBrainz', 'Breakwater'],
    ['n-ova', 'Apple Music', 'Flare'],
  ])('ne mélange pas Kpop Wiki aux autres : %s vient de %s', async (slug, name, title) => {
    const { data } = await read(slug)
    expect(data.map((disc) => [disc.title, disc.source.name])).toEqual([[title, name]])
  })

  it('est vide, sans erreur, pour un groupe sans disque', async () => {
    expect(await read('sundial')).toEqual({ data: [], next_cursor: null })
  })

  it('refuse le curseur d’une autre liste', async () => {
    const { next_cursor } = await list({ limit: '1' })
    const path = `/v1/groups/paper-comet/discs?cursor=${next_cursor}`
    expect((await request(path, '/v1/groups/{slug}/discs')).status).toBe(400)
  })
})

describe('les erreurs', () => {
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
    ['curseur vide', 'cursor='],
    ['curseur d’une autre forme', `cursor=${forge({ slug: 'comet' })}`],
    ['curseur bricolé', `cursor=${forge(['0', "x'; drop table groups"])}`],
    ['curseur au rang immense', `cursor=${forge(['999999999999', 'comet'])}`],
  ])('%s : 400, au format commun', async (_, query) => {
    const response = await request(`/v1/groups?${query}`)
    expect(response.status).toBe(400)
    expect(response.headers.get('content-type')).toMatch(/^application\/problem\+json/)
    expect(await response.json()).toMatchObject({ title: 'Bad Request', status: 400 })
  })

  it.each([
    ['inconnu', 'nobody'],
    ['sans image', 'no-picture-yet'],
    ['écrit comme un nom', 'Paper%20Comet'],
    ['fait d’un caractère nul', '%00'],
  ])('un groupe %s : 404, sur la fiche et sur les disques', async (_, slug) => {
    for (const route of ['/v1/groups/{slug}', '/v1/groups/{slug}/discs']) {
      const response = await request(route.replace('{slug}', slug), route)
      expect(response.status).toBe(404)
      expect(await response.json()).toMatchObject({ title: 'Not Found', status: 404 })
    }
  })
})
