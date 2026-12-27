// Les concerts : le jour dans la ville, les pays, et les sources qu'on ne redonne pas.
import { describe, expect, it } from 'vitest'
import type { ConcertPage } from '../src/calendar/calendar.dto.js'
import { readByTwos, useApi, type Params } from './app.js'

const { request, get } = useApi()
const list = (params: Params = {}) => get<ConcertPage>('/v1/concerts', params)
const cities = ({ data }: ConcertPage) => data.map(({ city }) => city)
const SPRING = { from: '2027-03-01', to: '2027-05-31' }

it('donne le jour dans la ville, la salle, le pays et la billetterie', async () => {
  const { data } = await list(SPRING)
  expect(data[0]).toEqual({
    id: '00000000-0000-4000-8000-000000000301',
    tour: 'Low Tide',
    start_date: '2027-03-06',
    end_date: '2027-03-07',
    venue: 'Salle des Quais',
    city: 'Paris',
    country: { slug: 'france', name: 'France' },
    is_cancelled: false,
    ticket_url: 'https://tickets.example/low-tide',
    group: { slug: 'paper-comet', name: 'Paper Comet' },
    kstage_url: 'https://kstage.vercel.app/groups/paper-comet#tour-dates',
    source: {
      name: 'Kpop Wiki',
      url: 'https://kpop.fandom.com/wiki/Low_Tide',
      license: 'CC BY-SA 3.0',
    },
  })
})

it('accepte un concert saisi à la main, sans fin, ni pays, ni source', async () => {
  const { data } = await list({ group: 'sundial', ...SPRING })
  expect(data).toMatchObject([
    {
      tour: 'Solstice Fan Meeting',
      start_date: '2027-03-20',
      end_date: '2027-03-20',
      country: null,
      is_cancelled: true,
      source: { name: 'KStage', url: null },
    },
  ])
})

describe('les filtres', () => {
  it('par dates : un concert de deux soirs compte pour chacun des deux', async () => {
    for (const day of ['2027-03-06', '2027-03-07']) {
      expect(cities(await list({ from: day, to: day }))).toEqual(['Paris'])
    }
    expect(cities(await list({ from: '2027-03-05', to: '2027-03-05' }))).toEqual([])
    expect(cities(await list({ from: '2027-03-08', to: '2027-03-08' }))).toEqual([])
  })

  it.each(['united-states', 'United States', 'UNITED STATES'])('par pays : %s', async (country) => {
    expect(cities(await list({ ...SPRING, country }))).toEqual(['Los Angeles'])
  })

  it('par pays et par groupe à la fois', async () => {
    expect(cities(await list({ ...SPRING, country: 'france', group: 'paper-comet' }))).toEqual([
      'Paris',
    ])
    expect(cities(await list({ ...SPRING, country: 'france', group: 'sundial' }))).toEqual([])
  })
})

describe('les sources que l’API ne redonne pas', () => {
  it('ne montre pas un concert appris par KOPIS', async () => {
    expect(cities(await list({ ...SPRING, group: 'velvet-static' }))).toEqual([])
  })

  it('ne donne pas de billetterie en Corée : elle vient peut-être de KOPIS', async () => {
    const { data } = await list({ ...SPRING, group: 'quiet-harbor' })
    expect(data).toMatchObject([{ city: 'Busan', ticket_url: null }])
  })
})

describe('la visibilité', () => {
  it('ne montre ni concert caché, ni groupe sans image, ni artiste discret', async () => {
    expect(cities(await list(SPRING))).toEqual(['Paris', 'Los Angeles', 'Tokyo', 'Seoul'])
  })

  it('montre un artiste discret si on le demande', async () => {
    expect(cities(await list({ ...SPRING, group: 'quiet-harbor' }))).toEqual(['Busan'])
  })
})

it('se lit page par page, sans trou', async () => {
  const pages = await readByTwos((params) => list({ ...SPRING, ...params }))
  expect(pages).toEqual((await list(SPRING)).data)
})

it('répond 404 pour un groupe inconnu, et 400 pour un jour impossible', async () => {
  expect((await request('/v1/concerts?group=nobody')).status).toBe(404)
  expect((await request('/v1/concerts?from=2027-13-01')).status).toBe(400)
})
