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
  /** Le certificat qui prouve qu'on parle à la vraie base. Vide avec la base d'essai. */
  readonly databaseCaFile = process.env.DATABASE_CA_FILE
  /** Demandes permises à chaque visiteur. */
  readonly limitPerMinute = Number(process.env.LIMIT_PER_MINUTE ?? 60)
  readonly limitPerDay = Number(process.env.LIMIT_PER_DAY ?? 2_000)
  /** L'en-tête où l'hébergeur écrit l'adresse du visiteur. Vide sans hébergeur devant l'API. */
  readonly visitorIpHeader = process.env.VISITOR_IP_HEADER
  /** Sans « / » final. Changer de nom de domaine = changer cette variable. */
  readonly kstageUrl = (process.env.KSTAGE_URL ?? 'https://kstage.vercel.app').replace(/\/+$/, '')
  readonly docsUrl = process.env.DOCS_URL ?? 'https://rudyg93.github.io/kstage-api/'
}
