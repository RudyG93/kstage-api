// Ce que l'API voit de la base : les vues du schéma `api`, écrites dans `db/02-api.sql`.
// Une colonne ajoutée là-bas s'ajoute ici. Le test `database.test.ts` compare les deux.

export interface GroupsView {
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
}

export interface ApiViews {
  'api.groups': GroupsView
}
