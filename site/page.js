// @ts-check
// Chargé par `index.html`. Dessine la page : la phrase du haut, puis une fiche par adresse, écrite d'après
// `openapi.json`. Une adresse ajoutée à l'API apparaît donc ici toute seule.
import { ask, monthsFrom, urlOf } from './api.js'
import { API_URL, EXAMPLE } from './config.js'

/**
 * Crée un élément. Ce qui vient de l'API est toujours posé comme du texte, jamais comme du
 * HTML : un titre malveillant s'afficherait, il ne s'exécuterait pas.
 * @param {string} tag
 * @param {Record<string, unknown>} [props]
 * @param {...(Node | string)} children
 * @returns {any}
 */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}

const byId = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id))
const months = monthsFrom(8)

// ---------------------------------------------------------------- Demande et réponse brutes

/** La couleur d'un morceau d'adresse : celle du trou de la phrase qui le remplit. */
const COLORS = /** @type {Record<string, string>} */ ({
  group: 'group',
  q: 'group',
  country: 'group',
  from: 'month',
  to: 'month',
})

/**
 * « GET https://…/v1/releases?group=aespa », en couleurs, avec un bouton pour copier. Rend la
 * fonction qui change l'adresse. Le bouton, lui, ne bouge jamais : recréé pendant un clic, il
 * perdrait ce clic.
 * @param {any} bar
 */
function requestIn(bar) {
  let current = ''
  const code = el('code')
  const copy = el('button', { type: 'button', className: 'copy' }, 'Copy as curl')
  copy.addEventListener('click', async () => {
    await navigator.clipboard.writeText(`curl "${current}"`)
    copy.textContent = 'Copied'
    setTimeout(() => (copy.textContent = 'Copy as curl'), 1_500)
  })
  bar.className = 'request'
  bar.append(code, copy)

  return (/** @type {string} */ url) => {
    current = url
    const { origin, pathname, searchParams } = new URL(url)
    const path = el('span', { className: 'path' }, pathname)
    code.replaceChildren(el('b', {}, 'GET '), origin, path)
    let separator = '?'
    for (const [name, value] of searchParams) {
      const color = COLORS[name] ?? 'other'
      code.append(`${separator}${name}=`, el('span', { className: color }, value))
      separator = '&'
    }
  }
}

/** Le JSON, mis en forme et en couleurs. */
function highlighted(/** @type {unknown} */ value) {
  const pre = el('pre', { tabIndex: 0 })
  const text = JSON.stringify(value, null, 2)
  const token = /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?/g
  let end = 0
  for (const match of text.matchAll(token)) {
    const [whole, string, colon] = match
    const kind = colon ? 'key' : string ? 'string' : whole === 'null' ? 'null' : 'value'
    pre.append(text.slice(end, match.index), el('span', { className: kind }, string ?? whole))
    end = match.index + (string ?? whole).length
  }
  pre.append(text.slice(end))
  return pre
}

/** L'attente, quand l'API dort. La barre se remplit en une minute : voir `style.css`. */
function sleepingNotice() {
  const seconds = el('span', {}, '0 s')
  const start = Date.now()
  const timer = setInterval(() => {
    if (!seconds.isConnected) return clearInterval(timer)
    seconds.textContent = `${Math.round((Date.now() - start) / 1_000)} s`
  }, 1_000)
  return el(
    'div',
    { className: 'sleeping' },
    el('strong', {}, 'The API is waking up'),
    el('p', {}, 'It sleeps when nobody visits. This can take up to a minute. ', seconds),
    el('div', { className: 'progress' }),
  )
}

/**
 * Le cadre noir où s'affiche une réponse.
 * @param {any} frame
 */
function consoleIn(frame) {
  let latest = 0
  frame.className = 'console'
  /**
   * @param {string} url
   * @param {(notice: Node) => void} [onWait] où dire que l'API se réveille, si ce n'est pas ici
   */
  return async (url, onWait) => {
    // Deux demandes rapprochées : seule la dernière a le droit d'écrire dans le cadre.
    const mine = ++latest
    const show = (/** @type {Node[]} */ ...nodes) => {
      if (mine === latest) frame.replaceChildren(...nodes)
    }
    show(el('p', { className: 'status' }, 'Asking…'))
    try {
      const answer = await ask(url, () => {
        if (mine !== latest) return
        if (onWait) onWait(sleepingNotice())
        else show(sleepingNotice())
      })
      const { status, duration, cache, body } = answer
      const details = [`${duration} ms`, cache && `X-Cache: ${cache}`].filter(Boolean).join(', ')
      const badge = el('b', { className: status < 400 ? 'ok' : 'failed' }, String(status))
      show(el('p', { className: 'status' }, badge, ` ${details}`), highlighted(body))
      return mine === latest ? answer : null
    } catch (error) {
      show(el('p', { className: 'status' }, String(/** @type {Error} */ (error).message)))
      return null
    }
  }
}

// ------------------------------------------------------------------------ La phrase à trous

const question = byId('question')
const reading = byId('reading')
const askQuestion = consoleIn(byId('raw'))
const showRequest = requestIn(byId('request'))

/** Une ligne lisible : le jour en grand, puis ce qui s'y passe. */
function line(/** @type {any} */ item) {
  const start = new Date(item.date ?? item.start_date)
  const end = new Date(item.date ?? item.end_date)
  const inUtc = (/** @type {Date} */ day, /** @type {Intl.DateTimeFormatOptions} */ options) =>
    day.toLocaleDateString('en', { ...options, timeZone: 'UTC' })
  // Du 30 au 2 : le mois du dernier soir doit se voir.
  const isSameMonth = start.getUTCMonth() === end.getUTCMonth()
  const last = inUtc(end, isSameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })
  const first = inUtc(start, { day: 'numeric' })

  const place = [item.venue, item.city, item.country?.name].filter(Boolean).join(', ')
  const time = item.time ? `${item.time} in Korea` : 'Time not announced'
  return el(
    'li',
    { className: item.is_cancelled ? 'cancelled' : '' },
    el('b', { className: 'day' }, +start === +end ? first : `${first}–${last}`),
    el(
      'div',
      {},
      el('strong', {}, item.title ?? item.tour),
      el('span', {}, item.is_cancelled ? 'Cancelled' : 'date' in item ? time : place),
      el('small', {}, `Source: ${item.source.name}`),
    ),
  )
}

/** Ce que la phrase demande, à l'instant : le mois choisi, et l'adresse qu'elle écrit. */
function readQuestion() {
  const { group, path, month } = question.elements
  const { label, from, to } = /** @type {(typeof months)[number]} */ (months[month.selectedIndex])
  // « Stray Kids » devient « stray-kids », comme dans les adresses de KStage.
  const slug = group.value.trim().toLowerCase().replace(/\s+/g, '-')
  return { label, url: urlOf(API_URL, path.value, { group: slug, from, to }) }
}

async function submitQuestion() {
  const { label, url } = readQuestion()
  reading.replaceChildren(el('p', { className: 'empty' }, 'Asking…'))
  const answer = await askQuestion(url, (notice) => reading.replaceChildren(notice))
  if (!answer) return reading.replaceChildren()
  const { data, detail, next_cursor } = answer.body
  if (!data) return reading.replaceChildren(el('p', { className: 'empty' }, detail))
  if (data.length === 0) {
    return reading.replaceChildren(
      el('p', { className: 'empty' }, `Nothing announced for ${label} yet.`),
    )
  }
  const more = next_cursor ? [el('p', { className: 'empty' }, 'And more, with next_cursor.')] : []
  reading.replaceChildren(el('ol', {}, ...data.map(line)), ...more)
}

function openQuestion() {
  const { group, path, month } = question.elements
  group.value = EXAMPLE.group
  month.append(...months.map(({ label }) => el('option', {}, label)))
  // Le 28 décembre, c'est janvier qui intéresse : on ouvre sur le mois qu'il sera dans dix jours.
  const soon = monthsFrom(1, new Date(Date.now() + 10 * 86_400_000))[0]
  month.selectedIndex = months.findIndex(({ from }) => from === soon?.from)

  // Un trou est aussi large que ce qu'il contient, comme un mot dans une phrase.
  const fit = () => {
    for (const blank of [group, path, month]) {
      const text = blank.selectedOptions?.[0].textContent ?? blank.value
      const ruler = el('span', { className: 'ruler' }, text || 'group')
      question.append(ruler)
      blank.style.width = `${Math.ceil(ruler.offsetWidth) + 2}px`
      ruler.remove()
    }
  }
  // Une première fois avec la police de secours, une autre quand la vraie est arrivée.
  fit()
  void document.fonts.ready.then(fit)
  addEventListener('resize', fit)

  // L'adresse s'écrit pendant qu'on remplit la phrase. La demande part quand elle est finie :
  // tout de suite après un choix dans une liste, au bouton ou à « Entrée » après une saisie.
  const refresh = () => {
    fit()
    byId('question-start').textContent = path.selectedIndex === 0 ? 'What is' : 'Where is'
    showRequest(readQuestion().url)
  }
  refresh()
  question.addEventListener('input', refresh)
  for (const list of [path, month]) {
    list.addEventListener('change', () => question.checkValidity() && void submitQuestion())
  }
  question.addEventListener('submit', (/** @type {Event} */ event) => {
    event.preventDefault()
    void submitQuestion()
  })
  void submitQuestion()
}

// -------------------------------------------------------------------------- La référence

/** « `time` est `null` » : les mots entre accents graves deviennent du code. */
const prose = (/** @type {string} */ text = '') =>
  text.split('`').map((part, i) => (i % 2 ? el('code', {}, part) : part))

const idOf = (/** @type {string} */ path) =>
  path
    .replace(/^\/v1\//, '')
    .replace(/\W+/g, '-')
    .replace(/-$/, '')

/**
 * Les champs d'une réponse, un par ligne : « data[].source.name ».
 * @param {any} spec
 * @param {any} schema
 * @param {string} [prefix]
 * @returns {{ name: string, type: string, about: string }[]}
 */
function fieldsOf(spec, schema, prefix = '') {
  const name = (schema.$ref ?? schema.allOf?.[0].$ref)?.split('/').pop()
  if (name) return fieldsOf(spec, spec.components.schemas[name], prefix)
  if (schema.type === 'array') return fieldsOf(spec, schema.items, `${prefix}[]`)
  if (schema.properties) {
    return Object.entries(schema.properties).flatMap(([key, value]) =>
      fieldsOf(spec, value, prefix ? `${prefix}.${key}` : key),
    )
  }
  const type = schema.enum?.join(' | ') ?? schema.format ?? schema.type
  const about = schema.description ?? ''
  return [{ name: prefix, type: schema.nullable ? `${type} or null` : type, about }]
}

/** Un champ de formulaire pour un paramètre de l'API. */
function field(
  /** @type {any} */ { name, required, description, schema },
  /** @type {string} */ value,
) {
  const type = schema.format === 'date' ? 'date' : schema.type === 'integer' ? 'number' : 'text'
  const input = el('input', { name, type, value, required, autocomplete: 'off', spellcheck: false })
  if (type === 'number') Object.assign(input, { min: schema.minimum, max: schema.maximum })
  if (schema.default) input.placeholder = String(schema.default)
  return el(
    'label',
    {},
    el('span', { className: 'name' }, name, required ? el('em', {}, ' required') : ''),
    input,
    el('span', { className: 'about' }, ...prose(description)),
  )
}

/** La fiche d'une adresse : ce qu'elle fait, ses champs à remplir, et sa réponse. */
function endpoint(
  /** @type {any} */ spec,
  /** @type {string} */ path,
  /** @type {any} */ operation,
) {
  // De quoi obtenir une réponse intéressante au premier clic, et courte.
  const initial = /** @type {Record<string, string>} */ ({
    slug: EXAMPLE.group,
    q: EXAMPLE.q,
    from: months[0]?.from ?? '',
    limit: '5',
    ...(path.endsWith('concerts') ? { country: EXAMPLE.country } : { group: EXAMPLE.group }),
  })
  const isPaging = (/** @type {any} */ { name }) => name === 'cursor' || name === 'limit'
  const parameters = (operation.parameters ?? []).toSorted(
    (/** @type {any} */ a, /** @type {any} */ b) => Number(isPaging(a)) - Number(isPaging(b)),
  )

  const request = el('div')
  const showRequest = requestIn(request)
  const frame = el('div')
  const run = consoleIn(frame)
  frame.append(el('p', { className: 'status' }, 'Press Run to see a real answer.'))
  const form = el(
    'form',
    {},
    ...parameters.map((/** @type {any} */ p) => field(p, initial[p.name] ?? '')),
    el('button', { type: 'submit' }, 'Run'),
  )
  const currentUrl = () => {
    const values = /** @type {Record<string, string>} */ (Object.fromEntries(new FormData(form)))
    return urlOf(API_URL, path, values)
  }
  const refresh = () => showRequest(currentUrl())
  form.addEventListener('input', refresh)
  form.addEventListener('submit', (/** @type {Event} */ event) => {
    event.preventDefault()
    void run(currentUrl())
  })
  refresh()

  const answer = operation.responses['200'].content['application/json'].schema
  const rows = fieldsOf(spec, answer).map(({ name, type, about }) =>
    el(
      'tr',
      {},
      el('th', { scope: 'row' }, name),
      el('td', {}, type),
      el('td', {}, ...prose(about)),
    ),
  )
  return el(
    'article',
    { id: idOf(path) },
    el('h3', {}, el('b', {}, 'GET '), path),
    el('p', { className: 'summary' }, `${operation.summary}.`),
    el('p', {}, ...prose(operation.description)),
    el('div', { className: 'columns' }, form, el('div', {}, request, frame)),
    el(
      'details',
      {},
      el('summary', {}, 'Fields of the answer'),
      el('div', { className: 'scroll' }, el('table', {}, el('tbody', {}, ...rows))),
    ),
  )
}

async function openReference() {
  const spec = await (await fetch('openapi.json')).json()
  const paths = Object.entries(spec.paths).filter(([path]) => path.startsWith('/v1/'))
  byId('routes').replaceChildren(
    ...paths.map(([path]) => el('a', { href: `#${idOf(path)}` }, path)),
  )
  byId('endpoints').replaceChildren(...paths.map(([path, { get }]) => endpoint(spec, path, get)))
  // La fiche visée par l'adresse vient seulement d'exister : le navigateur l'a manquée.
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView()
}

openQuestion()
void openReference()
