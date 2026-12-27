// Les adresses /v1/groups. Aucun SQL ici : le controller reçoit la demande et la documente,
// le service répond.
import { Controller, Get, Param, Query, UseInterceptors } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger'
import { CacheInterceptor } from '../common/cache.interceptor.js'
import { PageQuery } from '../common/pagination.js'
import { Problem } from '../common/problem.filter.js'
import { DiscPage, GroupPage, GroupResponse, GroupsQuery } from './groups.dto.js'
import { GroupsService } from './groups.service.js'

@ApiTags('Groups')
@UseInterceptors(CacheInterceptor)
@Controller('v1/groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  @ApiOperation({
    summary: 'List groups and soloists',
    description:
      'Without `q`, the main directory in alphabetical order. With `q`, every matching artist, ' +
      'best match first.',
  })
  @ApiOkResponse({ type: GroupPage })
  @ApiBadRequestResponse({ type: Problem })
  list(@Query() query: GroupsQuery): Promise<GroupPage> {
    return this.groups.list(query)
  }

  // « :slug » est la partie variable de l'adresse, comme `[slug]` dans Next.js.
  @Get(':slug')
  @ApiOperation({ summary: 'Get a group or soloist, with its members' })
  @ApiParam({ name: 'slug', example: 'paper-comet' })
  @ApiOkResponse({ type: GroupResponse })
  @ApiNotFoundResponse({ type: Problem })
  async get(@Param('slug') slug: string): Promise<GroupResponse> {
    return { data: await this.groups.get(slug) }
  }

  @Get(':slug/discs')
  @ApiOperation({ summary: 'List its albums, EPs and singles, newest first' })
  @ApiParam({ name: 'slug', example: 'paper-comet' })
  @ApiOkResponse({ type: DiscPage })
  @ApiBadRequestResponse({ type: Problem })
  @ApiNotFoundResponse({ type: Problem })
  listDiscs(@Param('slug') slug: string, @Query() query: PageQuery): Promise<DiscPage> {
    return this.groups.listDiscs(slug, query)
  }
}
