// Une ligne de journal par demande : « GET /v1/groups?q=comet 200 4 ms MISS ».
// Ni adresse IP, ni navigateur : ce journal dit comment va l'API, pas qui la lit.
// Posé sur toute l'application par `create-app.ts`.
import { Logger } from '@nestjs/common'
import type { NextFunction, Request, Response } from 'express'

const logger = new Logger('Request')
const CHECKS = new Set(['/', '/healthz'])

export function requestLog(request: Request, response: Response, next: NextFunction): void {
  const start = performance.now()
  // « close » arrive toujours, même si le visiteur part avant la fin.
  response.on('close', () => {
    const { statusCode, writableFinished } = response
    // Les visites de contrôle réussies et les demandes refusées noieraient tout le reste. Le
    // guard signale déjà les refus, une fois par minute.
    if (statusCode === 429 || (CHECKS.has(request.path) && statusCode === 200)) return

    const status = writableFinished ? statusCode : 'left'
    const cache = response.get('X-Cache') ?? ''
    const duration = Math.round(performance.now() - start)
    logger.log(`${request.method} ${request.originalUrl} ${status} ${duration} ms ${cache}`.trim())
  })
  next()
}
