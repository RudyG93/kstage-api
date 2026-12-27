// Va chercher les groupes dans la base et leur donne la forme de la réponse.
// Un « service » contient le travail réel ; le controller ne fait que l'appeler.
import { Injectable } from '@nestjs/common'
import { sql, type NotNull } from 'kysely'
import { decodeCursor, encodeCursor } from '../common/pagination.js'
import { AppConfig } from '../config.js'
import { Database } from '../database/database.js'
import type { GroupPage, GroupsQuery } from './groups.dto.js'

/** Où s'arrête une page : la qualité de la réponse, puis le slug, qui est unique. */
type Position = [rank: number, slug: string]
const isPosition = (value: unknown): value is Position =>
  Array.isArray(value) &&
  value.length === 2 &&
  Number.isInteger(value[0]) &&
  Math.abs(value[0] as number) < 10 &&
  /^[a-z0-9-]+$/.test(String(value[1]))

/** « (G)I-DLE » → « gidle ». La même réduction que `search_keys`, dans `db/02-api.sql`. */
export function searchKey(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

@Injectable()
export class GroupsService {
  constructor(
    private readonly db: Database,
    private readonly config: AppConfig,
  ) {}

  async list({ q, cursor, limit }: GroupsQuery): Promise<GroupPage> {
    const after = cursor ? decodeCursor(cursor, isPosition) : null
    const search = q?.trim()

    const rows = await this.db
      .with('ranked', (db) =>
        db
          .selectFrom('api.groups')
          .select(['slug', 'name', 'kind', 'agency', 'status', 'kstage_path'])
          .select(search ? rankOf(search).as('rank') : sql<number>`0`.as('rank'))
          // Un artiste discret ne s'impose à personne, mais il se trouve si on le cherche.
          .$if(!search, (query) => query.where('is_unlisted', '=', false)),
      )
      .selectFrom('ranked')
      .selectAll()
      .where('rank', 'is not', null)
      .$narrowType<{ rank: NotNull }>()
      // Comparer les deux colonnes ensemble : « après la position (1, comet) ».
      .$if(after !== null, (query) =>
        query.where(sql<boolean>`(rank, slug) > (${after?.[0]}::int, ${after?.[1]}::text)`),
      )
      .orderBy('rank')
      .orderBy('slug')
      // Un de plus que demandé : s'il existe, il y a une page suivante.
      .limit(limit + 1)
      .execute()

    const page = rows.slice(0, limit)
    const last = page.at(-1)
    return {
      data: page.map(({ slug, name, kind, agency, status, kstage_path }) => ({
        slug,
        name,
        kind,
        agency,
        status,
        kstage_url: this.config.kstageUrl + kstage_path,
      })),
      next_cursor: rows.length > limit && last ? encodeCursor([last.rank, last.slug]) : null,
    }
  }
}

/** 0 : le nom exact. 1 : il commence ainsi. 2 : il le contient. `null` : rien à voir. */
function rankOf(search: string) {
  const key = searchKey(search)
  // « ∞! » n'a ni lettre ni chiffre : il se cherche tel quel.
  if (!key) return sql<number | null>`case when name = ${search} then 0 end`
  // Pas de % ni de _ à protéger dans le LIKE : `key` n'a plus que des lettres et des chiffres.
  return sql<number | null>`(
    select min(case
      when k = ${key} then 0
      when k like ${`${key}%`} then 1
      when k like ${`%${key}%`} then 2
    end)
    from unnest(search_keys) as k
  )`
}
