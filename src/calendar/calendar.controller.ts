// Les adresses /v1/releases et /v1/concerts. Le travail est dans `calendar.service.ts`.
import { Controller, Get, Query, UseInterceptors } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger'
import { CacheInterceptor } from '../common/cache.interceptor.js'
import { Problem } from '../common/problem.filter.js'
import { CalendarQuery, ConcertPage, ConcertsQuery, ReleasePage } from './calendar.dto.js'
import { CalendarService } from './calendar.service.js'

@ApiTags('Calendar')
@UseInterceptors(CacheInterceptor)
@Controller('v1')
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get('releases')
  @ApiOperation({
    summary: 'List announced releases, soonest first',
    description:
      'Days and times are Korean (UTC+9). `time` is `null` when only the day is known. ' +
      'For a full back catalogue, use `/v1/groups/{slug}/discs`.',
  })
  @ApiOkResponse({ type: ReleasePage })
  @ApiBadRequestResponse({ type: Problem })
  @ApiNotFoundResponse({ type: Problem, description: 'The group does not exist.' })
  listReleases(@Query() query: CalendarQuery): Promise<ReleasePage> {
    return this.calendar.listReleases(query)
  }

  @Get('concerts')
  @ApiOperation({
    summary: 'List concerts, soonest first',
    description:
      'Days are local to the city of the concert. A run of several nights is one item, from ' +
      '`start_date` to `end_date`, and matches when any part of it falls between `from` and `to`.',
  })
  @ApiOkResponse({ type: ConcertPage })
  @ApiBadRequestResponse({ type: Problem })
  @ApiNotFoundResponse({ type: Problem, description: 'The group does not exist.' })
  listConcerts(@Query() query: ConcertsQuery): Promise<ConcertPage> {
    return this.calendar.listConcerts(query)
  }
}
