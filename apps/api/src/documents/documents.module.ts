import { Module } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsModule } from "../notifications/notifications.module";
import { AiRpaService } from "../ai-rpa/ai-rpa.service";
import { DocumentsController } from "./documents.controller";
import { DocumentsService } from "./documents.service";

@Module({
  imports: [NotificationsModule],
  controllers: [DocumentsController],
  providers: [DocumentsService, PrismaService, AiRpaService],
})
export class DocumentsModule {}
