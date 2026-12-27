// Un disque, une ligne. Les cas sont ceux de KStage (`src/lib/discs/merge.test.ts`), relevés
// sur de vraies discographies : l'API doit les trancher comme le site.
import { expect, it } from 'vitest'
import type { DiscsView } from '../src/database/views.js'
import { discographyOf } from '../src/groups/discography.js'

type Case = [title: string, released_on: string, stores: string, kind?: DiscsView['kind']]

/** Les disques qui restent, du plus récent au plus ancien. */
function shown(source: 'apple' | 'musicbrainz', ...cases: Case[]): string[] {
  const rows = cases.map(([title, released_on, stores, kind = 'album'], i): DiscsView => {
    const album_id = source === 'apple' ? String(i) : null
    const mbid = source === 'apple' ? null : String(i)
    const date_precision = 'day'
    const group_slug = 'paper-comet'
    return {
      group_slug,
      mbid,
      album_id,
      stores: stores.split(' '),
      title,
      kind,
      released_on,
      date_precision,
    }
  })
  rows.sort((a, b) => a.released_on.localeCompare(b.released_on))
  return discographyOf(rows).map((disc) => `${disc.released_on} ${disc.title}`)
}

it.each<[string, Case[], string[]]>([
  [
    'le nom coréen et le nom anglais',
    [
      ['딩가딩가', '2020-10-20', 'us jp id', 'single'],
      ['Dingga', '2020-10-20', 'us id', 'single'],
    ],
    ['2020-10-20 Dingga'],
  ],
  [
    'un nom par boutique',
    [
      ['LOVE YOURSELF Ten ‘Tear’', '2018-05-18', 'jp'],
      ['Love Yourself 轉 ‘Tear’', '2018-05-18', 'us id'],
    ],
    ['2018-05-18 Love Yourself 轉 ‘Tear’'],
  ],
  [
    'avec un invité',
    [
      ['Dirty Work', '2025-06-27', 'us', 'single'],
      ['Dirty Work (feat. Flo Milli)', '2025-06-27', 'us', 'single'],
    ],
    ['2025-06-27 Dirty Work'],
  ],
  [
    'avec un invité, ressorti quelques jours après',
    [
      ['eight', '2020-05-06', 'us', 'single'],
      ['eight (feat. SUGA)', '2020-05-11', 'us', 'single'],
    ],
    ['2020-05-06 eight'],
  ],
  [
    'une édition au nom plus long, dans la même boutique',
    [
      ['Ruby', '2025-03-07', 'us'],
      ['Ruby - JENNIE Only', '2025-03-07', 'us'],
    ],
    ['2025-03-07 Ruby'],
  ],
  [
    'une mention en plus',
    [
      ['HOP', '2024-12-13', 'us kr'],
      ['合 (HOP)', '2024-12-13', 'jp'],
    ],
    ['2024-12-13 HOP'],
  ],
  [
    'ressorti des années plus tard : sa première date',
    [
      ['Red Moon', '2022-06-01', 'jp', 'ep'],
      ['Red Moon', '2018-07-16', 'us', 'ep'],
    ],
    ['2018-07-16 Red Moon'],
  ],
  [
    'le single qui annonce l’album',
    [
      ['Looks Can Kill', '2026-10-20', 'us', 'ep'],
      ['Looks Can Kill', '2026-10-05', 'us', 'single'],
    ],
    ['2026-10-20 Looks Can Kill'],
  ],
])('un seul disque : %s', (_, albums, expected) => {
  expect(shown('apple', ...albums)).toEqual(expected)
})

it.each<[string, Case[]]>([
  [
    'deux singles du même jour',
    [
      ['Falling Up', '2024-10-07', 'us jp', 'single'],
      ['NIGHT', '2024-10-07', 'us jp', 'single'],
    ],
  ],
  [
    'presque le même nom, à huit mois d’écart',
    [
      ['DREAMSCAPE', '2024-11-11', 'us'],
      ['DREAM( )SCAPE', '2024-03-25', 'us', 'ep'],
    ],
  ],
  [
    'un titre anglais et un titre japonais, au Japon',
    [
      ['FREEDOM', '2013-05-25', 'jp'],
      ['オレンジ色の空', '2013-05-25', 'jp'],
    ],
  ],
  [
    'l’album, et un single du même nom un an avant',
    [
      ['Renegade', '2026-12-02', 'us'],
      ['Renegade', '2025-12-02', 'us', 'single'],
    ],
  ],
])('deux disques : %s', (_, albums) => {
  expect(shown('apple', ...albums)).toHaveLength(2)
})

it('trois disques le même jour : rien ne dit lequel traduit lequel', () => {
  const albums: Case[] = [
    ['Falling Up', '2024-10-07', 'us', 'single'],
    ['夜', '2024-10-07', 'jp', 'single'],
    ['밤', '2024-10-07', 'kr', 'single'],
  ]
  expect(shown('apple', ...albums)).toHaveLength(3)
})

it('la liste de MusicBrainz n’a pas de doublon à chercher, sauf une ligne écrite deux fois', () => {
  const twice: Case = ['Winter', '2015-01-20', '']
  expect(shown('musicbrainz', ['Winter', '2010-01-20', ''], twice, twice)).toEqual([
    '2015-01-20 Winter',
    '2010-01-20 Winter',
  ])
})
