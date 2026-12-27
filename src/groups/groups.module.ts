// Tout ce qui concerne les groupes et les solistes. Branché dans `app.module.ts`.
import { Module } from '@nestjs/common'
import { GroupsController } from './groups.controller.js'
import { GroupsService } from './groups.service.js'

@Module({
  controllers: [GroupsController],
  providers: [GroupsService],
  // Un service reste privé à son module, sauf si on l'exporte. Le calendrier s'en sert pour
  // vérifier qu'un groupe existe.
  exports: [GroupsService],
})
export class GroupsModule {}
