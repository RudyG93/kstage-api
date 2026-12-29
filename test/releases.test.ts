// Les sorties : les jours de Corée, les heures jamais inventées, et ce qui reste caché.
import { describe, expect, it } from 'vitest'
import type { ReleasePage } from '../src/calendar/calendar.dto.js'
import { releaseTitle } from '../src/calendar/release-title.js'
import { todayInKorea } from '../src/common/day.js'
import { forge, readByTwos, useApi, type Params } from './app.js'

const { request, get } = useApi()
const list = (params: Params = {}) => get<ReleasePage>('/v1/releases', params)
const JANUARY = { from: '2027-01-01', to: '2027-01-31' }
const titles = ({ data }: ReleasePage) => data.map(({ title }) => title)

it('répond à « les sorties de Paper Comet en janvier 2027 »', async () => {
  expect(await list({ group: 'paper-comet', ...JANUARY, to: '2027-01-20' })).toEqual({
    data: [
      {
        id: '00000000-0000-4000-8000-000000000201',
        title: 'Third Orbit',
        artist: 'Paper Comet',
        date: '2027-01-18',
        time: '18:00',
        is_cancelled: false,
        group: { slug: 'paper-comet', name: 'Paper Comet' },
        kstage_url: 'https://kstage.vercel.app/comeback/paper-comet-third-orbit',
        source: { name: 'Kpop Official', url: null, license: null },
      },
    ],
    next_cursor: null,
  })
})

it('mène à la page de l’artiste tant que la sortie n’a pas la sienne', async () => {
  const { data } = await list({ group: 'mio', ...JANUARY, to: '2027-01-20' })
  expect(data.map(({ kstage_url }) => kstage_url)).toEqual([
    'https://kstage.vercel.app/artists/mio-of-paper-comet',
  ])
})

describe('les dates', () => {
  it('sont celles de Corée, bornes comprises, et aucune heure n’est inventée', async () => {
    const { data } = await list(JANUARY)
    expect(data.map(({ title, date, time }) => [title, date, time])).toEqual([
      // Rangée à minuit en Corée, elle est encore le 31 décembre à Paris.
      ['Perihelion', '2027-01-01', null],
      // Un vrai minuit, puis 18:00, puis l'heure inconnue.
      ['Undertow', '2027-01-18', '00:00'],
      ['Third Orbit', '2027-01-18', '18:00'],
      ['Snowfield', '2027-01-18', null],
      ['Small Hours', '2027-01-18', null],
      // Rangée à 18:00 par le robot des débuts, qui ne connaît pas l'heure.
      ['(N)O-VA debut', '2027-01-20', null],
      ['Noon', '2027-01-25', null],
      ['Daybreak', '2027-01-28', '18:00'],
      ['Lantern', '2027-01-29', '18:00'],
    ])
  })

  it('le lendemain de la borne n’y est pas', async () => {
    expect(titles(await list({ from: '2027-02-01', to: '2027-02-01' }))).toEqual(['Aphelion'])
    expect(titles(await list(JANUARY))).not.toContain('Aphelion')
  })

  it('sans « from », on part d’aujourd’hui en Corée', async () => {
    // On compare à la vraie date, pas à « Out Today » : ce nom ne dit vrai que le jour où la
    // base est créée, et elle peut rester allumée jusqu'au lendemain.
    const all = await list({ from: '2026-01-01' })
    const upcoming = all.data.filter(({ date }) => date >= todayInKorea())
    expect(titles(all)).toContain('Out Yesterday')
    expect(upcoming.length).toBeLessThan(all.data.length)
    expect((await list()).data).toEqual(upcoming)
  })
})

it('« aujourd’hui » change à minuit à Séoul, où que soit le serveur', () => {
  expect(todayInKorea(Temporal.Instant.from('2026-12-31T14:59:59Z'))).toBe('2026-12-31')
  expect(todayInKorea(Temporal.Instant.from('2026-12-31T15:00:00Z'))).toBe('2027-01-01')
})

describe('la visibilité', () => {
  it('ne montre ni sortie cachée, ni groupe sans image, ni clip', async () => {
    const all = (await list({ from: '2000-01-01' })).data.map(({ id }) => id.slice(-3))
    expect(all).not.toContain('209')
    expect(all).not.toContain('210')
    expect(all).not.toContain('211')
    expect((await request('/v1/releases?group=no-picture-yet')).status).toBe(404)
  })

  it('ne montre pas une source que KStage vient d’ajouter, tant qu’on ne l’a pas admise', async () => {
    expect(titles(await list({ ...JANUARY, group: 'paper-comet' }))).not.toContain('Unchecked')
  })

  it('ne montre un artiste discret que si on le demande', async () => {
    expect(titles(await list(JANUARY))).not.toContain('Low Lights')
    expect(titles(await list({ ...JANUARY, group: 'quiet-harbor' }))).toEqual(['Low Lights'])
  })

  it('signale une sortie annulée, sans la cacher', async () => {
    const { data } = await list(JANUARY)
    expect(data.filter(({ is_cancelled }) => is_cancelled).map(({ title }) => title)).toEqual([
      'Noon',
    ])
  })
})

it('crédite chaque source, avec un lien quand il est permis', async () => {
  const { data } = await list({ from: '2027-01-01' })
  expect(Object.fromEntries(data.map(({ title, source }) => [title, source]))).toMatchObject({
    Snowfield: {
      name: 'Kpop Wiki',
      url: 'https://kpop.fandom.com/wiki/Snowfield',
      license: 'CC BY-SA 3.0',
    },
    '(N)O-VA debut': { name: 'Wikipedia', license: 'CC BY-SA 4.0' },
    'Third Orbit': { name: 'Kpop Official', url: null, license: null },
    Undertow: { name: 'YouTube', url: null, license: null },
    // Sans adresse, la source est celle du robot qui a écrit la ligne.
    Perihelion: { name: 'Kpop Wiki', license: 'CC BY-SA 3.0' },
    // Suggérée par un visiteur de KStage, puis saisie à la main.
    Aphelion: { name: 'KStage', url: null, license: null },
    'Small Hours': { name: 'KStage', url: null, license: null },
  })
})

it('se lit page par page, sans trou, même au milieu d’une journée chargée', async () => {
  const pages = await readByTwos((params) => list({ ...JANUARY, ...params }))
  expect(pages).toEqual((await list(JANUARY)).data)
})

it.each([
  ['un jour qui n’existe pas', 'from=2027-02-30'],
  ['un mois en lettres', 'from=janvier'],
  ['une date avec une heure', 'to=2027-01-31T10:00:00Z'],
  ['une date vide', 'from='],
  ['des bornes à l’envers', 'from=2027-02-01&to=2027-01-01'],
  ['une fin déjà passée, sans début', 'to=2020-01-01'],
  ['un pays : ce filtre est aux concerts', 'country=france'],
  ['un curseur bricolé', `cursor=${forge(['2027-01-18 18:00', 'pas-un-uuid'])}`],
])('refuse %s : 400', async (_, query) => {
  expect((await request(`/v1/releases?${query}`)).status).toBe(400)
})

it('dit qu’un groupe n’existe pas, au lieu de répondre « rien de prévu »', async () => {
  const response = await request('/v1/releases?group=paper-commet')
  expect(response.status).toBe(404)
  expect(await response.json()).toMatchObject({
    detail: 'Unknown group: paper-commet. Find its slug with /v1/groups?q=',
  })
})

it('nomme le membre qui sort un disque seul, et le groupe où KStage le range', async () => {
  const { data } = await list({ from: '2027-01-20', to: '2027-01-31' })
  const artists = data.map(({ title, artist, group }) => [title, artist, group.slug])
  expect(artists).toEqual(
    expect.arrayContaining([
      ['Daybreak', 'SOL (Paper Comet)', 'paper-comet'],
      ['Lantern', 'Mio', 'mio'],
    ]),
  )
})

describe('le nom d’une sortie', () => {
  // Les mêmes règles que `displayEventTitle`, dans KStage.
  it.each([
    ['Paper Comet 3rd EP – Third Orbit (2027)', 'Third Orbit'],
    ['Paper Comet Pre-release Single – Ember', 'Ember'],
    ['Paper Comet - Undertow', 'Undertow'],
    ['Paper Comet: Undertow (2027)', 'Undertow'],
    ['Paper Comet 7th Full Album (2027)', 'Paper Comet 7th Full Album'],
    ['Orbit Part.5', 'Orbit Part 5'],
    ['Paper Comet – 4th EP “Low Tide: Part. 2” (2027)', 'Low Tide: Part. 2'],
    ['i-dle', 'i-dle'],
    ['(2027)', '(2027)'],
  ])('%s → %s', (title, expected) => {
    expect(releaseTitle(title, 'Paper Comet')).toBe(expected)
  })

  it('accepte un nom de groupe plein de signes', () => {
    expect(releaseTitle('(N)O-VA - Static', '(N)O-VA')).toBe('Static')
  })
})
