import { Module } from "@nestjs/common";
import { AiRpaModule } from "../ai-rpa/ai-rpa.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ChatController } from "./chat.controller";
import { ChatGateway } from "./chat.gateway";
import { ChatService } from "./chat.service";

@Module({
  imports: [PrismaModule, AiRpaModule],
  controllers: [ChatController],
  providers: [ChatService, ChatGateway],
})
export class ChatModule {}
