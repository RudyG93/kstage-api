// Ce qui a une date : les sorties et les concerts. Branché dans `app.module.ts`.
import { Module } from '@nestjs/common'
import { GroupsModule } from '../groups/groups.module.js'
import { CalendarController } from './calendar.controller.js'
import { CalendarService } from './calendar.service.js'

@Module({
  imports: [GroupsModule],
  controllers: [CalendarController],
  providers: [CalendarService],
})
export class CalendarModule {}
