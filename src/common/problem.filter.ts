// Toutes les erreurs de l'API ont la même forme : `application/problem+json` (RFC 9457).
// Un outil qui sait lire une erreur sait donc les lire toutes.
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
    const status = error instanceof HttpException ? error.getStatus() : 500

    // Une erreur imprévue va dans le journal, jamais dans la réponse : elle pourrait
    // révéler le nom d'une table ou d'un serveur.
    if (!(error instanceof HttpException)) {
      this.logger.error(error instanceof Error ? error.stack : String(error))
    }

    const problem: Problem = {
      type: 'about:blank',
      title: STATUS_CODES[status] ?? 'Error',
      status,
      detail:
        error instanceof HttpException ? detailOf(error) : 'Something went wrong on our side.',
      instance: request.originalUrl,
    }
    http
      .getResponse<Response>()
      .status(status)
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
