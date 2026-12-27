// GET /healthz : l'API est-elle debout, et joint-elle sa base ?
// Lu par l'hébergeur et par `docker compose`, pas par les utilisateurs de l'API.
import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common'
import { ApiOkResponse, ApiProperty, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger'
import { sql } from 'kysely'
import { Problem } from '../common/problem.filter.js'
import { Database } from '../database/database.js'

export class Health {
  @ApiProperty({ enum: ['ok'] })
  status!: 'ok'
}

// Un « controller » relie une adresse à une fonction, comme `app.get('/healthz', …)`.
@ApiTags('Service')
@Controller('healthz')
export class HealthController {
  private readonly logger = new Logger(HealthController.name)

  constructor(private readonly db: Database) {}

  @Get()
  @ApiOkResponse({ type: Health })
  @ApiServiceUnavailableResponse({ type: Problem })
  async check(): Promise<Health> {
    try {
      await sql`select 1`.execute(this.db)
      return { status: 'ok' }
    } catch (error) {
      this.logger.error(error)
      throw new ServiceUnavailableException('The database is not reachable.')
    }
  }
}
