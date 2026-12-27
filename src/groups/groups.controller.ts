// Les adresses /v1/groups. Aucun SQL ici : le controller reçoit la demande et la documente,
// le service répond.
import { Controller, Get, Query } from '@nestjs/common'
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Problem } from '../common/problem.filter.js'
import { GroupPage, GroupsQuery } from './groups.dto.js'
import { GroupsService } from './groups.service.js'

@ApiTags('Groups')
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
}
