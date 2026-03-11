import { Body, Controller, Post } from "@nestjs/common";
import { AiRpaService } from "./ai-rpa.service";

@Controller()
export class AiRpaController {
  constructor(private readonly aiRpa: AiRpaService) {}

  @Post("ai/benefits/decide")
  async decideBenefits(@Body() payload: Record<string, unknown>) {
    return this.aiRpa.decideBenefits(payload);
  }

  @Post("ai/benefits/suggest")
  async suggestBenefits(@Body() payload: Record<string, unknown>) {
    return this.aiRpa.suggestBenefits(payload);
  }

  @Post("ai/documents/draft")
  async draftDocument(@Body() payload: Record<string, unknown>) {
    return this.aiRpa.draftDocument(payload);
  }

  @Post("ai/chat/reply")
  async chatReply(@Body() payload: Record<string, unknown>) {
    return this.aiRpa.chatReply(payload);
  }
}
