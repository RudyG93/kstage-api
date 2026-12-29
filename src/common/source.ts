// D'où vient une information, et sous quelle licence. Chaque réponse porte ce crédit : les
// wikis l'exigent, et celui qui réutilise nos données doit pouvoir le reprendre.
// Utilisé par les deux services, au moment d'écrire la réponse.
import { ApiProperty } from '@nestjs/swagger'

export class Source {
  @ApiProperty({ example: 'Kpop Wiki' })
  name!: string

  @ApiProperty({
    type: String,
    nullable: true,
    format: 'uri',
    example: 'https://kpop.fandom.com/wiki/Paper_Comet',
  })
  url!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Licence to respect when you reuse this item. `null` when none is stated.',
    example: 'CC BY-SA 3.0',
  })
  license!: string | null
}

const KPOP_WIKI = { name: 'Kpop Wiki', license: 'CC BY-SA 3.0', isLinked: true }
const YOUTUBE = { name: 'YouTube', license: null, isLinked: false }

// Les sites que KStage lit. Certains sont nommés sans lien : KStage ne renvoie pas vers un
// site concurrent, et l'API ne donne pas de clip.
const SITES: Record<string, { name: string; license: string | null; isLinked: boolean }> = {
  'kpop.fandom.com': KPOP_WIKI,
  'en.wikipedia.org': { name: 'Wikipedia', license: 'CC BY-SA 4.0', isLinked: true },
  'kpopofficial.com': { name: 'Kpop Official', license: null, isLinked: false },
  'soompi.com': { name: 'Soompi', license: null, isLinked: false },
  'youtube.com': YOUTUBE,
  'youtu.be': YOUTUBE,
  // Une date suggérée par un visiteur du site.
  'kstage.vercel.app': { name: 'KStage', license: null, isLinked: false },
}

/** La source d'une sortie ou d'un concert, d'après l'adresse où KStage l'a lu. */
export function sourceOf(url: string | null): Source {
  // Sans adresse, c'est une saisie à la main.
  if (!url || !URL.canParse(url)) return { name: 'KStage', url: null, license: null }
  const host = new URL(url).host.replace(/^(www|m)\./, '')
  const site = SITES[host]
  return {
    name: site?.name ?? host,
    url: site?.isLinked ? url : null,
    license: site?.license ?? null,
  }
}

/** Sans page connue, le lien mène à l'accueil du wiki. */
export function kpopWikiPage(page: string | null): Source {
  const path = page ? `/wiki/${encodeURIComponent(page.replaceAll(' ', '_'))}` : ''
  return {
    name: KPOP_WIKI.name,
    url: `https://kpop.fandom.com${path}`,
    license: KPOP_WIKI.license,
  }
}

/** Nommé sans lien : l'API ne renvoie pas vers un service d'écoute. */
export const APPLE_MUSIC: Source = { name: 'Apple Music', url: null, license: null }

export function musicBrainz(kind: 'artist' | 'release-group', mbid: string): Source {
  return { name: 'MusicBrainz', url: `https://musicbrainz.org/${kind}/${mbid}`, license: 'CC0' }
}
