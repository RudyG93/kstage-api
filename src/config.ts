// Les réglages, lus une seule fois dans les variables d'environnement.
// Tout ce qui change entre l'ordinateur de Rudy et le serveur est ici, et nulle part ailleurs.
import { Injectable } from '@nestjs/common'

function required(name: string): string {
  const value = process.env[name]
  // Mieux vaut refuser de démarrer que découvrir l'oubli à la première demande.
  if (!value) throw new Error(`Missing environment variable: ${name}`)
  return value
}

// `@Injectable` : NestJS crée cet objet une fois, puis le donne à toute classe qui le
// demande dans son constructeur. C'est « l'injection de dépendances ». Personne n'écrit
// `new AppConfig()`, et un test peut donner un autre objet à la place.
@Injectable()
export class AppConfig {
  readonly port = Number(process.env.PORT ?? 3000)
  readonly databaseUrl = required('DATABASE_URL')
  /** Sans « / » final. Changer de nom de domaine = changer cette variable. */
  readonly kstageUrl = (process.env.KSTAGE_URL ?? 'https://kstage.vercel.app').replace(/\/+$/, '')
}
