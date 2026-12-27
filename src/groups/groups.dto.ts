// La forme exacte de ce qui entre et de ce qui sort (« DTO » : objet de transfert).
// Ces classes servent trois fois : au type TypeScript, à la vérification des demandes, et à
// la documentation. Elles ne peuvent donc pas se contredire.
import { ApiProperty } from '@nestjs/swagger'
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator'
import { PageQuery } from '../common/pagination.js'
import type { GroupsView } from '../database/views.js'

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

export class GroupPage {
  @ApiProperty({ type: [GroupSummary] })
  data!: GroupSummary[]

  @ApiProperty({ type: String, nullable: true, description: '`null` on the last page.' })
  next_cursor!: string | null
}
