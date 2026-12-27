// Les deux adresses de service.
// GET / : l'API est debout, et voici sa documentation. Ne lit pas la base.
// GET /healthz : l'API joint-elle sa base ? Lu par `docker compose` et le contrôle quotidien.
//
// L'hébergeur surveille la première, pas la seconde : il relance un serveur qui répond mal, et
// relancer l'API ne répare pas la base. Ça viderait seulement le cache, au pire moment.
import { Controller, Get } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger'
import { SkipThrottle } from '@nestjs/throttler'
import { sql } from 'kysely'
import { AppConfig } from '../config.js'
import { Database } from '../database/database.js'

export class Home {
  @ApiProperty({ example: 'KStage API' })
  name!: string

  @ApiProperty({ format: 'uri', example: 'https://rudyg93.github.io/kstage-api/' })
  documentation_url!: string

  @ApiProperty({ format: 'uri', example: 'https://kstage.vercel.app' })
  kstage_url!: string
}

export class Health {
  @ApiProperty({ enum: ['ok'] })
  status!: 'ok'
}

// Un « controller » relie une adresse à une fonction, comme `app.get('/healthz', …)`.
@ApiTags('Service')
@Controller()
export class HealthController {
  constructor(
    private readonly db: Database,
    private readonly config: AppConfig,
  ) {}

  @Get()
  // L'hébergeur l'appelle toute la journée : un refus lui ferait croire à une panne.
  @SkipThrottle({ default: true, day: true })
  @ApiOperation({ summary: 'Where to find the documentation' })
  @ApiOkResponse({ type: Home })
  home(): Home {
    const { docsUrl, kstageUrl } = this.config
    return { name: 'KStage API', documentation_url: docsUrl, kstage_url: kstageUrl }
  }

  @Get('healthz')
  @ApiOperation({ summary: 'Check that the API can reach its database' })
  @ApiOkResponse({ type: Health })
  async check(): Promise<Health> {
    // Sans cache, exprès : une réponse gardée cacherait la panne. Si la base ne répond pas,
    // l'erreur part, et `ProblemFilter` en fait un 503.
    await sql`select 1`.execute(this.db)
    return { status: 'ok' }
  }
}
