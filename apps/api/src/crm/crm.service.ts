import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { mapClient, mapLead, mapLeadActivity } from "../common/mappers";

interface ListParams {
  search?: string;
  page: number;
  pageSize: number;
}

interface LeadListParams extends ListParams {
  status?: string;
  stage?: string;
  assignedUserId?: number;
}

@Injectable()
export class CrmService {
  constructor(private readonly prisma: PrismaService) {}

  async listClients(params: ListParams) {
    const { search, page, pageSize } = params;
    const where = search
      ? {
          OR: [
            { name: { contains: search } },
            { email: { contains: search } },
            { phone: { contains: search } },
            { doc: { contains: search } },
          ],
        }
      : undefined;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.client.count({ where }),
      this.prisma.client.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: rows.map(mapClient),
      total,
      page,
      page_size: pageSize,
    };
  }

  async createClient(payload: Record<string, unknown>) {
    const name = String(payload.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do cliente.");

    const client = await this.prisma.client.create({
      data: {
        name,
        doc: payload.doc ? String(payload.doc).trim() : null,
        phone: payload.phone ? String(payload.phone).trim() : null,
        email: payload.email ? String(payload.email).trim() : null,
        address: payload.address ? String(payload.address).trim() : null,
        notes: payload.notes ? String(payload.notes).trim() : null,
        profession: payload.profession ? String(payload.profession).trim() : null,
        nature: payload.nature ? String(payload.nature).trim() : null,
        birthDate: payload.birth_date ? String(payload.birth_date).trim() : null,
      },
    });

    return mapClient(client);
  }

  async getClient(id: number) {
    const client = await this.prisma.client.findUnique({ where: { id } });
    if (!client) throw new NotFoundException("Cliente nao encontrado.");
    return mapClient(client);
  }

  async updateClient(id: number, payload: Record<string, unknown>) {
    const existing = await this.prisma.client.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Cliente nao encontrado.");

    const data: Record<string, unknown> = {};
    if (payload.name !== undefined) data.name = String(payload.name || "").trim();
    if (payload.doc !== undefined) data.doc = payload.doc ? String(payload.doc).trim() : null;
    if (payload.phone !== undefined) data.phone = payload.phone ? String(payload.phone).trim() : null;
    if (payload.email !== undefined) data.email = payload.email ? String(payload.email).trim() : null;
    if (payload.address !== undefined) data.address = payload.address ? String(payload.address).trim() : null;
    if (payload.notes !== undefined) data.notes = payload.notes ? String(payload.notes).trim() : null;
    if (payload.profession !== undefined) data.profession = payload.profession ? String(payload.profession).trim() : null;
    if (payload.nature !== undefined) data.nature = payload.nature ? String(payload.nature).trim() : null;
    if (payload.birth_date !== undefined) data.birthDate = payload.birth_date ? String(payload.birth_date).trim() : null;

    const updated = await this.prisma.client.update({ where: { id }, data });
    return mapClient(updated);
  }

  async deleteClient(id: number) {
    const existing = await this.prisma.client.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Cliente nao encontrado.");
    await this.prisma.client.delete({ where: { id } });
    return { ok: true };
  }

  async listLeads(params: LeadListParams) {
    const { search, status, stage, assignedUserId, page, pageSize } = params;
    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } },
      ];
    }
    if (status) where.status = status;
    if (stage) where.stage = stage;
    if (assignedUserId) where.assignedUserId = assignedUserId;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.lead.count({ where }),
      this.prisma.lead.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: rows.map(mapLead),
      total,
      page,
      page_size: pageSize,
    };
  }

  async createLead(payload: Record<string, unknown>) {
    const name = String(payload.name || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do lead.");

    const lead = await this.prisma.lead.create({
      data: {
        name,
        email: payload.email ? String(payload.email).trim() : null,
        phone: payload.phone ? String(payload.phone).trim() : null,
        source: payload.source ? String(payload.source).trim() : null,
        status: payload.status ? String(payload.status).trim() : "novo",
        stage: payload.stage ? String(payload.stage).trim() : null,
        assignedUserId: payload.assigned_user_id ? Number(payload.assigned_user_id) : null,
        clientId: payload.client_id ? Number(payload.client_id) : null,
        notes: payload.notes ? String(payload.notes).trim() : null,
      },
    });

    return mapLead(lead);
  }

  async getLead(id: number) {
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException("Lead nao encontrado.");
    return mapLead(lead);
  }

  async updateLead(id: number, payload: Record<string, unknown>) {
    const existing = await this.prisma.lead.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Lead nao encontrado.");

    const data: Record<string, unknown> = {};
    if (payload.name !== undefined) data.name = String(payload.name || "").trim();
    if (payload.email !== undefined) data.email = payload.email ? String(payload.email).trim() : null;
    if (payload.phone !== undefined) data.phone = payload.phone ? String(payload.phone).trim() : null;
    if (payload.source !== undefined) data.source = payload.source ? String(payload.source).trim() : null;
    if (payload.status !== undefined) data.status = payload.status ? String(payload.status).trim() : null;
    if (payload.stage !== undefined) data.stage = payload.stage ? String(payload.stage).trim() : null;
    if (payload.assigned_user_id !== undefined) {
      data.assignedUserId = payload.assigned_user_id ? Number(payload.assigned_user_id) : null;
    }
    if (payload.client_id !== undefined) {
      data.clientId = payload.client_id ? Number(payload.client_id) : null;
    }
    if (payload.notes !== undefined) data.notes = payload.notes ? String(payload.notes).trim() : null;

    const updated = await this.prisma.lead.update({ where: { id }, data });
    return mapLead(updated);
  }

  async deleteLead(id: number) {
    const existing = await this.prisma.lead.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Lead nao encontrado.");
    await this.prisma.lead.delete({ where: { id } });
    return { ok: true };
  }

  async convertLead(id: number) {
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException("Lead nao encontrado.");

    if (lead.clientId) {
      const client = await this.prisma.client.findUnique({ where: { id: lead.clientId } });
      if (!client) throw new NotFoundException("Cliente vinculado nao encontrado.");
      return mapClient(client);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const client = await tx.client.create({
        data: {
          name: lead.name,
          phone: lead.phone,
          email: lead.email,
          notes: lead.notes,
        },
      });

      const updatedLead = await tx.lead.update({
        where: { id: lead.id },
        data: {
          clientId: client.id,
          status: "convertido",
          stage: "convertido",
        },
      });

      await tx.leadActivity.create({
        data: {
          leadId: updatedLead.id,
          clientId: client.id,
          type: "convertido",
          summary: "Lead convertido em cliente.",
          occurredAt: new Date(),
        },
      });

      return client;
    });

    return mapClient(result);
  }

  async listActivities(leadId?: number, clientId?: number) {
    const where: Record<string, unknown> = {};
    if (leadId) where.leadId = leadId;
    if (clientId) where.clientId = clientId;

    const rows = await this.prisma.leadActivity.findMany({
      where,
      orderBy: { occurredAt: "desc" },
    });

    return rows.map(mapLeadActivity);
  }

  async createActivity(payload: Record<string, unknown>) {
    const leadId = payload.lead_id ? Number(payload.lead_id) : null;
    const clientId = payload.client_id ? Number(payload.client_id) : null;
    if (!leadId && !clientId) {
      throw new BadRequestException("lead_id ou client_id obrigatorio.");
    }
    const type = String(payload.type || "nota").trim();
    const summary = String(payload.summary || "").trim();
    if (!summary) throw new BadRequestException("Informe o resumo da atividade.");

    const occurredAt = payload.occurred_at ? new Date(String(payload.occurred_at)) : new Date();

    const activity = await this.prisma.leadActivity.create({
      data: {
        leadId,
        clientId,
        type,
        summary,
        occurredAt,
        createdBy: payload.created_by ? Number(payload.created_by) : null,
      },
    });

    return mapLeadActivity(activity);
  }
}
