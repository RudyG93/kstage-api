// Limite le nombre de demandes de chaque visiteur. Posé sur toute l'application par
// `app.module.ts`. La bibliothèque `@nestjs/throttler` compte ; ici, on dit qui, et combien.
//
// Un « guard » décide si une demande a le droit de continuer, avant tout le reste : cache,
// vérification des paramètres, controller. En Express, ce serait un des premiers middlewares.
import { Inject, Injectable, Logger, type ExecutionContext } from '@nestjs/common'
import {
  normalizeIp,
  ThrottlerException,
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  type ThrottlerModuleOptions,
} from '@nestjs/throttler'
import type { Request, Response } from 'express'
import { AppConfig } from '../config.js'

export const limits = ({ limitPerMinute, limitPerDay }: AppConfig): ThrottlerModuleOptions => [
  // Au-delà : une minute d'attente. Les en-têtes `X-RateLimit-…` disent ce qu'il reste.
  { name: 'default', ttl: 60_000, limit: limitPerMinute },
  // L'offre gratuite de Render s'arrête à 5 Go par mois. À une demande par seconde, un seul
  // visiteur les userait en quelques jours, sans jamais dépasser la limite par minute.
  // `blockDuration: 0` : pas de punition, on compte simplement les dernières 24 heures.
  { name: 'day', ttl: 86_400_000, limit: limitPerDay, blockDuration: 0, setHeaders: false },
]

@Injectable()
export class VisitorLimitGuard extends ThrottlerGuard {
  @Inject(AppConfig) private readonly config!: AppConfig
  private readonly journal = new Logger('Limit')
  private lastWarning = -Infinity

  /** Qui demande ? Son adresse IP. */
  protected override getTracker(request: Request): Promise<string> {
    const { visitorIpHeader } = this.config
    // Derrière un hébergeur, tout le monde semble venir de la même adresse : la sienne. Il
    // écrit la vraie dans un en-tête. On ne lit que celui-là : `X-Forwarded-For` peut être
    // rempli d'avance par le visiteur, qui changerait d'identité à chaque demande.
    const ip = (visitorIpHeader && request.get(visitorIpHeader)) || request.ip
    // En IPv6, un seul abonné possède des milliards d'adresses : on compte tout le lot.
    return Promise.resolve(normalizeIp(ip ?? 'unknown'))
  }

  /** Un seul compteur par visiteur. D'origine, NestJS en tient un par adresse de l'API. */
  protected override generateKey(_: ExecutionContext, visitor: string, name: string): string {
    return `${name} ${visitor}`
  }

  protected override throwThrottlingException(
    context: ExecutionContext,
    { limit, ttl, timeToBlockExpire }: ThrottlerLimitDetail,
  ): Promise<void> {
    // Une ligne par minute au plus, pas une par demande refusée : le journal d'un jour d'abus
    // doit rester lisible. Sans l'adresse IP, qui est une donnée personnelle.
    if (performance.now() - this.lastWarning > 60_000) {
      this.lastWarning = performance.now()
      this.journal.warn(`Refusing requests: a visitor made over ${limit} in ${ttl / 1_000} s`)
    }
    context.switchToHttp().getResponse<Response>().setHeader('Retry-After', timeToBlockExpire)
    throw new ThrottlerException(`Too many requests. Try again in ${timeToBlockExpire} seconds.`)
  }
}
