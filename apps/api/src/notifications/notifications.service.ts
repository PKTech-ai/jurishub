import crypto from "node:crypto";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

function signature(secret: string, body: Buffer) {
  return `sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  private get webhookUrl() {
    return String(process.env.N8N_WEBHOOK_URL || "").trim();
  }

  private get webhookSecret() {
    return String(process.env.N8N_WEBHOOK_SECRET || "").trim();
  }

  private get timeoutMs() {
    const raw = Number(process.env.HTTP_TIMEOUT || 15000);
    if (Number.isFinite(raw) && raw > 0) return raw <= 180 ? raw * 1000 : raw;
    return 15000;
  }

  async notifyN8n(opts: {
    eventType: string;
    payload: Record<string, unknown>;
    entityType?: string;
    entityId?: string | number;
  }) {
    const bodyPayload: Record<string, unknown> = {
      event_type: opts.eventType,
      payload: opts.payload,
    };
    if (opts.entityType) bodyPayload.entity_type = opts.entityType;
    if (opts.entityId !== undefined) bodyPayload.entity_id = String(opts.entityId);

    const body = Buffer.from(JSON.stringify(bodyPayload), "utf-8");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.webhookSecret) headers["X-Signature-256"] = signature(this.webhookSecret, body);

    let status = "error";
    let responseCode: number | undefined;
    let result: Record<string, unknown> = { ok: false };

    try {
      if (!this.webhookUrl) {
        result = { ok: false, error: "N8N_WEBHOOK_URL not configured" };
      } else {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeoutMs);
        try {
          const res = await fetch(this.webhookUrl, {
            method: "POST",
            headers,
            body,
            signal: controller.signal,
          });
          responseCode = res.status;
          status = res.ok ? "sent" : "error";
          const text = await res.text();
          let data: unknown = { ok: true };
          try {
            data = text ? JSON.parse(text) : { ok: true };
          } catch {
            data = text;
          }
          result = { ok: res.ok, status_code: res.status, data };
        } finally {
          clearTimeout(timer);
        }
      }
    } finally {
      const excerpt = JSON.stringify(bodyPayload);
      await this.prisma.notificationsLog.create({
        data: {
          eventType: opts.eventType,
          entityType: opts.entityType,
          entityId: opts.entityId !== undefined ? String(opts.entityId) : null,
          status,
          responseCode,
          payloadExcerpt: excerpt.length > 800 ? `${excerpt.slice(0, 800)}...` : excerpt,
        },
      }).catch(() => undefined);
    }

    return result;
  }

  async postRawPayload(opts: {
    payload: Record<string, unknown>;
    eventType: string;
    entityType?: string;
    entityId?: string | number;
  }) {
    const body = Buffer.from(JSON.stringify(opts.payload), "utf-8");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.webhookSecret) headers["X-Signature-256"] = signature(this.webhookSecret, body);

    let status = "error";
    let responseCode: number | undefined;
    let result: Record<string, unknown> = { ok: false };

    try {
      if (!this.webhookUrl) {
        result = { ok: false, error: "N8N_WEBHOOK_URL not configured" };
      } else {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeoutMs);
        try {
          const res = await fetch(this.webhookUrl, {
            method: "POST",
            headers,
            body,
            signal: controller.signal,
          });
          responseCode = res.status;
          status = res.ok ? "sent" : "error";
          const text = await res.text();
          let data: unknown = { ok: true };
          try {
            data = text ? JSON.parse(text) : { ok: true };
          } catch {
            data = text;
          }
          result = { ok: res.ok, status_code: res.status, data };
        } finally {
          clearTimeout(timer);
        }
      }
    } finally {
      const excerpt = JSON.stringify(opts.payload);
      await this.prisma.notificationsLog.create({
        data: {
          eventType: opts.eventType,
          entityType: opts.entityType,
          entityId: opts.entityId !== undefined ? String(opts.entityId) : null,
          status,
          responseCode,
          payloadExcerpt: excerpt.length > 800 ? `${excerpt.slice(0, 800)}...` : excerpt,
        },
      }).catch(() => undefined);
    }

    return result;
  }
}
