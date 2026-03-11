import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { mapChatMessage, mapChatThread } from "../common/mappers";
import { PrismaService } from "../prisma/prisma.service";
import { AiRpaService } from "../ai-rpa/ai-rpa.service";

const VALID_ROLES = new Set(["user", "assistant", "system"]);
const VALID_SCOPES = new Set(["case", "client", "general", "ticket"]);

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiRpaService,
  ) {}

  async listThreads(params: { scope?: string; scopeId?: number; limit?: number; offset?: number }) {
    const { scope, scopeId, limit = 50, offset = 0 } = params;
    const where: Record<string, unknown> = {};
    if (scope) where.scope = scope;
    if (scopeId !== undefined) where.scopeId = scopeId;
    const rows = await this.prisma.chatThread.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: limit,
      skip: offset,
    });
    return { items: rows.map(mapChatThread) };
  }

  async createThread(payload: Record<string, unknown>) {
    const title = payload.title ? String(payload.title).trim() : null;
    const scope = payload.scope ? String(payload.scope).trim() : "general";
    const scopeId = payload.scope_id !== undefined && payload.scope_id !== null
      ? Number(payload.scope_id)
      : payload.scopeId !== undefined && payload.scopeId !== null
        ? Number(payload.scopeId)
        : undefined;
    if (!VALID_SCOPES.has(scope)) {
      throw new BadRequestException("Escopo invalido.");
    }
    if ((scope === "case" || scope === "client") && scopeId === undefined) {
      throw new BadRequestException("scope_id obrigatorio para case/client.");
    }
    const existing = await this.prisma.chatThread.findFirst({
      where: {
        scope,
        scopeId: scopeId ?? null,
      },
    });
    if (existing) {
      return mapChatThread(existing);
    }
    const row = await this.prisma.chatThread.create({
      data: {
        title: title || null,
        scope,
        scopeId: scopeId ?? null,
      },
    });
    return mapChatThread(row);
  }

  async getThread(threadId: number) {
    const thread = await this.prisma.chatThread.findUnique({ where: { id: threadId } });
    if (!thread) throw new NotFoundException("Thread nao encontrada.");
    return mapChatThread(thread);
  }

  async listMessages(threadId: number, params?: { afterId?: number; limit?: number }) {
    const thread = await this.prisma.chatThread.findUnique({ where: { id: threadId } });
    if (!thread) throw new NotFoundException("Thread nao encontrada.");

    const rows = await this.prisma.chatMessage.findMany({
      where: {
        threadId,
        ...(params?.afterId ? { id: { gt: params.afterId } } : {}),
      },
      orderBy: { createdAt: "asc" },
      take: params?.limit ?? undefined,
    });

    return {
      thread: mapChatThread(thread),
      items: rows.map(mapChatMessage),
    };
  }

  async addMessage(threadId: number, payload: Record<string, unknown>) {
    const thread = await this.prisma.chatThread.findUnique({ where: { id: threadId } });
    if (!thread) throw new NotFoundException("Thread nao encontrada.");

    const role = String(payload.role || "").trim().toLowerCase();
    if (!VALID_ROLES.has(role)) {
      throw new BadRequestException("Role invalido (user/assistant/system).");
    }
    const content = String(payload.content || payload.message || "").trim();
    if (!content) throw new BadRequestException("Mensagem vazia.");

    const result = await this.prisma.$transaction(async (tx) => {
      const message = await tx.chatMessage.create({
        data: {
          threadId,
          role,
          content,
          message: content,
          senderUserId: payload.sender_user_id ? Number(payload.sender_user_id) : null,
        },
      });
      await tx.chatThread.update({
        where: { id: threadId },
        data: { updatedAt: new Date() },
      });
      return message;
    });

    return mapChatMessage(result);
  }

  async assistantReply(threadId: number, payload: Record<string, unknown>) {
    const thread = await this.prisma.chatThread.findUnique({ where: { id: threadId } });
    if (!thread) throw new NotFoundException("Thread nao encontrada.");

    const userText = String(payload.message || payload.content || "").trim();
    if (!userText) throw new BadRequestException("Mensagem vazia.");

    const historyRows = await this.prisma.chatMessage.findMany({
      where: { threadId },
      orderBy: { createdAt: "asc" },
    });

    const history = historyRows.map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));

    const userMsg = await this.addMessage(threadId, {
      role: "user",
      content: userText,
      sender_user_id: payload.sender_user_id,
    });

    const result = await this.ai.chatReply({
      message: userText,
      history,
    });

    if (!result.ok) {
      const errorMsg = "Nao foi possivel gerar resposta agora. Tente novamente.";
      const assistantMsg = await this.addMessage(threadId, { role: "assistant", content: errorMsg });
      return {
        ok: true,
        assistant: assistantMsg,
        error: result.error,
      };
    }

    const assistantMsg = await this.addMessage(threadId, { role: "assistant", content: result.reply });
    return {
      ok: true,
      assistant: assistantMsg,
      datajud: result.datajud,
    };
  }

  async deleteThread(threadId: number) {
    const thread = await this.prisma.chatThread.findUnique({ where: { id: threadId } });
    if (!thread) throw new NotFoundException("Thread nao encontrada.");

    await this.prisma.$transaction([
      this.prisma.chatMessage.deleteMany({ where: { threadId } }),
      this.prisma.chatThread.delete({ where: { id: threadId } }),
    ]);
    return { ok: true };
  }
}
