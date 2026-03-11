import { Module } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsModule } from "../notifications/notifications.module";
import { SchedulerService } from "./scheduler.service";

@Module({
  imports: [NotificationsModule],
  providers: [SchedulerService, PrismaService],
})
export class SchedulerModule {}
