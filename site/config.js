// @ts-check
// Les seuls réglages de la page, lus par `page.js`. Changer d'adresse ne demande que de changer une ligne ici.

// `docker compose up` ouvre aussi cette page : elle parle alors à l'API de cet ordinateur, où
// les artistes sont inventés.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname)

export const API_URL = isLocal ? 'http://localhost:3000' : 'https://kstage-api.onrender.com'

/** Ce que les champs contiennent à l'ouverture de la page. */
export const EXAMPLE = isLocal
  ? { group: 'paper-comet', q: 'comet', country: 'france' }
  : { group: 'aespa', q: 'le sserafim', country: 'japan' }
