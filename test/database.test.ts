// Ce que l'utilisateur de l'API peut faire dans la base, et surtout ce qu'il ne peut pas.
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { GroupsView } from '../src/database/views.js'
import { searchKey } from '../src/groups/groups.service.js'

const api = new pg.Client({ connectionString: process.env.DATABASE_URL })
const admin = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL })
beforeAll(() => Promise.all([api.connect(), admin.connect()]))
afterAll(() => Promise.all([api.end(), admin.end()]))

/** Toutes les tables et vues sur lesquelles l'utilisateur de l'API a l'un de ces droits. */
async function reachable(privileges: string): Promise<string[]> {
  const { rows } = await admin.query<{ name: string }>(
    `select c.oid::regclass::text as name
     from pg_class c
     where c.relkind in ('r', 'p', 'm', 'v', 'f')
       and c.relnamespace::regnamespace::text not in ('pg_catalog', 'information_schema')
       and has_table_privilege('kstage_api', c.oid, $1)
     order by 1`,
    [privileges],
  )
  return rows.map(({ name }) => name)
}

describe('l’utilisateur de l’API', () => {
  it('lit la vue', async () => {
    const { rows } = await api.query('select slug from api.groups')
    expect(rows.length).toBeGreaterThan(0)
  })

  it('ne lit aucune table', async () => {
    await expect(api.query('select * from public.groups')).rejects.toThrow('permission denied')
    // Le refus vaut pour tout le reste, pas seulement pour la table qu'on a pensé à essayer.
    expect(await reachable('select')).toEqual(['api.groups'])
  })

  it('n’écrit rien, même en renonçant à la lecture seule', async () => {
    await api.query('set default_transaction_read_only = off')
    await expect(api.query('delete from public.groups')).rejects.toThrow('permission denied')
    await expect(api.query('create table api.mine (id int)')).rejects.toThrow('permission denied')
    await expect(api.query('create table public.mine (id int)')).rejects.toThrow(
      'permission denied',
    )
    await api.query('reset default_transaction_read_only')
    // Et aucun droit d'écriture nulle part, vues comprises.
    expect(await reachable('insert, update, delete, truncate')).toEqual([])
  })

  it('est arrêté au bout de trois secondes', async () => {
    const { rows } = await api.query<{ statement_timeout: string }>('show statement_timeout')
    expect(rows[0]?.statement_timeout).toBe('3s')
  })
})

describe('la vue', () => {
  it('a exactement les colonnes de views.ts', async () => {
    // TypeScript oblige cette liste à suivre `GroupsView` ; la base, à suivre cette liste.
    const columns: Record<keyof GroupsView, string> = {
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
    }
    const { rows } = await admin.query<{ name: string; type: string }>(`
      select attname as name, format_type(atttypid, null) as type
      from pg_attribute
      where attrelid = 'api.groups'::regclass and attnum > 0`)
    expect(Object.fromEntries(rows.map(({ name, type }) => [name, type]))).toEqual(columns)
  })

  it('cache un groupe sans image, qui existe pourtant dans la table', async () => {
    const hidden = `slug = 'no-picture-yet'`
    expect((await admin.query(`select 1 from public.groups where ${hidden}`)).rowCount).toBe(1)
    expect((await api.query(`select 1 from api.groups where ${hidden}`)).rowCount).toBe(0)
  })

  it('réduit les noms comme le fait la recherche', async () => {
    const { rows } = await admin.query<{ spellings: string[]; search_keys: string[] }>(`
      select array[g.name, g.slug] || g.name_aliases as spellings, v.search_keys
      from public.groups g join api.groups v using (slug)`)
    for (const { spellings, search_keys } of rows) {
      expect(search_keys).toEqual(spellings.map(searchKey).filter(Boolean))
    }
  })

  it('ne donne que l’année d’une séparation', async () => {
    const { rows } = await api.query(
      `select disbanded_year from api.groups where slug = 'last-tram'`,
    )
    expect(rows).toEqual([{ disbanded_year: 2024 }])
  })
})
