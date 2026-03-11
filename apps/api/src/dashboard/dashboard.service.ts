import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  private startOfDay(date: Date) {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  }

  async summary() {
    const now = new Date();
    const dayStart = this.startOfDay(now);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

    const casesActive = await this.prisma.case.count({ where: { status: "ativo" } });
    const deadlinesToday = await this.prisma.deadline.count({
      where: {
        dueAt: { gte: dayStart, lt: dayEnd },
        status: { not: "concluido" },
      },
    });

    const countDue = async (days: number) => {
      const target = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
      return this.prisma.deadline.count({
        where: {
          dueAt: { gte: now, lte: target },
          status: { not: "concluido" },
        },
      });
    };

    const messagesRecent = await this.prisma.chatMessage.count({
      where: { createdAt: { gte: dayStart } },
    });

    const kpis = {
      processos_ativos: casesActive,
      prazos_hoje: deadlinesToday,
      prazos_7_dias: await countDue(7),
      prazos_15_dias: await countDue(15),
      prazos_30_dias: await countDue(30),
      mensagens_recentes: messagesRecent,
      financeiro_pendente: 0,
      financeiro_em_atraso: 0,
    };

    const nextDeadlines = await this.prisma.deadline.findMany({
      where: { dueAt: { gte: now }, status: { not: "concluido" } },
      orderBy: { dueAt: "asc" },
      take: 5,
    });

    const recentUpdates = await this.prisma.caseUpdate.findMany({
      orderBy: { date: "desc" },
      take: 5,
    });

    const recentMessages = await this.prisma.chatMessage.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
    });

    return {
      kpis,
      next_deadlines: nextDeadlines,
      recent_updates: recentUpdates,
      messages_recent: recentMessages,
      financial: { overdue: 0, receivable: 0 },
    };
  }
}
