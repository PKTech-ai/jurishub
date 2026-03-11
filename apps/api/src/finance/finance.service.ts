import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { mapFinanceEntry } from "../common/mappers";
import { PrismaService } from "../prisma/prisma.service";

const DEFAULT_CATEGORY = "Outros";
const VALID_TYPES = new Set(["receivable", "payable"]);

function parseAmount(value: unknown) {
  const num = Number(value);
  if (!Number.isFinite(num)) throw new BadRequestException("Valor invalido.");
  return num;
}

function parseDate(value: unknown, label: string) {
  const date = value ? new Date(String(value)) : null;
  if (!date || Number.isNaN(date.getTime())) {
    throw new BadRequestException(`Data invalida (${label}).`);
  }
  return date;
}

@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary() {
    const now = new Date();
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const [receivable, payable, overdue, receivedMonth] = await this.prisma.$transaction([
      this.prisma.financeEntry.aggregate({
        _sum: { amount: true },
        _count: true,
        where: { type: "receivable", status: { not: "paid" } },
      }),
      this.prisma.financeEntry.aggregate({
        _sum: { amount: true },
        _count: true,
        where: { type: "payable", status: { not: "paid" } },
      }),
      this.prisma.financeEntry.aggregate({
        _sum: { amount: true },
        _count: true,
        where: {
          OR: [
            { status: "overdue" },
            { dueAt: { lt: now }, status: { not: "paid" } },
          ],
        },
      }),
      this.prisma.financeEntry.aggregate({
        _sum: { amount: true },
        _count: true,
        where: {
          type: "receivable",
          status: "paid",
          paidAt: { gte: startMonth, lt: nextMonth },
        },
      }),
    ]);

    return {
      receivable: {
        total: receivable._sum.amount ?? 0,
        count: receivable._count,
      },
      payable: {
        total: payable._sum.amount ?? 0,
        count: payable._count,
      },
      overdue: {
        total: overdue._sum.amount ?? 0,
        count: overdue._count,
      },
      received_month: {
        total: receivedMonth._sum.amount ?? 0,
        count: receivedMonth._count,
      },
    };
  }

  async listEntries(params: {
    type?: string;
    status?: string;
    category?: string;
    page: number;
    pageSize: number;
  }) {
    const { type, status, category, page, pageSize } = params;
    const where: Prisma.FinanceEntryWhereInput = {};
    if (type) where.type = type;
    if (status) where.status = status;
    if (category) where.category = category;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.financeEntry.count({ where }),
      this.prisma.financeEntry.findMany({
        where,
        orderBy: { dueAt: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: rows.map(mapFinanceEntry),
      total,
      page,
      page_size: pageSize,
    };
  }

  async createEntry(payload: Record<string, unknown>) {
    const type = String(payload.type || "").trim();
    if (!VALID_TYPES.has(type)) {
      throw new BadRequestException("Tipo invalido (receivable/payable).");
    }
    const title = String(payload.title || "").trim();
    if (!title) throw new BadRequestException("Informe a descricao.");
    const amount = parseAmount(payload.amount);
    const dueAt = parseDate(payload.due_at, "due_at");

    const status = payload.status ? String(payload.status).trim() : "open";
    const category = payload.category ? String(payload.category).trim() : DEFAULT_CATEGORY;
    const paidAt =
      status === "paid"
        ? payload.paid_at
          ? parseDate(payload.paid_at, "paid_at")
          : new Date()
        : null;

    const entry = await this.prisma.financeEntry.create({
      data: {
        type,
        title,
        category,
        amount,
        status,
        dueAt,
        paidAt,
        clientId: payload.client_id ? Number(payload.client_id) : null,
        caseId: payload.case_id ? Number(payload.case_id) : null,
      },
    });

    return mapFinanceEntry(entry);
  }

  async getEntry(id: number) {
    const row = await this.prisma.financeEntry.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Lancamento nao encontrado.");
    return mapFinanceEntry(row);
  }

  async updateEntry(id: number, payload: Record<string, unknown>) {
    const existing = await this.prisma.financeEntry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Lancamento nao encontrado.");

    const data: Prisma.FinanceEntryUpdateInput = {};
    if (payload.type !== undefined) {
      const type = String(payload.type || "").trim();
      if (!VALID_TYPES.has(type)) {
        throw new BadRequestException("Tipo invalido (receivable/payable).");
      }
      data.type = type;
    }
    if (payload.title !== undefined) data.title = String(payload.title || "").trim();
    if (payload.category !== undefined) {
      data.category = payload.category ? String(payload.category).trim() : DEFAULT_CATEGORY;
    }
    if (payload.amount !== undefined) data.amount = parseAmount(payload.amount);
    if (payload.status !== undefined) {
      data.status = payload.status ? String(payload.status).trim() : null;
      if (data.status === "paid") {
        data.paidAt = payload.paid_at
          ? parseDate(payload.paid_at, "paid_at")
          : new Date();
      }
    }
    if (payload.due_at !== undefined) data.dueAt = parseDate(payload.due_at, "due_at");
    if (payload.paid_at !== undefined) {
      data.paidAt = payload.paid_at ? parseDate(payload.paid_at, "paid_at") : null;
    }
    if (payload.client_id !== undefined) {
      data.clientId = payload.client_id ? Number(payload.client_id) : null;
    }
    if (payload.case_id !== undefined) {
      data.caseId = payload.case_id ? Number(payload.case_id) : null;
    }

    const updated = await this.prisma.financeEntry.update({ where: { id }, data });
    return mapFinanceEntry(updated);
  }

  async deleteEntry(id: number) {
    const existing = await this.prisma.financeEntry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Lancamento nao encontrado.");
    await this.prisma.financeEntry.delete({ where: { id } });
    return { ok: true };
  }

  async listCategories() {
    const rows = await this.prisma.financeEntry.groupBy({
      by: ["category"],
      _sum: { amount: true },
    });

    const total = rows.reduce((acc, row) => acc + (row._sum.amount ?? 0), 0);
    const items = rows
      .map((row) => {
        const value = row._sum.amount ?? 0;
        const label = row.category || DEFAULT_CATEGORY;
        const percent = total > 0 ? Math.round((value / total) * 100) : 0;
        return { label, total: value, percent };
      })
      .sort((a, b) => b.percent - a.percent);

    return { items, total };
  }
}
