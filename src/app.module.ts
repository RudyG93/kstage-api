// La table des matières de l'application.
// Un « module » regroupe ce qui va ensemble. NestJS part de celui-ci et suit les `imports`.
import { Module } from '@nestjs/common'
import { CalendarModule } from './calendar/calendar.module.js'
import { CoreModule } from './core.module.js'
import { GroupsModule } from './groups/groups.module.js'
import { HealthController } from './health/health.controller.js'

@Module({
  imports: [CoreModule, GroupsModule, CalendarModule],
  controllers: [HealthController],
})
export class AppModule {}
