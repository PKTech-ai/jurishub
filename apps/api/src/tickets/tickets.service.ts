import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { mapTicket } from "../common/mappers";

@Injectable()
export class TicketsService {
  constructor(private readonly prisma: PrismaService) {}

  async listTickets(params: {
    status?: string;
    clientId?: number;
    assignedUserId?: number;
    page: number;
    pageSize: number;
  }) {
    const { status, clientId, assignedUserId, page, pageSize } = params;
    const where: Prisma.TicketWhereInput = {};
    if (status) where.status = status;
    if (clientId) where.clientId = clientId;
    if (assignedUserId) where.assignedUserId = assignedUserId;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.ticket.count({ where }),
      this.prisma.ticket.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: rows.map(mapTicket),
      total,
      page,
      page_size: pageSize,
    };
  }

  async createTicket(payload: Record<string, unknown>) {
    const subject = String(payload.subject || "").trim();
    if (!subject) throw new BadRequestException("Informe o assunto do ticket.");

    const ticket = await this.prisma.ticket.create({
      data: {
        subject,
        status: payload.status ? String(payload.status).trim() : "aberto",
        priority: payload.priority ? String(payload.priority).trim() : "normal",
        channel: payload.channel ? String(payload.channel).trim() : "web",
        clientId: payload.client_id ? Number(payload.client_id) : null,
        assignedUserId: payload.assigned_user_id ? Number(payload.assigned_user_id) : null,
        createdBy: payload.created_by ? Number(payload.created_by) : null,
        threadId: payload.thread_id ? Number(payload.thread_id) : null,
      },
    });

    return mapTicket(ticket);
  }

  async getTicket(id: number) {
    const row = await this.prisma.ticket.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Ticket nao encontrado.");
    return mapTicket(row);
  }

  async updateTicket(id: number, payload: Record<string, unknown>) {
    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Ticket nao encontrado.");

    const data: Record<string, unknown> = {};
    if (payload.subject !== undefined) data.subject = String(payload.subject || "").trim();
    if (payload.status !== undefined) data.status = payload.status ? String(payload.status).trim() : null;
    if (payload.priority !== undefined) data.priority = payload.priority ? String(payload.priority).trim() : null;
    if (payload.channel !== undefined) data.channel = payload.channel ? String(payload.channel).trim() : null;
    if (payload.client_id !== undefined) data.clientId = payload.client_id ? Number(payload.client_id) : null;
    if (payload.assigned_user_id !== undefined) {
      data.assignedUserId = payload.assigned_user_id ? Number(payload.assigned_user_id) : null;
    }
    if (payload.created_by !== undefined) data.createdBy = payload.created_by ? Number(payload.created_by) : null;
    if (payload.thread_id !== undefined) data.threadId = payload.thread_id ? Number(payload.thread_id) : null;

    const updated = await this.prisma.ticket.update({ where: { id }, data });
    return mapTicket(updated);
  }

  async deleteTicket(id: number) {
    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Ticket nao encontrado.");
    await this.prisma.ticket.delete({ where: { id } });
    return { ok: true };
  }
}
