// La forme des demandes et des réponses du calendrier : ce que `calendar.controller.ts` accepte,
// et ce que `calendar.service.ts` rend.
import { BadRequestException } from '@nestjs/common'
import { ApiProperty } from '@nestjs/swagger'
import { IsOptional, IsString, MaxLength } from 'class-validator'
import { IsDay, todayInKorea } from '../common/day.js'
import { pageOf, PageQuery } from '../common/pagination.js'
import { Source } from '../common/source.js'

export class CalendarQuery extends PageQuery {
  @ApiProperty({
    required: false,
    description: 'Slug of a group or soloist. Little-known artists only appear when named here.',
    example: 'paper-comet',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  group?: string

  @ApiProperty({
    required: false,
    format: 'date',
    description: 'First day, included. Today in Korea by default.',
    example: '2027-01-01',
  })
  @IsOptional()
  @IsDay()
  from?: string

  @ApiProperty({
    required: false,
    format: 'date',
    description: 'Last day, included.',
    example: '2027-01-31',
  })
  @IsOptional()
  @IsDay()
  to?: string
}

export class ConcertsQuery extends CalendarQuery {
  @ApiProperty({
    required: false,
    description: 'Country, by its English name. `United States` and `united-states` both work.',
    example: 'france',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  country?: string
}

/** Les bornes demandées, ou une erreur 400 si elles sont à l'envers. */
export function daysOf({ from = todayInKorea(), to }: CalendarQuery): {
  from: string
  to: string | undefined
} {
  // « 2027-01-31 » se compare comme un mot : l'ordre alphabétique est celui des jours.
  if (to !== undefined && to < from) {
    throw new BadRequestException(`to (${to}) must not be before from (${from})`)
  }
  return { from, to }
}

export class GroupRef {
  @ApiProperty({ example: 'paper-comet' })
  slug!: string

  @ApiProperty({ example: 'Paper Comet' })
  name!: string
}

/** Ce que les sorties et les concerts ont en commun. */
class CalendarItem {
  @ApiProperty({ format: 'uuid' })
  id!: string

  @ApiProperty({ example: false })
  is_cancelled!: boolean

  @ApiProperty({ type: GroupRef })
  group!: GroupRef

  @ApiProperty({
    format: 'uri',
    description:
      'A release gets its own page a few hours after KStage learns about it. Until then, and for concerts, this is the page of the artist.',
    example: 'https://kstage.vercel.app/comeback/paper-comet-third-orbit',
  })
  kstage_url!: string

  @ApiProperty({ type: Source })
  source!: Source
}

export class Release extends CalendarItem {
  @ApiProperty({ example: 'Third Orbit' })
  title!: string

  @ApiProperty({
    description:
      'Who sings. Usually the name of the group, but a member can release a record alone, like `Sol (Paper Comet)`, or several artists together.',
    example: 'Paper Comet',
  })
  artist!: string

  @ApiProperty({ format: 'date', description: 'Day in Korea.', example: '2027-01-18' })
  date!: string

  @ApiProperty({
    type: String,
    nullable: true,
    pattern: '^\\d{2}:\\d{2}$',
    description: 'Korean time (UTC+9). `null` when it is not known.',
    example: '18:00',
  })
  time!: string | null
}

export class ReleasePage extends pageOf(Release) {}

export class Concert extends CalendarItem {
  @ApiProperty({ example: 'Low Tide' })
  tour!: string

  @ApiProperty({ format: 'date', example: '2027-03-06' })
  start_date!: string

  @ApiProperty({
    format: 'date',
    description: 'Last night. There may be a day off in between.',
    example: '2027-03-07',
  })
  end_date!: string

  @ApiProperty({ type: String, nullable: true, example: 'Salle des Quais' })
  venue!: string | null

  @ApiProperty({ type: String, nullable: true, example: 'Paris' })
  city!: string | null

  // Décrit sur place, sans classe à part : en OpenAPI 3.0, un objet nommé ne peut pas être
  // `null`, et un concert saisi à la main n'a pas toujours de pays.
  @ApiProperty({
    type: 'object',
    nullable: true,
    properties: { slug: { type: 'string' }, name: { type: 'string' } },
    required: ['slug', 'name'],
    additionalProperties: false,
    example: { slug: 'france', name: 'France' },
  })
  country!: { slug: string; name: string } | null

  @ApiProperty({
    type: String,
    nullable: true,
    format: 'uri',
    description: 'Always `null` for concerts in South Korea.',
  })
  ticket_url!: string | null
}

export class ConcertPage extends pageOf(Concert) {}
