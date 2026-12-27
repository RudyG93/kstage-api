// Fabrique l'application, sans l'ouvrir au réseau.
// Utilisé par `main.ts` et par les tests : ils essaient donc exactement ce qui tourne en ligne.
import 'reflect-metadata'
import { ValidationPipe, type NestApplicationOptions } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import compression from 'compression'
import { AppModule } from './app.module.js'
import { ProblemFilter } from './common/problem.filter.js'
import { requestLog } from './common/request-log.js'

export async function createApp(
  options: NestApplicationOptions = {},
): Promise<NestExpressApplication> {
  // NestJS s'appuie sur Express : c'est le même serveur, avec une organisation en plus.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, options)

  // Inutile d'annoncer au monde quel serveur répond.
  app.disable('x-powered-by')

  // Des middlewares ordinaires, comme en Express : ils voient passer toutes les demandes.
  app.use(requestLog)
  // Une liste compressée pèse plusieurs fois moins, et l'hébergeur compte les octets.
  app.use(compression())

  // L'API est publique : n'importe quel site a le droit de la lire depuis un navigateur. Un
  // navigateur cache ces en-têtes à la page qui appelle, sauf si on les nomme ici.
  const exposedHeaders = ['Retry-After', 'X-Cache', 'X-RateLimit-Limit', 'X-RateLimit-Remaining']
  app.enableCors({ origin: '*', methods: ['GET'], exposedHeaders })

  // Un « pipe » reçoit les données d'une demande AVANT le controller, pour les vérifier ou
  // les convertir. Celui-ci lit les règles écrites dans les classes (`@Max(100)`…).
  // En Express, on l'écrirait à la main au début de chaque route.
  app.useGlobalPipes(
    new ValidationPipe({
      // « ?limit=20 » arrive en texte : converti en nombre.
      transform: true,
      // Un paramètre inconnu est refusé. « ?limt=20 » ignoré en silence ferait croire
      // que le filtre a marché.
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  )

  // Un « filter » attrape toutes les erreurs, comme le middleware d'erreur d'Express.
  app.useGlobalFilters(new ProblemFilter())

  // Ferme les connexions à la base quand l'hébergeur arrête le serveur.
  app.enableShutdownHooks()
  return app
}
