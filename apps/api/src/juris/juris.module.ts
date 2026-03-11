import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { JurisController, JurisOpsController } from "./juris.controller";
import { JurisService } from "./juris.service";

@Module({
  imports: [PrismaModule],
  controllers: [JurisController, JurisOpsController],
  providers: [JurisService],
})
export class JurisModule {}
