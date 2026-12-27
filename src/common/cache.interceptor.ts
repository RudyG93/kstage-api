// Répond depuis le cache quand c'est possible, sans que les controllers n'en sachent rien.
// Posé sur les deux controllers de données, avec `@UseInterceptors`.
//
// Un « interceptor » entoure le controller : il agit avant et après lui, et peut répondre à sa
// place. En Express, un middleware voit passer la demande, mais pas la valeur de la réponse.
import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common'
import type { Request, Response } from 'express'
import { from, lastValueFrom, type Observable } from 'rxjs'
import { Cache, FRESH_SECONDS } from './cache.js'

@Injectable()
export class CacheInterceptor implements NestInterceptor {
  constructor(private readonly cache: Cache) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    // NestJS parle en « Observable », une suite de valeurs à venir. Ici il n'y en a jamais
    // qu'une : on passe par une promesse, plus familière.
    return from(this.answer(context, next))
  }

  private async answer(context: ExecutionContext, next: CallHandler): Promise<unknown> {
    const http = context.switchToHttp()
    // L'adresse complète, paramètres compris, dit tout ce qui fait la réponse.
    const { originalUrl } = http.getRequest<Request>()
    // `next.handle()` lance la suite : la vérification des paramètres, puis le controller.
    const { value, state } = await this.cache.read(originalUrl, () => lastValueFrom(next.handle()))

    const response = http.getResponse<Response>()
    response.setHeader('X-Cache', state)
    // Le navigateur aussi peut la garder. Une correction faite sur KStage met donc dix
    // minutes au plus à se voir partout : cinq ici, cinq chez lui.
    response.setHeader('Cache-Control', `public, max-age=${FRESH_SECONDS}`)
    return value
  }
}
