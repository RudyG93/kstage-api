// Toutes les erreurs de l'API ont la même forme : `application/problem+json` (RFC 9457).
// Un outil qui sait lire une erreur sait donc les lire toutes.
// Posé sur toute l'application par `create-app.ts`.
import { STATUS_CODES } from 'node:http'
import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common'
import { ApiProperty } from '@nestjs/swagger'
import type { Request, Response } from 'express'
import { isOutage } from '../database/outage.js'

export class Problem {
  @ApiProperty({ example: 'about:blank' })
  type!: string

  @ApiProperty({ example: 'Bad Request' })
  title!: string

  @ApiProperty({ example: 400 })
  status!: number

  @ApiProperty({ example: 'limit must not be greater than 100' })
  detail!: string

  @ApiProperty({ example: '/v1/groups?limit=500' })
  instance!: string
}

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name)

  catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp()
    const request = http.getRequest<Request>()
    const response = http.getResponse<Response>()

    // Ce qu'on dit au visiteur. Une erreur imprévue va dans le journal, jamais dans la
    // réponse : elle pourrait révéler le nom d'une table ou d'un serveur.
    let status = 500
    let detail = 'Something went wrong on our side.'
    if (error instanceof HttpException) {
      status = error.getStatus()
      detail = detailOf(error)
    } else if (isOutage(error)) {
      status = 503
      detail = 'The database is not reachable. Try again in 30 seconds.'
      response.setHeader('Retry-After', 30)
      this.logger.warn(String(error))
    } else {
      this.logger.error(error instanceof Error ? error.stack : String(error))
    }

    const problem: Problem = {
      type: 'about:blank',
      title: STATUS_CODES[status] ?? 'Error',
      status,
      detail,
      instance: request.originalUrl,
    }
    response
      .status(status)
      // Personne ne doit garder une erreur : elle sera peut-être réparée dans la seconde.
      .setHeader('Cache-Control', 'no-store')
      .type('application/problem+json')
      .send(JSON.stringify(problem))
  }
}

/** Le ValidationPipe rend une liste de messages ; les autres erreurs, un seul. */
function detailOf(error: HttpException): string {
  const body = error.getResponse()
  const message = typeof body === 'object' && 'message' in body ? body.message : body
  return Array.isArray(message) ? message.join('; ') : String(message)
}
