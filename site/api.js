// @ts-check
// Parle à l'API, pour `page.js`. Rien ici ne touche à la page : `test/site.test.ts` peut donc l'essayer seul.

/**
 * L'adresse complète d'une demande. Un champ vide ne s'écrit pas.
 * @param {string} base
 * @param {string} path par exemple « /v1/groups/{slug} »
 * @param {Record<string, string>} values
 */
export function urlOf(base, path, values) {
  const filled = path.replace(/\{(\w+)\}/g, (_, name) => encodeURIComponent(values[name] ?? ''))
  const url = new URL(filled, base)
  for (const [name, value] of Object.entries(values)) {
    if (value && !path.includes(`{${name}}`)) url.searchParams.set(name, value)
  }
  return url.href
}

/**
 * Des mois à choisir, à partir du mois en cours à Séoul.
 * @param {number} count
 * @param {Date} [now]
 */
export function monthsFrom(count, now = new Date()) {
  const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' })
    .format(now)
    .split('-')
    .map(Number)
  return Array.from({ length: count }, (_, i) => {
    // En UTC des deux côtés : aucun fuseau ne peut décaler le jour.
    const first = new Date(Date.UTC(Number(year), Number(month) - 1 + i, 1))
    const last = new Date(Date.UTC(Number(year), Number(month) + i, 0))
    return {
      label: first.toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
      from: first.toISOString().slice(0, 10),
      to: last.toISOString().slice(0, 10),
    }
  })
}

const PATIENCE_MS = 90_000
const RETRY_MS = 3_000
/** En dessous, l'API est éveillée, et un message ne ferait que clignoter. */
const NOTICE_MS = 2_500

/**
 * Pose la question, et attend si l'API dort. Pendant son réveil, l'hébergeur garde la demande,
 * la refuse, ou rend une page à lui : dans les trois cas, on réessaie. Une vraie réponse se
 * reconnaît à son format, même quand c'est une erreur.
 * @param {string} url
 * @param {() => void} onSleeping appelé une fois, si l'attente dure
 * @param {{ fetch?: typeof fetch, pause?: (ms: number) => Promise<unknown> }} [tools]
 */
export async function ask(url, onSleeping, tools = {}) {
  const get = tools.fetch ?? fetch
  const pause = tools.pause ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  const start = Date.now()
  const notice = setTimeout(onSleeping, NOTICE_MS)
  try {
    while (Date.now() - start < PATIENCE_MS) {
      const asked = performance.now()
      try {
        const response = await get(url, { signal: AbortSignal.timeout(PATIENCE_MS) })
        if (response.headers.get('content-type')?.includes('json')) {
          return {
            status: response.status,
            cache: response.headers.get('x-cache'),
            duration: Math.round(performance.now() - asked),
            body: await response.json(),
          }
        }
      } catch {
        // Pas de réponse lisible : elle dort encore, ou elle est en panne. On le saura au bout.
      }
      await pause(RETRY_MS)
    }
  } finally {
    clearTimeout(notice)
  }
  throw new Error('The API did not answer. Check your connection, or try again later.')
}
