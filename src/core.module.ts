// Ce dont tout le monde a besoin : les réglages, la base et le cache.
// `@Global` évite d'importer ce module dans chacun des autres.
import { Global, Module } from '@nestjs/common'
import { Cache } from './common/cache.js'
import { AppConfig } from './config.js'
import { Database } from './database/database.js'

@Global()
@Module({
  providers: [AppConfig, Database, Cache],
  exports: [AppConfig, Database, Cache],
})
export class CoreModule {}
