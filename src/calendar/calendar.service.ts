// Va chercher les sorties annoncées et les concerts, pour `calendar.controller.ts`.
import { Injectable } from '@nestjs/common'
import { decodeCursor, toPage, UUID } from '../common/pagination.js'
import { sourceOf } from '../common/source.js'
import { AppConfig } from '../config.js'
import { Database } from '../database/database.js'
import type { EventView } from '../database/views.js'
import { GroupsService } from '../groups/groups.service.js'
import {
  daysOf,
  type CalendarQuery,
  type ConcertPage,
  type ConcertsQuery,
  type ReleasePage,
} from './calendar.dto.js'
import { releaseArtist } from './release-artist.js'
import { releaseTitle } from './release-title.js'

@Injectable()
export class CalendarService {
  constructor(
    private readonly db: Database,
    private readonly config: AppConfig,
    private readonly groups: GroupsService,
  ) {}

  async listReleases(query: CalendarQuery): Promise<ReleasePage> {
    const { group, cursor, limit } = query
    const { from, to } = daysOf(query)
    const after = decodeCursor(cursor, { sort: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/, id: UUID })
    // Une faute dans le nom doit se voir : une liste vide voudrait dire « rien de prévu ».
    if (group !== undefined) await this.groups.find(group)

    const rows = await this.db
      .selectFrom('api.releases')
      // La vue ne dit pas si la page est celle d'un soliste : son adresse, dans l'autre, oui.
      .innerJoin('api.groups', 'api.groups.slug', 'group_slug')
      .selectAll('api.releases')
      .select('api.groups.kstage_path as group_path')
      .where('date', '>=', from)
      .$if(to !== undefined, (query) => query.where('date', '<=', to!))
      // Sans groupe demandé, la liste est générale : pas d'artiste discret.
      .$if(group === undefined, (query) => query.where('api.releases.is_unlisted', '=', false))
      .$if(group !== undefined, (query) => query.where('group_slug', '=', group!))
      // En SQL : `(sort_key, id) > ('2027-01-18 18:00', '…')`. L'heure d'abord, l'identifiant
      // pour départager.
      .$if(after !== null, (query) =>
        query.where((eb) =>
          eb(eb.refTuple('sort_key', 'api.releases.id'), '>', eb.tuple(...after!)),
        ),
      )
      .orderBy('sort_key')
      .orderBy('api.releases.id')
      .limit(limit + 1)
      .execute()

    const page = toPage(rows, limit, ({ sort_key, id }) => [sort_key, id])
    return {
      data: page.rows.map((row) => ({
        id: row.id,
        title: releaseTitle(row.title, row.group_name),
        artist: releaseArtist(row.title, {
          name: row.group_name,
          isSoloist: row.group_path.startsWith('/artists/'),
        }),
        date: row.date,
        time: row.time,
        ...this.describe(row),
      })),
      next_cursor: page.next_cursor,
    }
  }

  async listConcerts(query: ConcertsQuery): Promise<ConcertPage> {
    const { group, country, cursor, limit } = query
    const { from, to } = daysOf(query)
    const after = decodeCursor(cursor, { sort: /^\d{4}-\d{2}-\d{2}$/, id: UUID })
    if (group !== undefined) await this.groups.find(group)

    const rows = await this.db
      .selectFrom('api.concerts')
      .selectAll()
      // Deux soirs dont le premier est passé : le concert est en cours, il reste dans la liste.
      .where('end_date', '>=', from)
      .$if(to !== undefined, (query) => query.where('start_date', '<=', to!))
      .$if(group === undefined, (query) => query.where('is_unlisted', '=', false))
      .$if(group !== undefined, (query) => query.where('group_slug', '=', group!))
      .$if(country !== undefined, (query) =>
        query.where('country_slug', '=', countrySlug(country!)),
      )
      .$if(after !== null, (query) =>
        query.where((eb) => eb(eb.refTuple('start_date', 'id'), '>', eb.tuple(...after!))),
      )
      .orderBy('start_date')
      .orderBy('id')
      .limit(limit + 1)
      .execute()

    const page = toPage(rows, limit, ({ start_date, id }) => [start_date, id])
    return {
      data: page.rows.map(({ country, country_slug, ...row }) => ({
        id: row.id,
        tour: row.tour,
        start_date: row.start_date,
        end_date: row.end_date,
        venue: row.venue,
        city: row.city,
        country: country && country_slug ? { slug: country_slug, name: country } : null,
        ticket_url: row.ticket_url,
        // Sur la page de l'artiste, le site a une partie réservée aux concerts.
        ...this.describe(row, '#tour-dates'),
      })),
      next_cursor: page.next_cursor,
    }
  }

  /** Ce que les sorties et les concerts disent de la même façon. */
  private describe(row: EventView, anchor = '') {
    return {
      is_cancelled: row.is_cancelled,
      group: { slug: row.group_slug, name: row.group_name },
      kstage_url: this.config.kstageUrl + row.kstage_path + anchor,
      source: sourceOf(row.source_url),
    }
  }
}

/** « United States » → « united-states ». La même règle que `country_slug`, dans la vue. */
const countrySlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
