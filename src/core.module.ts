// Ce dont tout le monde a besoin : les réglages et la base.
// `@Global` évite d'importer ce module dans chacun des autres.
import { Global, Module } from '@nestjs/common'
import { AppConfig } from './config.js'
import { Database } from './database/database.js'

@Global()
@Module({
  providers: [AppConfig, Database],
  exports: [AppConfig, Database],
})
export class CoreModule {}
