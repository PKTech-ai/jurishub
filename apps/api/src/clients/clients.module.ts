import { Module } from "@nestjs/common";
import { AiRpaModule } from "../ai-rpa/ai-rpa.module";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ClientsController } from "./clients.controller";
import { ClientsService } from "./clients.service";
import { LegacyController } from "./legacy.controller";

@Module({
  imports: [NotificationsModule, PrismaModule, AiRpaModule],
  controllers: [ClientsController, LegacyController],
  providers: [ClientsService],
})
export class ClientsModule {}
