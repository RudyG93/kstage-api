// Réunit les disques qu'Apple Music vend plusieurs fois : un numéro par pays, une réédition,
// un titre coréen et sa traduction. Chaque disque ne doit apparaître qu'une fois.
//
// Repris de `src/lib/discs/merge.ts`, dans KStage, où les règles ont été mises au point sur
// 3 830 vrais disques. L'API doit montrer la même discographie que le site : une règle changée
// là-bas se change ici, et `test/kstage/rules.test.ts` le rappelle chaque jour. Utilisé par `groups.service.ts`.
import type { DiscsView } from '../database/views.js'
import { isVariant } from './variant.js'

type Disc = DiscsView

/** `rows` : tous les disques d'un artiste, du plus ancien au plus récent. */
export function discographyOf(rows: readonly Disc[]): Disc[] {
  // La vue ne mélange jamais les sources. MusicBrainz a déjà une seule fiche par disque ; Kpop
  // Wiki en a une par version. Seuls les deux premiers donnent un numéro à leurs disques.
  const isFromApple = rows.some(({ album_id }) => album_id !== null)
  const discs = isFromApple
    ? withoutRepeats(rows)
    : rows.filter(({ mbid, title }) => mbid !== null || !isVariant(title))
  return (
    withoutPromoSingles(discs)
      .toSorted(newestFirst)
      // Le même jour et le même titre : rien ne distinguerait les deux lignes.
      .filter((disc, i, all) => i === 0 || newestFirst(all[i - 1]!, disc) !== 0)
  )
}

/** Le plus récent d'abord ; le même jour, par ordre alphabétique. */
const newestFirst = (a: Place, b: Place) =>
  b.released_on.localeCompare(a.released_on) || a.title.localeCompare(b.title)
type Place = Pick<Disc, 'released_on' | 'title'>

/** Ce disque vient-il après la position notée dans le curseur ? */
export const isAfter = (disc: Place, [released_on, title]: readonly [string, string]) =>
  newestFirst({ released_on, title }, disc) < 0

function withoutRepeats(albums: readonly Disc[]): Disc[] {
  const discs: Disc[] = []
  for (const album of albums) {
    const known = discs.find((disc) => isSameDisc(disc, album))
    if (known) known.stores = union(known.stores, album.stores)
    else discs.push({ ...album })
  }
  return foldTwins(foldTwins(discs, hasLongerName), isTranslated)
}

/** Le même disque sous un autre numéro : une autre boutique, ou une réédition. */
function isSameDisc(disc: Disc, album: Disc): boolean {
  if (!isSameSize(disc, album)) return false
  if (disc.title.toLowerCase() === album.title.toLowerCase()) return true
  // « DREAM( )SCAPE » et « DREAMSCAPE » sont deux disques, à huit mois d'écart.
  return nameKey(disc) === nameKey(album) && daysApart(disc, album) <= 14
}

/** Garde un seul disque de chaque paire, sous le meilleur des deux noms. */
function foldTwins(
  discs: readonly Disc[],
  isTwin: (a: Disc, b: Disc, all: readonly Disc[]) => boolean,
): Disc[] {
  const kept: Disc[] = []
  for (const disc of discs) {
    const at = kept.findIndex((other) => isTwin(other, disc, discs))
    if (at < 0) {
      kept.push(disc)
      continue
    }
    const twin = kept[at]!
    const main = nameRank(twin) <= nameRank(disc) ? twin : disc
    kept[at] = { ...main, stores: union(twin.stores, disc.stores) }
  }
  return kept
}

/** Le nom américain d'abord, puis celui en lettres latines, puis le plus court. */
const nameRank = ({ title, stores }: Disc) =>
  (stores.includes('us') ? 0 : 2_000) + (ASIAN.test(title) ? 1_000 : 0) + title.length

/** « HOP » et « 合 (HOP) », le même jour. */
function hasLongerName(a: Disc, b: Disc): boolean {
  if (!isSameDay(a, b)) return false
  const [short, long] = [nameKey(a), nameKey(b)].sort((x, y) => x.length - y.length)
  return short!.length >= 3 && long!.includes(short!)
}

/** « Dingga » et « 딩가딩가 » : les deux seuls disques du jour, l'un traduisant l'autre. */
function isTranslated(a: Disc, b: Disc, all: readonly Disc[]): boolean {
  if (!isSameDay(a, b) || all.filter((disc) => isSameDay(disc, a)).length !== 2) return false
  const isOneNamePerStore = !a.stores.some((store) => b.stores.includes(store))
  // Seule la boutique américaine vend un titre et sa traduction. Au Japon, « FREEDOM » et
  // « オレンジ色の空 » de FTISLAND sont bien deux disques.
  const isTwiceInAmerica = a.stores.includes('us') && b.stores.includes('us')
  return isOneNamePerStore || (isTwiceInAmerica && ASIAN.test(a.title) !== ASIAN.test(b.title))
}

/** Le titre sorti seul pour annoncer l'album du même nom n'est pas un deuxième disque. */
function withoutPromoSingles(discs: readonly Disc[]): Disc[] {
  const isPromo = (single: Disc) =>
    single.kind === 'single' &&
    discs.some(
      (disc) =>
        disc.kind !== 'single' &&
        nameKey(disc) === nameKey(single) &&
        daysApart(disc, single) <= 60,
    )
  return discs.filter((disc) => !isPromo(disc))
}

const ASIAN = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u

/** EP ou album, les sources ne sont pas d'accord ; un single, si. */
const isSameSize = (a: Disc, b: Disc) => (a.kind === 'single') === (b.kind === 'single')

/** À un jour près : le même disque sort le 14 à Séoul, et le 13 en Amérique. */
const isSameDay = (a: Disc, b: Disc) => isSameSize(a, b) && daysApart(a, b) <= 1

const daysApart = (a: Disc, b: Disc) =>
  Math.abs(Date.parse(a.released_on) - Date.parse(b.released_on)) / 86_400_000

const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])]

/** « eight (feat. SUGA) » est « eight », « Part 2 » est « Pt. 2 », « Café » est « CAFE ». */
const nameKey = ({ title }: Disc) =>
  title
    .replace(/[([](?:feat|ft|with|prod)\b[^)\]]*[)\]]/gi, '')
    .replace(/\bpart\b/gi, 'pt')
    // Sépare les accents de leur lettre, les retire, puis recolle les syllabes coréennes, que
    // la première étape avait séparées aussi.
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}+/gu, '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]+/gu, '')
