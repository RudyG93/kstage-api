// Outils communs aux tests : une vraie application, ouverte sur un port libre.
import type { NestExpressApplication } from '@nestjs/platform-express'
import { createApp } from '../src/create-app.js'

export async function startApp(): Promise<{ app: NestExpressApplication; url: string }> {
  const app = await createApp({ logger: false })
  await app.listen(0, '127.0.0.1')
  return { app, url: await app.getUrl() }
}
