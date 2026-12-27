// La table des matières de l'application.
// Un « module » regroupe ce qui va ensemble. NestJS part de celui-ci et suit les `imports`.
import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { ThrottlerModule } from '@nestjs/throttler'
import { CalendarModule } from './calendar/calendar.module.js'
import { limits, VisitorLimitGuard } from './common/visitor-limit.guard.js'
import { AppConfig } from './config.js'
import { CoreModule } from './core.module.js'
import { GroupsModule } from './groups/groups.module.js'
import { HealthController } from './health/health.controller.js'

@Module({
  imports: [
    CoreModule,
    // `forRootAsync` attend que les réglages existent avant de préparer ce module.
    ThrottlerModule.forRootAsync({ inject: [AppConfig], useFactory: limits }),
    GroupsModule,
    CalendarModule,
  ],
  controllers: [HealthController],
  // `APP_GUARD` : ce guard protège toutes les adresses, sans avoir à y penser à chacune.
  providers: [{ provide: APP_GUARD, useClass: VisitorLimitGuard }],
})
export class AppModule {}
