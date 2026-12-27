// La connexion à PostgreSQL, partagée par toute l'application.
// Kysely écrit le SQL et connaît le type des colonnes (`views.ts`) ; `pg` l'envoie.
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common'
import { Kysely, PostgresDialect } from 'kysely'
import pg from 'pg'
import { AppConfig } from '../config.js'
import type { ApiViews } from './views.js'

@Injectable()
export class Database extends Kysely<ApiViews> implements OnApplicationShutdown {
  constructor(config: AppConfig) {
    // Un « pool » garde quelques connexions ouvertes et les prête à chaque demande : en
    // ouvrir une neuve à chaque fois coûterait plus cher que la lecture elle-même.
    // Très peu, exprès : cette base est aussi celle du site.
    const pool = new pg.Pool({
      connectionString: config.databaseUrl,
      max: 3,
      connectionTimeoutMillis: 3_000,
      // Une lecture trop longue est arrêtée par PostgreSQL lui-même.
      statement_timeout: 3_000,
    })
    // Une connexion au repos peut être coupée par la base. Sans cette ligne, Node.js
    // prendrait l'erreur pour une panne et arrêterait tout le serveur.
    pool.on('error', (error) => new Logger('Database').warn(error.message))
    super({ dialect: new PostgresDialect({ pool }) })
  }

  async onApplicationShutdown(): Promise<void> {
    await this.destroy()
  }
}
