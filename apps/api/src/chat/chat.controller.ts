import { Body, Controller, Delete, Get, Param, Post, Query } from "@nestjs/common";
import { ChatService } from "./chat.service";

@Controller("chat")
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get("threads")
  async listThreads(
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
    @Query("scope") scope?: string,
    @Query("scope_id") scopeId?: string,
  ) {
    return this.chat.listThreads({
      limit: Number(limit || 50),
      offset: Number(offset || 0),
      scope: scope?.trim() || undefined,
      scopeId: scopeId ? Number(scopeId) : undefined,
    });
  }

  @Post("threads")
  async createThread(@Body() payload: Record<string, unknown>) {
    return this.chat.createThread(payload);
  }

  @Get("threads/:id")
  async getThread(@Param("id") id: string) {
    return this.chat.getThread(Number(id));
  }

  @Get("threads/:id/messages")
  async listMessages(
    @Param("id") id: string,
    @Query("after_id") afterId?: string,
    @Query("limit") limit?: string,
  ) {
    return this.chat.listMessages(Number(id), {
      afterId: afterId ? Number(afterId) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post("threads/:id/messages")
  async addMessage(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.chat.addMessage(Number(id), payload);
  }

  @Post("threads/:id/assistant")
  async assistant(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.chat.assistantReply(Number(id), payload);
  }

  @Delete("threads/:id")
  async deleteThread(@Param("id") id: string) {
    return this.chat.deleteThread(Number(id));
  }
}
