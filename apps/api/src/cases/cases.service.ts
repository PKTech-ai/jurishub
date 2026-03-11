import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { mapCase, mapCaseUpdate } from "../common/mappers";
import { getAliases, normalizeOab, searchProcessesByOab } from "./datajud";

function normalizeChecklistItems(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const items: string[] = [];
  raw.forEach((entry) => {
    if (typeof entry === "string") {
      const label = entry.trim();
      if (label) items.push(label);
      return;
    }
    if (entry && typeof entry === "object") {
      const candidate = (entry as { label?: unknown; text?: unknown; title?: unknown }).label
        ?? (entry as { text?: unknown }).text
        ?? (entry as { title?: unknown }).title;
      if (candidate !== undefined && candidate !== null) {
        const label = String(candidate).trim();
        if (label) items.push(label);
      }
    }
  });
  return items;
}

@Injectable()
export class CasesService {
  constructor(private readonly prisma: PrismaService) {}

  async listCases(params: {
    search?: string;
    clientId?: number;
    status?: string;
    page: number;
    pageSize: number;
  }) {
    const { search, clientId, status, page, pageSize } = params;
    const where: Prisma.CaseWhereInput = {};
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { cnj: { contains: search } },
      ];
    }
    if (clientId) where.clientId = clientId;
    if (status) where.status = status;

    const rows = await this.prisma.case.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return rows.map(mapCase);
  }

  async createCase(payload: Record<string, unknown>) {
    const title = String(payload.title || "").trim();
    if (!title) throw new BadRequestException("Informe o titulo do processo.");

    const tags = Array.isArray(payload.tags)
      ? payload.tags.map((t) => String(t).trim()).filter(Boolean)
      : typeof payload.tags === "string"
        ? payload.tags.split(",").map((t) => t.trim()).filter(Boolean)
        : [];

    const row = await this.prisma.case.create({
      data: {
        title,
        cnj: payload.cnj ? String(payload.cnj).trim() : null,
        court: payload.court ? String(payload.court).trim() : null,
        actionType: payload.action_type ? String(payload.action_type).trim() : null,
        status: payload.status ? String(payload.status).trim() : "ativo",
        clientId: payload.client_id ? Number(payload.client_id) : null,
        responsibleUserId: payload.responsible_user_id ? Number(payload.responsible_user_id) : null,
        tags: tags.length ? JSON.stringify(tags) : null,
      },
    });

    const actionType = row.actionType ?? null;
    if (actionType) {
      const template = await this.prisma.checklistTemplate.findFirst({
        where: { actionType, isActive: true },
        orderBy: { updatedAt: "desc" },
      });
      if (template) {
        const items = normalizeChecklistItems(template.items);
        if (items.length) {
          await this.prisma.caseChecklistItem.createMany({
            data: items.map((label, index) => ({
              caseId: row.id,
              templateId: template.id,
              label,
              position: index + 1,
              done: false,
            })),
          });
        }
      }
    }

    return mapCase(row);
  }

  async getCase(id: number) {
    const row = await this.prisma.case.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Processo nao encontrado.");
    return mapCase(row);
  }

  async updateCase(id: number, payload: Record<string, unknown>) {
    const existing = await this.prisma.case.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Processo nao encontrado.");

    const data: Record<string, unknown> = {};
    if (payload.title !== undefined) data.title = String(payload.title || "").trim();
    if (payload.cnj !== undefined) data.cnj = payload.cnj ? String(payload.cnj).trim() : null;
    if (payload.court !== undefined) data.court = payload.court ? String(payload.court).trim() : null;
    if (payload.action_type !== undefined) {
      data.actionType = payload.action_type ? String(payload.action_type).trim() : null;
    }
    if (payload.status !== undefined) data.status = payload.status ? String(payload.status).trim() : null;
    if (payload.client_id !== undefined) data.clientId = payload.client_id ? Number(payload.client_id) : null;
    if (payload.responsible_user_id !== undefined) {
      data.responsibleUserId = payload.responsible_user_id ? Number(payload.responsible_user_id) : null;
    }
    if (payload.tags !== undefined) {
      if (Array.isArray(payload.tags)) {
        const normalized = payload.tags.map((t) => String(t).trim()).filter(Boolean);
        data.tags = normalized.length ? JSON.stringify(normalized) : null;
      } else if (typeof payload.tags === "string") {
        const normalized = payload.tags.split(",").map((t) => t.trim()).filter(Boolean);
        data.tags = normalized.length ? JSON.stringify(normalized) : null;
      } else {
        data.tags = null;
      }
    }

    const updated = await this.prisma.case.update({ where: { id }, data });
    return mapCase(updated);
  }

  async deleteCase(id: number) {
    const existing = await this.prisma.case.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Processo nao encontrado.");
    await this.prisma.case.delete({ where: { id } });
    return { ok: true };
  }

  async listUpdates(caseId: number) {
    const rows = await this.prisma.caseUpdate.findMany({
      where: { caseId },
      orderBy: { date: "desc" },
    });
    return rows.map(mapCaseUpdate);
  }

  async createUpdate(caseId: number, payload: Record<string, unknown>) {
    const existing = await this.prisma.case.findUnique({ where: { id: caseId } });
    if (!existing) throw new NotFoundException("Processo nao encontrado.");

    const description = String(payload.description || "").trim();
    if (!description) throw new BadRequestException("Informe a descricao.");

    const dateValue = payload.date ? new Date(String(payload.date)) : new Date();

    const row = await this.prisma.caseUpdate.create({
      data: {
        caseId,
        description,
        date: dateValue,
        createdBy: payload.created_by ? Number(payload.created_by) : null,
      },
    });

    return mapCaseUpdate(row);
  }

  async searchOab(payload: Record<string, unknown>) {
    const oabUf = String(payload.oab_uf || "");
    const oabNum = String(payload.oab_numero || "");
    const pageSize = Math.min(Math.max(Number(payload.page_size || 200) || 200, 1), 200);
    const maxPages = Math.min(Math.max(Number(payload.max_pages || 5) || 5, 1), 50);

    const { uf, num } = normalizeOab(oabUf, oabNum);

    const apiKey = String(process.env.DATAJUD_API_KEY || "").trim();
    if (!apiKey) {
      return {
        ok: true,
        total: 0,
        rows: [],
        errors: [],
        note: "DATAJUD_API_KEY nao configurado.",
      };
    }

    const baseUrl = process.env.DATAJUD_BASE_URL || "https://api-publica.datajud.cnj.jus.br";
    const headerName = process.env.DATAJUD_HEADER || "Authorization";
    const timeoutMs = Number(process.env.DATAJUD_TIMEOUT || 15000) || 15000;

    const aliases = getAliases(
      Array.isArray(payload.aliases) ? payload.aliases.map(String) : undefined,
      process.env.DATAJUD_TRIBUNAL_ALIASES,
    );

    const result = await searchProcessesByOab({
      uf,
      num,
      pageSize,
      maxPages,
      aliases,
      baseUrl,
      apiKey,
      headerName,
      timeoutMs,
    });

    const note = result.rows.length === 0 && result.errors.length === 0
      ? "O Datajud publico pode nao expor informacoes de OAB nos indices."
      : undefined;

    return {
      ok: true,
      total: result.rows.length,
      rows: result.rows,
      errors: result.errors,
      note,
    };
  }
}
