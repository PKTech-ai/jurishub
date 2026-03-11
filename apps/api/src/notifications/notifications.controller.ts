import { Body, Controller, Get, Post, Query, Req } from "@nestjs/common";
import { Request } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { AuthService } from "../auth/auth.service";
import { NotificationsService } from "./notifications.service";

@Controller("notifications")
export class NotificationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get("logs")
  async listLogs(
    @Query("event_type") eventType?: string,
    @Query("entity_type") entityType?: string,
    @Query("entity_id") entityId?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
    @Req() req: Request,
  ) {
    const token = req.headers.authorization?.replace(/^Bearer\\s+/i, "");
    await this.auth.requireUser(token);

    const take = Math.min(Math.max(Number(limit || 50) || 50, 1), 200);
    const skip = Math.max(Number(offset || 0) || 0, 0);
    const where: Record<string, unknown> = {};
    if (eventType) where.eventType = eventType;
    if (entityType) where.entityType = entityType;
    if (entityId) where.entityId = entityId;

    return this.prisma.notificationsLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take,
      skip,
    });
  }

  @Post("test")
  async testNotification(@Body() payload: Record<string, unknown>, @Req() req: Request) {
    const token = req.headers.authorization?.replace(/^Bearer\\s+/i, "");
    await this.auth.requireUser(token);
    const eventType = String(payload.event_type || payload.eventType || "").trim();
    if (!eventType) {
      return { ok: false, error: "event_type obrigatorio" };
    }
    const result = await this.notifications.notifyN8n({
      eventType,
      payload: (payload.payload as Record<string, unknown>) || {},
      entityType: payload.entity_type ? String(payload.entity_type) : undefined,
      entityId: payload.entity_id ? String(payload.entity_id) : undefined,
    });
    return { ok: Boolean(result.ok), result };
  }
}
