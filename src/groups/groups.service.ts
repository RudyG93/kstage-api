// Va chercher les groupes dans la base et leur donne la forme de la réponse.
// Un « service » contient le travail réel ; le controller ne fait que l'appeler.
import { Injectable, NotFoundException } from '@nestjs/common'
import { sql, type NotNull } from 'kysely'
import { decodeCursor, SLUG, toPage, UUID, type PageQuery } from '../common/pagination.js'
import { kpopWikiPage, musicBrainz } from '../common/source.js'
import { AppConfig } from '../config.js'
import { Database } from '../database/database.js'
import type { GroupsView } from '../database/views.js'
import type { DiscPage, GroupDetails, GroupPage, GroupsQuery, GroupSummary } from './groups.dto.js'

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
    const after = decodeCursor(cursor, { sort: /^\d$/, id: SLUG })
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
      // Les deux colonnes se comparent ensemble : « après la position (1, comet) ».
      .$if(after !== null, (query) =>
        query.where((eb) =>
          eb(eb.refTuple('rank', 'slug'), '>', eb.tuple(Number(after![0]), after![1])),
        ),
      )
      .orderBy('rank')
      .orderBy('slug')
      .limit(limit + 1)
      .execute()

    const page = toPage(rows, limit, ({ rank, slug }) => [String(rank), slug])
    return { data: page.rows.map((row) => this.summarize(row)), next_cursor: page.next_cursor }
  }

  async get(slug: string): Promise<GroupDetails> {
    const group = await this.find(slug)
    const members = await this.db
      .selectFrom('api.members')
      .select(['stage_name', 'status'])
      .where('group_slug', '=', slug)
      // Ceux qui en font partie d'abord, puis les autres, chacun par ordre alphabétique.
      .orderBy(sql`status in ('active', 'hiatus')`, 'desc')
      .orderBy('stage_name')
      .execute()

    return {
      ...this.summarize(group),
      debut_date: group.debut_date,
      disbanded_year: group.disbanded_year,
      members,
      sources: [
        ...(group.wiki_page ? [kpopWikiPage(group.wiki_page)] : []),
        ...(group.mbid ? [musicBrainz('artist', group.mbid)] : []),
      ],
    }
  }

  async listDiscs(slug: string, { cursor, limit }: PageQuery): Promise<DiscPage> {
    const after = decodeCursor(cursor, { sort: /^\d{4}-\d{2}-\d{2}$/, id: UUID })
    // Un groupe sans disque a une liste vide ; un groupe qui n'existe pas, une erreur 404.
    const group = await this.find(slug)

    const rows = await this.db
      .selectFrom('api.discs')
      .select(['mbid', 'title', 'kind', 'release_date', 'date_precision', 'sort_key'])
      .where('group_slug', '=', slug)
      .$if(after !== null, (query) =>
        query.where((eb) => eb(eb.refTuple('sort_key', 'mbid'), '<', eb.tuple(...after!))),
      )
      .orderBy('sort_key', 'desc')
      .orderBy('mbid', 'desc')
      .limit(limit + 1)
      .execute()

    const page = toPage(rows, limit, ({ sort_key, mbid }) => [sort_key, mbid])
    return {
      data: page.rows.map(({ mbid, title, kind, release_date, date_precision }) => ({
        title,
        kind,
        release_date,
        date_precision,
        kstage_url: this.config.kstageUrl + group.kstage_path,
        source: musicBrainz('release-group', mbid),
      })),
      next_cursor: page.next_cursor,
    }
  }

  /** Le groupe, ou une erreur 404. Un artiste discret se trouve : on l'a demandé par son nom. */
  async find(slug: string): Promise<GroupsView> {
    const group = SLUG.test(slug)
      ? await this.db
          .selectFrom('api.groups')
          .selectAll()
          .where('slug', '=', slug)
          .executeTakeFirst()
      : undefined
    if (group) return group
    // Une erreur HTTP se lance comme une erreur ordinaire ; `ProblemFilter` lui donne sa forme.
    throw new NotFoundException(`Unknown group: ${slug}. Find its slug with /v1/groups?q=`)
  }

  private summarize(
    group: Pick<GroupsView, 'slug' | 'name' | 'kind' | 'agency' | 'status' | 'kstage_path'>,
  ): GroupSummary {
    const { slug, name, kind, agency, status, kstage_path } = group
    return { slug, name, kind, agency, status, kstage_url: this.config.kstageUrl + kstage_path }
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
