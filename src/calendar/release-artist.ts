// Qui chante une sortie. KStage range le disque d'un membre chez son groupe : sans cette règle,
// « WENDY 4th Mini Album – Gleam Hour » serait un disque de Red Velvet.
//
// Repris de `artistOf`, dans `src/lib/events/listen.ts` de KStage : l'API doit dire le même nom
// que le site. `test/kstage/rules.test.ts` les compare. Utilisé par `calendar.service.ts`.
import { plainName } from '../common/plain-name.js'

/** « WENDY 4th Mini Album » → « WENDY » : ce qui suit le nom décrit le format. */
const FORMAT =
  /\s+(?:\d+(?:st|nd|rd|th)|\d+\.\d+|digital|single|mini|full|studio|solo|album|ep|pre-?release|japan(?:ese)?|china|chinese|korean|english|special|repackage|debut|project|winter|summer|christmas)\b.*$/i

const COLLAB = /\s[x×&]\s/i

/** « WENDY (Red Velvet) » pour un membre seul, « A x B » à plusieurs, sinon le groupe. */
export function releaseArtist(title: string, group: { name: string; isSoloist: boolean }): string {
  // Le nom est avant le tiret : « WENDY (Red Velvet) 4th Mini Album – Gleam Hour ».
  const [lead, ...rest] = title.split(/\s+[–—]\s+/)
  const credit = rest.length > 0 ? lead!.replace(/\s*\([^)]*\)/g, '') : ''
  const groupName = plainName(group.name)
  if (!credit || plainName(credit).startsWith(groupName)) return group.name

  const artist = credit.replace(FORMAT, '').trim() || group.name
  // « JEONG EUNJI » est le nom entier d'Eunji : sur sa propre page, un soliste garde le sien.
  if (group.isSoloist && !COLLAB.test(artist)) return group.name
  const isMember = !group.isSoloist && !plainName(artist).includes(groupName)
  return isMember ? `${artist} (${group.name})` : artist
}
