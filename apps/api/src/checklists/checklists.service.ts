import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

type NormalizedTemplateItem = {
  label: string;
};

function normalizeTemplateItems(raw: unknown): NormalizedTemplateItem[] {
  if (!Array.isArray(raw)) return [];
  const items: NormalizedTemplateItem[] = [];
  raw.forEach((entry) => {
    if (typeof entry === "string") {
      const label = entry.trim();
      if (label) items.push({ label });
      return;
    }
    if (entry && typeof entry === "object") {
      const candidate = (entry as { label?: unknown; text?: unknown; title?: unknown }).label
        ?? (entry as { text?: unknown }).text
        ?? (entry as { title?: unknown }).title;
      if (candidate !== undefined && candidate !== null) {
        const label = String(candidate).trim();
        if (label) items.push({ label });
      }
    }
  });
  return items;
}

function buildChecklistPayload(items: NormalizedTemplateItem[]) {
  return items.map((item, index) => ({
    label: item.label,
    position: index + 1,
    done: false,
  }));
}

@Injectable()
export class ChecklistsService {
  constructor(private readonly prisma: PrismaService) {}

  async listTemplates(actionType?: string) {
    const where = actionType ? { actionType } : {};
    const rows = await this.prisma.checklistTemplate.findMany({
      where,
      orderBy: { updatedAt: "desc" },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      action_type: row.actionType,
      description: row.description ?? null,
      items: Array.isArray(row.items) ? row.items : [],
      is_active: row.isActive,
      created_at: row.createdAt,
      updated_at: row.updatedAt,
    }));
  }

  async createTemplate(payload: Record<string, unknown>) {
    const name = String(payload.name || "").trim();
    const actionType = String(payload.action_type || "").trim();
    if (!name) throw new BadRequestException("Informe o nome do template.");
    if (!actionType) throw new BadRequestException("Informe o tipo de acao.");

    const normalizedItems = normalizeTemplateItems(payload.items);
    if (!normalizedItems.length) {
      throw new BadRequestException("Informe itens do checklist.");
    }

    const row = await this.prisma.checklistTemplate.create({
      data: {
        name,
        actionType,
        description: payload.description ? String(payload.description).trim() : null,
        items: normalizedItems.map((item) => item.label),
        isActive: payload.is_active === undefined ? true : Boolean(payload.is_active),
      },
    });

    return {
      id: row.id,
      name: row.name,
      action_type: row.actionType,
      description: row.description ?? null,
      items: Array.isArray(row.items) ? row.items : [],
      is_active: row.isActive,
      created_at: row.createdAt,
      updated_at: row.updatedAt,
    };
  }

  async listCaseChecklist(caseId: number) {
    const existingCase = await this.prisma.case.findUnique({ where: { id: caseId } });
    if (!existingCase) throw new NotFoundException("Processo nao encontrado.");

    const items = await this.prisma.caseChecklistItem.findMany({
      where: { caseId },
      orderBy: [{ position: "asc" }, { id: "asc" }],
    });

    const doneCount = items.filter((item) => item.done).length;
    const total = items.length;
    const progress = total ? Math.round((doneCount / total) * 100) : 0;

    return {
      case_id: caseId,
      action_type: existingCase.actionType ?? null,
      total,
      done: doneCount,
      progress,
      items: items.map((item) => ({
        id: item.id,
        label: item.label,
        position: item.position,
        done: item.done,
        completed_at: item.completedAt ?? null,
        template_id: item.templateId ?? null,
        created_at: item.createdAt,
        updated_at: item.updatedAt,
      })),
    };
  }

  async applyTemplate(caseId: number, payload: Record<string, unknown>) {
    const existingCase = await this.prisma.case.findUnique({ where: { id: caseId } });
    if (!existingCase) throw new NotFoundException("Processo nao encontrado.");

    const templateId = payload.template_id ? Number(payload.template_id) : null;
    const actionType = payload.action_type ? String(payload.action_type).trim() : "";
    const replace = payload.replace === undefined ? true : Boolean(payload.replace);

    const template = templateId
      ? await this.prisma.checklistTemplate.findUnique({ where: { id: templateId } })
      : await this.prisma.checklistTemplate.findFirst({
        where: {
          actionType: actionType || existingCase.actionType || "",
          isActive: true,
        },
        orderBy: { updatedAt: "desc" },
      });

    if (!template) throw new NotFoundException("Template nao encontrado.");

    const normalizedItems = normalizeTemplateItems(template.items);
    if (!normalizedItems.length) {
      throw new BadRequestException("Template sem itens validos.");
    }

    if (replace) {
      await this.prisma.caseChecklistItem.deleteMany({ where: { caseId } });
    }

    const data = buildChecklistPayload(normalizedItems).map((item) => ({
      ...item,
      caseId,
      templateId: template.id,
    }));

    await this.prisma.caseChecklistItem.createMany({ data });

    await this.prisma.case.update({
      where: { id: caseId },
      data: { actionType: template.actionType },
    });

    return this.listCaseChecklist(caseId);
  }

  async updateItem(caseId: number, itemId: number, payload: Record<string, unknown>) {
    const existing = await this.prisma.caseChecklistItem.findFirst({
      where: { id: itemId, caseId },
    });
    if (!existing) throw new NotFoundException("Item nao encontrado.");

    const done = payload.done === undefined ? existing.done : Boolean(payload.done);
    const updated = await this.prisma.caseChecklistItem.update({
      where: { id: itemId },
      data: {
        done,
        completedAt: done ? new Date() : null,
      },
    });

    return {
      id: updated.id,
      label: updated.label,
      position: updated.position,
      done: updated.done,
      completed_at: updated.completedAt ?? null,
      template_id: updated.templateId ?? null,
      created_at: updated.createdAt,
      updated_at: updated.updatedAt,
    };
  }
}
