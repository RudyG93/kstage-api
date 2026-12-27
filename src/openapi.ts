// Décrit l'API au format OpenAPI, à partir des décorateurs du code (`@ApiOkResponse`…).
// `npm run openapi` l'écrit dans `site/openapi.json`, que lit la page de documentation. Le test
// `openapi.test.ts` échoue si ce fichier a vieilli.
import type { INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger'
import { Problem } from './common/problem.filter.js'

export function describeApi(app: INestApplication): OpenAPIObject {
  const info = new DocumentBuilder()
    .setTitle('KStage API')
    .setDescription('Read-only K-pop data: groups, discographies, releases and concerts.')
    .setVersion('1')
    // Ces deux erreurs peuvent venir de n'importe quelle adresse.
    .addGlobalResponse(
      {
        status: 429,
        type: Problem,
        description: 'Too many requests. `Retry-After` says how many seconds to wait.',
      },
      { status: 503, type: Problem, description: 'The database is not reachable.' },
    )
    .build()
  const document = SwaggerModule.createDocument(app, info)

  // Nos erreurs ne sont pas en `application/json`, ce que NestJS écrit partout d'office.
  for (const path of Object.values(document.paths)) {
    for (const [status, response] of Object.entries(path.get?.responses ?? {})) {
      if (Number(status) < 400 || !response || !('content' in response)) continue
      const json = response.content?.['application/json']
      if (json) response.content = { 'application/problem+json': json }
    }
  }
  return document
}
