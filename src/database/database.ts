// La connexion à PostgreSQL, partagée par toute l'application.
// Kysely écrit le SQL et connaît le type des colonnes (`views.ts`) ; `pg` l'envoie.
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common'
import { Kysely, PostgresDialect } from 'kysely'
import pg from 'pg'
import { AppConfig } from '../config.js'
import type { ApiViews } from './views.js'

const READ_TIMEOUT_MS = 3_000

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
      statement_timeout: READ_TIMEOUT_MS,
    })

    // Une connexion peut être coupée par la base, au repos ou en pleine lecture. Pour Node.js,
    // une erreur que personne n'écoute est un accident : il arrêterait tout le serveur.
    const logger = new Logger('Database')
    pool.on('connect', (client) => client.on('error', (error) => logger.warn(error.message)))
    // Le pool répète l'erreur d'une connexion au repos : elle est déjà dans le journal.
    pool.on('error', () => {})

    // Et si la base gèle, elle n'arrête plus rien, et l'API attendrait pour toujours. Une
    // connexion prêtée depuis trop longtemps est donc fermée de notre côté.
    const watches = new Map<pg.PoolClient, NodeJS.Timeout>()
    pool.on('acquire', (client) => {
      watches.set(
        client,
        setTimeout(() => void (client as pg.Client).end(), READ_TIMEOUT_MS + 1_000),
      )
    })
    pool.on('release', (_, client) => {
      clearTimeout(watches.get(client))
      watches.delete(client)
    })

    super({ dialect: new PostgresDialect({ pool }) })
  }

  async onApplicationShutdown(): Promise<void> {
    await this.destroy()
  }
}
