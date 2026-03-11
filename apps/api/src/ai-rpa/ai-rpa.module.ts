import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AiRpaController } from "./ai-rpa.controller";
import { AiRpaService } from "./ai-rpa.service";

@Module({
  imports: [PrismaModule],
  controllers: [AiRpaController],
  providers: [AiRpaService],
  exports: [AiRpaService],
})
export class AiRpaModule {}
