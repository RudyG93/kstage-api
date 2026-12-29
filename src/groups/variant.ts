// Reconnaît, à son titre, une version d'un disque : instrumentale, accélérée, en anglais…
// Kpop Wiki les range avec les vrais disques, et le site ne les montre pas.
//
// Repris de `isVariant`, dans `src/lib/discs/album-title.ts` de KStage, où ces listes de mots
// ont été mises au point. Utilisé par `discography.ts`.

/** « GO LIVE », de Stray Kids, est un vrai album : d'où l'exception devant `live`. */
const DERIVED =
  /\b(?:remix+(?:es|ed)?|re:works|sped[ -]?up|slowed|instrum\w*|inst|voice memo|only audio|tv size|karaoke|acapella|(?<!\bgo )live|tour|concert|soundtrack|ost|apple music session|extended|holiday|commentary)\b/i

/** Entre parenthèses ou crochets : « (Radio Edit) », « [Side A] », « (+1db) ». */
const RECUT =
  /[([][^()[\]]*\b(?:edit|mix|video|side\s*[ab]|packages?)\b[^()[\]]*[)\]]|\((?:_|\+\d+db\))/i

/** « (Music from … ) » : tiré d'une série ou d'un film. */
const FROM_A_SHOW = /[([](?:music )?from\b/i

/** Le même disque, dans une autre langue ou pour un anniversaire. */
const EDITION =
  /[([][^()[\]]*\b(?:ver|version|edition)\b[^()[\]]*[)\]]|\b(?:korean|japanese|english|chinese|spanish|thai|jpn?|orchestra)\s+ver(?:sion)?\b|\banniversary\b/i

/** « (2024 aespa Remake Version) » : une reprise, donc un vrai disque. */
const REMAKE = /\bremake\b/i

export const isVariant = (title: string) =>
  [DERIVED, RECUT, FROM_A_SHOW].some((pattern) => pattern.test(title)) ||
  (EDITION.test(title) && !REMAKE.test(title))
