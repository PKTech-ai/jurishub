import { Injectable } from "@nestjs/common";
import { OnGatewayConnection, OnGatewayDisconnect, WebSocketGateway } from "@nestjs/websockets";
import { IncomingMessage } from "node:http";
import { WebSocket } from "ws";
import { ChatService } from "./chat.service";

type WsWithMeta = WebSocket & { threadId?: number };

@WebSocketGateway({ path: "/ws/chat" })
@Injectable()
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly connections = new Map<number, Set<WsWithMeta>>();

  constructor(private readonly chat: ChatService) {}

  async handleConnection(client: WsWithMeta, request: IncomingMessage) {
    const url = request.url || "";
    const threadId = this.extractThreadId(url);
    if (!threadId) {
      client.close();
      return;
    }
    client.threadId = threadId;
    if (!this.connections.has(threadId)) {
      this.connections.set(threadId, new Set());
    }
    this.connections.get(threadId)?.add(client);

    client.on("message", async (data) => {
      try {
        const payload = JSON.parse(data.toString());
        const messageText = String(payload.message || "").trim();
        if (!messageText) return;
        const saved = await this.chat.addMessage(threadId, {
          role: "user",
          content: messageText,
          sender_user_id: payload.sender_user_id,
        });
        this.broadcast(threadId, { type: "message", data: saved });
      } catch {
        return;
      }
    });
  }

  handleDisconnect(client: WsWithMeta) {
    const threadId = client.threadId;
    if (!threadId) return;
    const set = this.connections.get(threadId);
    if (!set) return;
    set.delete(client);
    if (!set.size) this.connections.delete(threadId);
  }

  private broadcast(threadId: number, payload: Record<string, unknown>) {
    const conns = this.connections.get(threadId);
    if (!conns) return;
    const message = JSON.stringify(payload);
    for (const ws of conns) {
      if (ws.readyState === ws.OPEN) {
        ws.send(message);
      }
    }
  }

  private extractThreadId(url: string) {
    const match = url.match(/\/ws\/chat\/(\d+)/);
    if (match) return Number(match[1]);
    const queryIndex = url.indexOf("?");
    if (queryIndex === -1) return null;
    const params = new URLSearchParams(url.slice(queryIndex + 1));
    const threadRaw = params.get("thread_id") || params.get("threadId");
    if (!threadRaw) return null;
    const parsed = Number(threadRaw);
    return Number.isFinite(parsed) ? parsed : null;
  }
}
