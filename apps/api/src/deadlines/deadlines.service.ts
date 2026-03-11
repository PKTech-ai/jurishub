import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { mapDeadline } from "../common/mappers";

@Injectable()
export class DeadlinesService {
  constructor(private readonly prisma: PrismaService) {}

  async listDeadlines(params: {
    caseId?: number;
    clientId?: number;
    status?: string;
    dueFrom?: string;
    dueTo?: string;
    page: number;
    pageSize: number;
  }) {
    const { caseId, clientId, status, dueFrom, dueTo, page, pageSize } = params;
    const where: Prisma.DeadlineWhereInput = {};
    if (caseId) where.caseId = caseId;
    if (clientId) where.clientId = clientId;
    if (status) where.status = status;

    if (dueFrom || dueTo) {
      where.dueAt = {};
      if (dueFrom) where.dueAt.gte = new Date(dueFrom);
      if (dueTo) where.dueAt.lte = new Date(dueTo);
    }

    const rows = await this.prisma.deadline.findMany({
      where,
      orderBy: { dueAt: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return rows.map(mapDeadline);
  }

  async createDeadline(payload: Record<string, unknown>) {
    const type = String(payload.type || "").trim();
    const dueAt = payload.due_at ? new Date(String(payload.due_at)) : null;
    if (!type || !dueAt) throw new BadRequestException("Informe descricao e data do prazo.");

    const row = await this.prisma.deadline.create({
      data: {
        type,
        dueAt,
        priority: payload.priority ? String(payload.priority).trim() : "normal",
        status: payload.status ? String(payload.status).trim() : "pendente",
        caseId: payload.case_id ? Number(payload.case_id) : null,
        clientId: payload.client_id ? Number(payload.client_id) : null,
        remindAt: payload.remind_at ? new Date(String(payload.remind_at)) : null,
        createdBy: payload.created_by ? Number(payload.created_by) : null,
      },
    });

    return mapDeadline(row);
  }

  async getDeadline(id: number) {
    const row = await this.prisma.deadline.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Prazo nao encontrado.");
    return mapDeadline(row);
  }

  async updateDeadline(id: number, payload: Record<string, unknown>) {
    const existing = await this.prisma.deadline.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Prazo nao encontrado.");

    const data: Record<string, unknown> = {};
    if (payload.type !== undefined) data.type = String(payload.type || "").trim();
    if (payload.due_at !== undefined) data.dueAt = payload.due_at ? new Date(String(payload.due_at)) : null;
    if (payload.priority !== undefined) data.priority = payload.priority ? String(payload.priority).trim() : null;
    if (payload.status !== undefined) data.status = payload.status ? String(payload.status).trim() : null;
    if (payload.case_id !== undefined) data.caseId = payload.case_id ? Number(payload.case_id) : null;
    if (payload.client_id !== undefined) data.clientId = payload.client_id ? Number(payload.client_id) : null;
    if (payload.remind_at !== undefined) data.remindAt = payload.remind_at ? new Date(String(payload.remind_at)) : null;
    if (payload.created_by !== undefined) data.createdBy = payload.created_by ? Number(payload.created_by) : null;

    const updated = await this.prisma.deadline.update({ where: { id }, data });
    return mapDeadline(updated);
  }

  async deleteDeadline(id: number) {
    const existing = await this.prisma.deadline.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Prazo nao encontrado.");
    await this.prisma.deadline.delete({ where: { id } });
    return { ok: true };
  }
}
