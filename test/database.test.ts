// Ce que l'utilisateur de l'API peut faire dans la base, et surtout ce qu'il ne peut pas.
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ApiViews } from '../src/database/views.js'
import { searchKey } from '../src/groups/groups.service.js'

const api = new pg.Client({ connectionString: process.env.DATABASE_URL })
const admin = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL })
beforeAll(() => Promise.all([api.connect(), admin.connect()]))
afterAll(() => Promise.all([api.end(), admin.end()]))

// TypeScript oblige cette liste à suivre `views.ts` ; la base, à suivre cette liste.
const COLUMNS: { [View in keyof ApiViews]: Record<keyof ApiViews[View], string> } = {
  'api.groups': {
    id: 'uuid',
    slug: 'text',
    name: 'text',
    kind: 'text',
    agency: 'text',
    debut_date: 'text',
    status: 'text',
    disbanded_year: 'integer',
    kstage_path: 'text',
    is_unlisted: 'boolean',
    search_keys: 'text[]',
    wiki_page: 'text',
    mbid: 'uuid',
  },
  'api.members': { group_slug: 'text', stage_name: 'text', status: 'text' },
  'api.discs': {
    group_slug: 'text',
    mbid: 'uuid',
    album_id: 'bigint',
    stores: 'text[]',
    title: 'text',
    kind: 'text',
    released_on: 'text',
    date_precision: 'text',
  },
  'api.releases': {
    id: 'uuid',
    group_slug: 'text',
    group_name: 'text',
    kstage_path: 'text',
    is_unlisted: 'boolean',
    is_cancelled: 'boolean',
    source_url: 'text',
    title: 'text',
    date: 'text',
    time: 'text',
    sort_key: 'text',
  },
  'api.concerts': {
    id: 'uuid',
    group_slug: 'text',
    group_name: 'text',
    kstage_path: 'text',
    is_unlisted: 'boolean',
    is_cancelled: 'boolean',
    source_url: 'text',
    tour: 'text',
    start_date: 'text',
    end_date: 'text',
    venue: 'text',
    city: 'text',
    country: 'text',
    country_slug: 'text',
    ticket_url: 'text',
  },
}
const VIEWS = Object.keys(COLUMNS)

/** Toutes les tables et vues sur lesquelles l'utilisateur de l'API a l'un de ces droits. */
async function reachable(privileges: string): Promise<string[]> {
  const { rows } = await admin.query<{ name: string }>(
    `select c.oid::regclass::text as name
     from pg_class c
     where c.relkind in ('r', 'p', 'm', 'v', 'f')
       and c.relnamespace::regnamespace::text not in ('pg_catalog', 'information_schema')
       and has_table_privilege('kstage_api', c.oid, $1)`,
    [privileges],
  )
  return rows.map(({ name }) => name)
}

describe('l’utilisateur de l’API', () => {
  it('lit les vues, et rien d’autre', async () => {
    expect((await reachable('select')).sort()).toEqual(VIEWS.sort())
    for (const view of VIEWS) {
      expect((await api.query(`select * from ${view}`)).rowCount).toBeGreaterThan(0)
    }
    await expect(api.query('select * from public.groups')).rejects.toThrow('permission denied')
  })

  it('n’écrit rien, même en renonçant à la lecture seule', async () => {
    await api.query('set default_transaction_read_only = off')
    for (const attempt of [
      'delete from public.groups',
      'create table api.mine (id int)',
      'create table public.mine (id int)',
    ]) {
      await expect(api.query(attempt)).rejects.toThrow('permission denied')
    }
    await api.query('reset default_transaction_read_only')
    // Et aucun droit d'écriture nulle part, vues comprises.
    expect(await reachable('insert, update, delete, truncate')).toEqual([])
  })

  it('est arrêté au bout de trois secondes', async () => {
    const { rows } = await api.query<{ statement_timeout: string }>('show statement_timeout')
    expect(rows[0]?.statement_timeout).toBe('3s')
  })
})

describe('les vues', () => {
  it.each(Object.entries(COLUMNS))(
    '%s a exactement les colonnes de views.ts',
    async (view, columns) => {
      const { rows } = await admin.query<{ name: string; type: string }>(
        `select attname as name, format_type(atttypid, null) as type
       from pg_attribute
       where attrelid = $1::regclass and attnum > 0`,
        [view],
      )
      expect(Object.fromEntries(rows.map(({ name, type }) => [name, type]))).toEqual(columns)
    },
  )

  it('ne disent rien d’un groupe sans image, qui a pourtant des lignes dans les tables', async () => {
    const { rows } = await admin.query<{ id: string }>(
      `select id from public.groups where slug = 'no-picture-yet'`,
    )
    for (const table of ['discs', 'apple_albums', 'events']) {
      const count = await admin.query(`select 1 from public.${table} where group_id = $1`, [
        rows[0]!.id,
      ])
      expect(count.rowCount).toBeGreaterThan(0)
    }
    for (const view of VIEWS) {
      const slug = view === 'api.groups' ? 'slug' : 'group_slug'
      const hidden = await api.query(`select 1 from ${view} where ${slug} = 'no-picture-yet'`)
      expect(hidden.rowCount).toBe(0)
    }
  })

  it('réduisent les noms comme le fait la recherche', async () => {
    const { rows } = await admin.query<{ spellings: string[]; search_keys: string[] }>(`
      select array[g.name, g.slug] || g.name_aliases as spellings, v.search_keys
      from public.groups g join api.groups v using (slug)`)
    for (const { spellings, search_keys } of rows) {
      expect(search_keys).toEqual(spellings.map(searchKey).filter(Boolean))
    }
  })
})
