// Ce que l'API voit de la base : les vues du schéma `api`, écrites dans `db/02-api.sql`.
// Des types seulement, pour Kysely : une colonne mal écrite est refusée à la compilation.
// Une colonne ajoutée là-bas s'ajoute ici. Le test `database.test.ts` compare les deux.

export interface GroupsView {
  id: string
  slug: string
  name: string
  kind: 'group' | 'soloist'
  agency: string | null
  /** « 2024-05-02 ». En texte, exprès : `pg` ferait d'une date un instant, qui recule d'un
   * jour selon le fuseau du serveur. */
  debut_date: string | null
  status: 'pre_debut' | 'active' | 'hiatus' | 'disbanded'
  disbanded_year: number | null
  /** Sa page sur KStage, sans l'adresse du site. */
  kstage_path: string
  /** Absent des listes générales : artiste discret, ou sous-unité sans sortie à son nom. */
  is_unlisted: boolean
  /** Nom, slug et alias, réduits à leurs lettres et chiffres. */
  search_keys: string[]
  wiki_page: string | null
  mbid: string | null
}

export interface MembersView {
  group_slug: string
  stage_name: string
  status: 'active' | 'hiatus' | 'former' | 'pre_debut' | 'deceased'
}

export interface DiscsView {
  group_slug: string
  /** Son identifiant chez MusicBrainz. Ni lui ni `album_id` : le disque vient de Kpop Wiki. */
  mbid: string | null
  /** Son numéro chez Apple. En texte : `pg` ne met pas un bigint dans un nombre JavaScript. */
  album_id: string | null
  /** Les boutiques d'Apple où ce numéro se vend : us, jp, kr, id. */
  stores: string[]
  title: string
  kind: 'album' | 'ep' | 'single'
  /** Le jour tel que KStage le range. À couper selon `date_precision` avant de le montrer. */
  released_on: string
  date_precision: 'day' | 'month' | 'year'
}

/** Ce qu'une sortie et un concert ont en commun. */
export interface EventView {
  id: string
  group_slug: string
  group_name: string
  kstage_path: string
  is_unlisted: boolean
  is_cancelled: boolean
  source_url: string | null
}

export interface ReleasesView extends EventView {
  /** Sa page sur KStage, ou celle de l'artiste tant qu'elle n'en a pas. */
  kstage_path: string
  title: string
  /** Le jour en Corée. */
  date: string
  /** « 18:00 », heure de Corée. `null` : l'heure n'est pas connue. */
  time: string | null
  sort_key: string
}

export interface ConcertsView extends EventView {
  tour: string
  start_date: string
  end_date: string
  venue: string | null
  city: string | null
  country: string | null
  country_slug: string | null
  ticket_url: string | null
}

export interface ApiViews {
  'api.groups': GroupsView
  'api.members': MembersView
  'api.discs': DiscsView
  'api.releases': ReleasesView
  'api.concerts': ConcertsView
}
