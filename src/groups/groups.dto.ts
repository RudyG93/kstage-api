// La forme exacte de ce qui entre et de ce qui sort (« DTO » : objet de transfert).
// Ces classes servent trois fois : au type TypeScript, à la vérification des demandes, et à
// la documentation. Elles ne peuvent donc pas se contredire.
//
// `slug!: string` : le « ! » dit à TypeScript que la valeur arrivera, sans constructeur.
import { ApiProperty } from '@nestjs/swagger'
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator'
import { pageOf, PageQuery } from '../common/pagination.js'
import { Source } from '../common/source.js'
import type { DiscsView, GroupsView, MembersView } from '../database/views.js'

export class GroupsQuery extends PageQuery {
  @ApiProperty({
    required: false,
    maxLength: 80,
    description: 'Searches names and aliases, in any script. Case and punctuation are ignored.',
    example: 'comet',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  // PostgreSQL refuse le caractère nul : sans cette ligne, « %00 » donnerait une erreur 500.
  @Matches(/^\P{Cc}*$/u, { message: 'q must not contain control characters' })
  q?: string
}

export class GroupSummary {
  @ApiProperty({ example: 'paper-comet' })
  slug!: string

  @ApiProperty({ example: 'Paper Comet' })
  name!: string

  @ApiProperty({ enum: ['group', 'soloist'] })
  kind!: GroupsView['kind']

  @ApiProperty({ type: String, nullable: true, example: 'Tidal Works' })
  agency!: string | null

  @ApiProperty({ enum: ['pre_debut', 'active', 'hiatus', 'disbanded'] })
  status!: GroupsView['status']

  @ApiProperty({ format: 'uri', example: 'https://kstage.vercel.app/groups/paper-comet' })
  kstage_url!: string
}

export class GroupPage extends pageOf(GroupSummary) {}

export class Member {
  @ApiProperty({ example: 'Haneul' })
  stage_name!: string

  @ApiProperty({ enum: ['active', 'hiatus', 'former', 'pre_debut', 'deceased'] })
  status!: MembersView['status']
}

export class GroupDetails extends GroupSummary {
  @ApiProperty({ type: String, nullable: true, format: 'date', example: '2024-05-02' })
  debut_date!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Only the year: the exact day is often unknown.',
    example: null,
  })
  disbanded_year!: number | null

  @ApiProperty({ type: [Member], description: 'Empty for a soloist.' })
  members!: Member[]

  @ApiProperty({ type: [Source] })
  sources!: Source[]
}

export class GroupResponse {
  @ApiProperty({ type: GroupDetails })
  data!: GroupDetails
}

export class Disc {
  @ApiProperty({ example: 'Night Ferry' })
  title!: string

  @ApiProperty({ enum: ['album', 'ep', 'single'] })
  kind!: DiscsView['kind']

  @ApiProperty({
    pattern: '^\\d{4}(-\\d{2}){0,2}$',
    description: 'As precise as `date_precision` says: `2025-05-14`, `2025-05` or `2025`.',
    example: '2025-05',
  })
  release_date!: string

  @ApiProperty({ enum: ['day', 'month', 'year'], example: 'month' })
  date_precision!: DiscsView['date_precision']

  @ApiProperty({ format: 'uri', example: 'https://kstage.vercel.app/groups/paper-comet' })
  kstage_url!: string

  @ApiProperty({ type: Source })
  source!: Source
}

export class DiscPage extends pageOf(Disc) {}
