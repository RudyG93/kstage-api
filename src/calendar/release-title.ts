// Le nom d'une sortie, débarrassé de ce que le site d'origine met autour.
// Repris de `displayEventTitle`, dans KStage : l'API doit dire le même nom que le site.
// `test/kstage/rules.test.ts` les compare. Utilisé par `calendar.service.ts`.

/** « Paper Comet 3rd EP – Third Orbit (2027) » → « Third Orbit ». */
export function releaseTitle(title: string, groupName: string): string {
  const withoutYear = (text: string) => text.replace(/\s*\(\d{4}\)\s*$/, '').trim()

  // Un vrai tiret entouré d'espaces sépare l'annonce du nom. Pas le trait d'union : il
  // couperait « Pre-release » ou « i-dle ».
  const afterDash = title
    .split(/\s+[–—]\s+/)
    .at(-1)!
    .trim()
  const isSplit = afterDash !== title && withoutYear(afterDash) !== ''
  const name = (isSplit ? afterDash : withoutGroup(title, groupName))
    // « 13th Mini Album “GOLDEN HOUR: Part. 4” » : le nom est entre guillemets.
    .replace(/^[^“]*\b(?:album|single|ep|release)\s+“([^“”]+)”/i, '$1')

  // « Part.5 » → « Part 5 ».
  return withoutYear(name).replace(/\b(\w+)\.(\d+)\b/g, '$1 $2') || title
}

/** « Paper Comet - Undertow » → « Undertow ». */
function withoutGroup(title: string, groupName: string): string {
  // Un nom comme « (N)O-VA » contient des signes qui ont un sens dans une expression.
  const name = RegExp.escape(groupName.trim())
  return title.replace(new RegExp(`^${name}(?:\\s+\\w+)*\\s*[—–\\-:]\\s*`, 'i'), '')
}
