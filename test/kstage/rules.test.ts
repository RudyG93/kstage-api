// Trois règles de KStage sont recopiées dans l'API : quels disques sont le même, comment nommer
// une sortie, et qui la chante. Ce test lance le vrai code de KStage et le nôtre sur les mêmes
// cas. Si l'un change sans l'autre, il échoue. Lancé par `run.sh`, donc chaque jour.
//
// Les cas viennent du hasard, et des tests de KStage : chaque nouvelle règle y arrive avec le
// vrai titre qui l'a rendue nécessaire. Le hasard, lui, ne connaît que les règles d'hier.
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { releaseArtist } from '../../src/calendar/release-artist.js'
import { releaseTitle } from '../../src/calendar/release-title.js'
import type { DiscsView } from '../../src/database/views.js'
import { discographyOf } from '../../src/groups/discography.js'

type Row = Pick<DiscsView, 'title' | 'kind' | 'released_on' | 'stores'>

// Le chemin n'est connu qu'au lancement : TypeScript ne peut pas lire ces fichiers, donc on
// écrit ici ce qu'on attend d'eux.
const fromKstage = (file: string) => import(`${process.env.KSTAGE_DIR}/src/lib/${file}`)
const { mergeDiscs } = (await fromKstage('discs/merge.ts')) as {
  mergeDiscs: (apple: object[], brainz: object[], country: null, wiki: object[]) => Row[]
}
const { displayEventTitle } = (await fromKstage('events/title.ts')) as {
  displayEventTitle: (title: string, group: string, episode: null, type: 'release') => string
}
const { artistOf } = (await fromKstage('events/listen.ts')) as {
  artistOf: (release: {
    type: 'release'
    title: string
    groups: { name: string; artist_slug: string | null }
  }) => string
}

/** Tous les textes entre guillemets d'un fichier de KStage, sauf dans ses commentaires. */
function textsOf(file: string): string[] {
  const code = readFileSync(`${process.env.KSTAGE_DIR}/src/lib/${file}`, 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^\s*\/\/.*$/gm, '')
  return [...code.matchAll(/'([^'\n]+)'|"([^"\n]+)"|`([^`$]+)`/g)].map(([, ...found]) =>
    found.find((text) => text !== undefined)!,
  )
}

/** Un hasard qui rend toujours la même suite : un échec se rejoue à l'identique. */
let seed = 20261230
function pick<T>(from: readonly T[]): T {
  // Un générateur classique (« mulberry32 »), en trois multiplications.
  seed = (seed + 0x6d2b79f5) | 0
  let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
  return from[((mixed ^ (mixed >>> 14)) >>> 0) % from.length]!
}
const many = <T>(most: number, make: () => T) =>
  Array.from({ length: pick([...Array(most).keys()]) + 1 }, make)

// Par familles : des titres sans rapport ne feraient jamais jouer les règles.
const TITLES = [
  ['Dingga', '딩가딩가', 'DINGGA', 'Dingga (English Ver.)', 'Dingga - Sped Up'],
  ['HOP', '合 (HOP)', 'Hop (Instrumental)', 'ホップ', 'HO'],
  ['eight', 'eight (feat. SUGA)', 'Eight Pt. 2', 'eight Part 2', '에잇'],
  ['DREAMSCAPE', 'DREAM( )SCAPE', 'Dream()scape', 'Dreamscape - The 5th', '드림'],
  ['Café', 'CAFE', 'Cafe', 'Café (Remix)', 'カフェ'],
  ['GO LIVE', 'Girls (2024 Remake Version)', 'Girls', 'Girls Live', 'Girls (Special Edition)'],
]
// Les vrais disques des tests de KStage, par petits groupes : ceux d'un même test se suivent.
const REAL_DISCS = textsOf('discs/merge.test.ts')
const REAL_FAMILIES = REAL_DISCS.map((_, i) => REAL_DISCS.slice(i, i + 5))
const DAYS = [
  ...['2024-01-01', '2024-03-01', '2024-03-02', '2024-03-03', '2024-03-15', '2024-03-16'],
  ...['2024-04-29', '2024-04-30', '2024-05-01', '2025-03-01'],
]

function artist(): Row[] {
  const titles = many(2, () => pick(pick([TITLES, REAL_FAMILIES]))).flat()
  return many(6, () => ({
    title: pick(titles),
    kind: pick(['album', 'ep', 'single']),
    released_on: pick(DAYS),
    stores: ['us', 'jp', 'kr', 'id'].filter(() => pick([true, false])),
  }))
}

it.each(['apple', 'musicbrainz', 'wiki'] as const)('les mêmes disques, source : %s', (source) => {
  const line = ({ released_on, title, kind }: Row) => `${released_on} ${title} (${kind})`
  for (let i = 0; i < 20_000; i++) {
    const discs = artist().map((row, i) => ({ ...row, album_id: i + 1 }))
    const listed = discs.map((disc) => ({ ...disc, spotify_id: null, apple_music_id: null }))
    const theirs = mergeDiscs(
      source === 'apple' ? discs : [],
      source === 'musicbrainz' ? listed : [],
      null,
      source === 'wiki' ? listed : [],
    )

    // Les lignes telles que la vue `api.discs` les rend, dans l'ordre de `groups.service.ts`.
    const rows = discs
      .toSorted((a, b) => a.released_on.localeCompare(b.released_on))
      .map(({ album_id, ...row }) => ({
        ...row,
        group_slug: 'x',
        album_id: source === 'apple' ? String(album_id) : null,
        mbid: source === 'musicbrainz' ? String(album_id) : null,
        date_precision: 'day' as const,
      }))
    // Un seul écart voulu : le même titre, le même jour, n'est donné qu'une fois.
    const once = theirs.filter(
      ({ title, released_on }, i) =>
        title !== theirs[i - 1]?.title || released_on !== theirs[i - 1]?.released_on,
    )
    expect(discographyOf(rows).map(line), JSON.stringify(discs)).toEqual(once.map(line))
  }
})

it('les mêmes mots pour reconnaître une version', () => {
  // Le hasard ne connaît que quelques mots de ces longues listes : on compare donc les listes.
  const patternsOf = (file: string) => readFileSync(file, 'utf8').match(/(?<=^ {2}|= )\/.+\/i$/gm)
  const ours = patternsOf('src/groups/variant.ts')
  expect(ours).toHaveLength(5)
  expect(patternsOf(`${process.env.KSTAGE_DIR}/src/lib/discs/album-title.ts`)).toEqual(
    expect.arrayContaining(ours!),
  )
})

it('les mêmes noms', () => {
  const GROUPS = ['Paper Comet', 'i-dle', '(G)I-DLE', 'NCT 127', 'P1Harmony', 'IU', 'K.Will']
  const EDITIONS = ['', ' 3rd EP', ' Pre-release Single', ' 1st Full Album', ' Digital Single']
  const DASHES = [' – ', ' — ', ' - ', ': ', ' ', '-']
  const NAMES = [
    'Third Orbit',
    'Part.5',
    'Low – Tide',
    'Mark on Me',
    '(2027)',
    'i-DLE',
    'Vol.1 – A',
  ]
  const YEARS = ['', ' (2027)', ' (2027) ', ' (Repackage)']
  for (let i = 0; i < 20_000; i++) {
    const group = pick(GROUPS)
    const before = pick(['', group, group, group.toLowerCase(), 'WENDY', `V (${group})`, 'IU x V'])
    const title = before + pick(EDITIONS) + pick(DASHES) + pick(NAMES) + pick(YEARS)
    compareNames(title, group)
  }
})

it('les mêmes noms, sur les titres des tests de KStage', () => {
  const texts = ['events/title.test.ts', 'events/listen.test.ts'].flatMap(textsOf)
  const groups = texts.filter((text) => text.length <= 20)
  expect(texts.length).toBeGreaterThan(100)
  for (const title of texts) for (const group of groups) compareNames(title, group)
})

function compareNames(title: string, group: string) {
  // Un seul écart voulu : quand le site ne trouve plus rien à montrer, l'API garde tout.
  const theirs = displayEventTitle(title, group, null, 'release') || title
  expect(releaseTitle(title, group), `${group} | ${title}`).toBe(theirs)
  for (const isSoloist of [true, false]) {
    const groups = { name: group, artist_slug: isSoloist ? 'x' : null }
    expect(releaseArtist(title, { name: group, isSoloist }), `${group} | ${title}`).toBe(
      artistOf({ type: 'release', title, groups }),
    )
  }
}
