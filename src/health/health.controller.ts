// GET /healthz : l'API est-elle debout, et joint-elle sa base ?
// Lu par l'hébergeur et par `docker compose`, pas par les utilisateurs de l'API.
import { Controller, Get } from '@nestjs/common'
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger'
import { sql } from 'kysely'
import { Database } from '../database/database.js'

export class Health {
  @ApiProperty({ enum: ['ok'] })
  status!: 'ok'
}

// Un « controller » relie une adresse à une fonction, comme `app.get('/healthz', …)`.
@ApiTags('Service')
@Controller('healthz')
export class HealthController {
  constructor(private readonly db: Database) {}

  @Get()
  @ApiOkResponse({ type: Health })
  async check(): Promise<Health> {
    // Sans cache, exprès : une réponse gardée cacherait la panne. Si la base ne répond pas,
    // l'erreur part, et `ProblemFilter` en fait un 503.
    await sql`select 1`.execute(this.db)
    return { status: 'ok' }
  }
}
