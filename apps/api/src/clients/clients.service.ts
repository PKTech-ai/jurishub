import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AiRpaService } from "../ai-rpa/ai-rpa.service";
import { NotificationsService } from "../notifications/notifications.service";
import { mapClient } from "../common/mappers";

@Injectable()
export class ClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiRpaService,
    private readonly notifications: NotificationsService,
  ) {}

  private buildContext(client: {
    name: string;
    birthDate?: string | null;
    profession?: string | null;
    nature?: string | null;
    notes?: string | null;
  }) {
    const parts = [
      `Nome: ${client.name}`,
      client.birthDate ? `Data Nasc.: ${client.birthDate}` : "",
      client.profession ? `Profissao: ${client.profession}` : "",
      client.nature ? `Natureza: ${client.nature}` : "",
      client.notes ? `Observacoes: ${client.notes}` : "",
    ].filter(Boolean);
    return parts.join("\n");
  }

  async listClients(params: {
    search?: string;
    nature?: string;
    benefit?: string;
    reviewed?: boolean;
    page: number;
    pageSize: number;
  }) {
    const { search, nature, benefit, reviewed, page, pageSize } = params;
    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } },
      ];
    }
    if (nature) where.nature = { contains: nature };

    const rows = await this.prisma.client.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { cache: true },
    });

    let items = rows.map((row) => {
      const mapped = mapClient(row);
      const defaultResp = String(process.env.DEFAULT_RESPONSAVEL || "").trim() || null;
      return {
        ...mapped,
        reviewed: row.cache?.reviewed ?? false,
        eligible_benefits: row.cache?.eligibleBenefits ?? [],
        responsavel: row.cache?.responsible ?? defaultResp,
      };
    });

    if (reviewed !== undefined) {
      items = items.filter((item) => item.reviewed === reviewed);
    }
    if (benefit) {
      const benefitLower = benefit.toLowerCase();
      items = items.filter((item) =>
        Array.isArray(item.eligible_benefits)
        && item.eligible_benefits.some((b: any) => String(b?.name || b || "").toLowerCase().includes(benefitLower)),
      );
    }

    const total = items.length;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const paged = items.slice(start, end);
    return { items: paged, total, page, page_size: pageSize };
  }

  async clientDetails(id: number) {
    const client = await this.prisma.client.findUnique({ where: { id }, include: { cache: true } });
    if (!client) throw new NotFoundException("Cliente nao encontrado.");
    return {
      client: {
        ...mapClient(client),
        reviewed: client.cache?.reviewed ?? false,
        eligible_benefits: client.cache?.eligibleBenefits ?? [],
        responsavel: client.cache?.responsible ?? (String(process.env.DEFAULT_RESPONSAVEL || "").trim() || null),
      },
      answers: [],
      eligible_benefits: client.cache?.eligibleBenefits ?? [],
    };
  }

  async toggleReview(id: number) {
    const client = await this.prisma.client.findUnique({ where: { id }, include: { cache: true } });
    if (!client) throw new NotFoundException("Cliente nao encontrado.");
    const reviewed = !(client.cache?.reviewed ?? false);
    const defaultResp = String(process.env.DEFAULT_RESPONSAVEL || "").trim() || null;
    const cache = await this.prisma.clientCache.upsert({
      where: { id: client.id },
      create: {
        id: client.id,
        reviewed,
        responsible: client.cache?.responsible ?? defaultResp,
        rawContext: client.cache?.rawContext ?? null,
        eligibleBenefits: client.cache?.eligibleBenefits ?? [],
      },
      update: { reviewed },
    });
    return {
      ...mapClient(client),
      reviewed: cache.reviewed,
      eligible_benefits: cache.eligibleBenefits ?? [],
      responsavel: cache.responsible ?? (String(process.env.DEFAULT_RESPONSAVEL || "").trim() || null),
    };
  }

  async refreshEligibility(id: number) {
    const client = await this.prisma.client.findUnique({ where: { id }, include: { cache: true } });
    if (!client) throw new NotFoundException("Cliente nao encontrado.");
    const context = client.cache?.rawContext || this.buildContext(client);
    const result = await this.ai.suggestBenefits({ row: { raw_context: context, answers: [] } });
    const benefits = result.benefits || [];
    const cache = await this.prisma.clientCache.upsert({
      where: { id: client.id },
      create: {
        id: client.id,
        reviewed: client.cache?.reviewed ?? false,
        responsible: client.cache?.responsible ?? (String(process.env.DEFAULT_RESPONSAVEL || "").trim() || null),
        rawContext: context,
        eligibleBenefits: benefits,
        lastAiAt: new Date(),
      },
      update: {
        eligibleBenefits: benefits,
        rawContext: context,
        lastAiAt: new Date(),
      },
    });

    return {
      ...mapClient(client),
      reviewed: cache.reviewed,
      eligible_benefits: cache.eligibleBenefits ?? [],
      responsavel: cache.responsible ?? (String(process.env.DEFAULT_RESPONSAVEL || "").trim() || null),
    };
  }

  async decideEligibility(id: number, payload: Record<string, unknown>) {
    const desire = String(payload.desire || "").trim();
    if (desire.length < 3) throw new BadRequestException("Campo 'desire' muito curto.");

    const client = await this.prisma.client.findUnique({ where: { id }, include: { cache: true } });
    if (!client) throw new NotFoundException("Cliente nao encontrado.");

    const context = client.cache?.rawContext || this.buildContext(client);
    const result = await this.ai.decideBenefits({ desire, context });
    let warning: string | undefined;
    let benefits = result.benefits || [];
    if (!result.ok) {
      warning = result.error || "Falha na IA.";
      const fallback = await this.ai.suggestBenefits({
        row: { raw_context: context, answers: [{ label: "beneficios solicitados", value: desire }] },
      });
      benefits = fallback.benefits || [];
    }
    if (!benefits.length) {
      benefits = [{ name: "Aposentadoria por Idade", score: 0.45, reason: "Sugestao demo padrao." }];
    }

    await this.prisma.clientCache.upsert({
      where: { id: client.id },
      create: {
        id: client.id,
        reviewed: client.cache?.reviewed ?? false,
        responsible: client.cache?.responsible ?? (String(process.env.DEFAULT_RESPONSAVEL || "").trim() || null),
        rawContext: context,
        eligibleBenefits: benefits,
        lastAiAt: new Date(),
      },
      update: { eligibleBenefits: benefits, rawContext: context, lastAiAt: new Date() },
    });

    return { ok: true, eligible_benefits: benefits, warning };
  }

  async notifyNewClient(id: number) {
    const client = await this.prisma.client.findUnique({ where: { id }, include: { cache: true } });
    if (!client) throw new NotFoundException("Cliente nao encontrado.");
    const benefits = Array.isArray(client.cache?.eligibleBenefits)
      ? client.cache?.eligibleBenefits.map((b) => String((b as any).name || b))
      : [];

    const payload: Record<string, unknown> = {
      client_number: client.externalId || String(client.id),
      client_name: client.name,
      eligible_benefits: benefits,
      email: client.email || undefined,
      phone: client.phone || undefined,
    };

    const result = await this.notifications.postRawPayload({
      payload,
      eventType: "new_client",
      entityType: "client",
      entityId: client.id,
    });

    return {
      sent: true,
      preview: payload,
      n8n_response: result,
    };
  }

  async stats() {
    const ativos = await this.prisma.client.count();
    const pendentes = await this.prisma.clientCache.count({ where: { reviewed: false } });
    return { ativos, pendentes_revisao: pendentes };
  }
}
