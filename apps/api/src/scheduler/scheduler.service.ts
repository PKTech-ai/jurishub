import { Injectable, OnModuleInit } from "@nestjs/common";
import * as cron from "node-cron";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";

@Injectable()
export class SchedulerService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private get enabled() {
    const raw = String(process.env.SCHEDULER_ENABLED || "1").toLowerCase();
    return raw === "1" || raw === "true" || raw === "yes";
  }

  private get hour() {
    const raw = Number(process.env.DEADLINE_NOTIFY_HOUR || 8);
    return Number.isFinite(raw) ? raw : 8;
  }

  private get tz() {
    return String(process.env.DEADLINE_NOTIFY_TZ || "UTC");
  }

  onModuleInit() {
    if (!this.enabled) return;
    cron.schedule(
      `5 ${this.hour} * * *`,
      () => {
        this.runDeadlineNotifications([7, 15, 30]).catch(() => undefined);
      },
      { timezone: this.tz },
    );
  }

  private dayBounds(target: Date) {
    const start = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate()));
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    return { start, end };
  }

  private async hasSentLog(eventType: string, deadlineId: number) {
    const row = await this.prisma.notificationsLog.findFirst({
      where: {
        eventType,
        entityType: "deadline",
        entityId: String(deadlineId),
        status: "sent",
      },
      select: { id: true },
    });
    return Boolean(row);
  }

  async runDeadlineNotifications(daysList: number[]) {
    if (!this.enabled) return;
    const now = new Date();

    for (const days of daysList) {
      const target = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
      const { start, end } = this.dayBounds(target);
      const deadlines = await this.prisma.deadline.findMany({
        where: {
          dueAt: { gte: start, lt: end },
          status: { not: "concluido" },
        },
      });
      for (const deadline of deadlines) {
        const eventType = `deadline_due_${days}`;
        if (await this.hasSentLog(eventType, deadline.id)) continue;
        await this.notifications.notifyN8n({
          eventType,
          payload: {
            deadline_id: deadline.id,
            case_id: deadline.caseId,
            client_id: deadline.clientId,
            due_at: deadline.dueAt.toISOString(),
            type: deadline.type,
            priority: deadline.priority,
            status: deadline.status,
            days,
          },
          entityType: "deadline",
          entityId: deadline.id,
        });
      }
    }
  }
}
