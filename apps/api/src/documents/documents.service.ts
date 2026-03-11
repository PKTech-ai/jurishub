import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import * as path from "node:path";
import * as fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { mapDocument } from "../common/mappers";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { AiRpaService } from "../ai-rpa/ai-rpa.service";

const DEFAULT_TEMPLATES: Record<string, string> = {
  "peticao inicial": `<article>
  <h1>Peticao inicial</h1>
  <p><strong>Processo:</strong> [NUMERO DO PROCESSO]</p>
  <p><strong>Vara/Tribunal:</strong> [VARA/TRIBUNAL]</p>
  <h3>Partes</h3>
  <p><strong>Requerente:</strong> [CLIENTE]</p>
  <p><strong>Requerido:</strong> [PARTE CONTRARIA]</p>
  <h3>Dos fatos</h3>
  <p>[Descrever fatos relevantes]</p>
  <h3>Do direito</h3>
  <p>[Fundamentos juridicos aplicaveis]</p>
  <h3>Dos pedidos</h3>
  <ol>
    <li>[Pedido 1]</li>
    <li>[Pedido 2]</li>
    <li>[Pedido 3]</li>
  </ol>
  <p>[Cidade/UF], [data].</p>
  <p>___________________________________</p>
  <p>[Nome do advogado] - OAB [UF]</p>
</article>`,
  contestacao: `<article>
  <h1>Contestacao</h1>
  <p><strong>Processo:</strong> [NUMERO DO PROCESSO]</p>
  <p><strong>Vara/Tribunal:</strong> [VARA/TRIBUNAL]</p>
  <h3>Parte requerida</h3>
  <p><strong>Requerido:</strong> [PARTE CONTRARIA]</p>
  <h3>Preliminares</h3>
  <p>[Apontar preliminares, se houver]</p>
  <h3>Do merito</h3>
  <p>[Argumentacao de merito]</p>
  <h3>Dos pedidos</h3>
  <ol>
    <li>[Pedido principal]</li>
    <li>[Pedido subsidiario]</li>
  </ol>
  <p>[Cidade/UF], [data].</p>
  <p>___________________________________</p>
  <p>[Nome do advogado] - OAB [UF]</p>
</article>`,
  generico: `<article>
  <h1>Documento juridico</h1>
  <h3>Contexto</h3>
  <p>[Resumo do caso]</p>
  <h3>Fundamentos juridicos</h3>
  <p>[Base legal]</p>
  <h3>Pedidos</h3>
  <p>[Pedidos principais]</p>
  <p>[Cidade/UF], [data].</p>
  <p>___________________________________</p>
  <p>[Nome do advogado] - OAB [UF]</p>
</article>`,
};

const DEFAULT_CSS = `
@page {
  size: A4;
  margin: 20mm 18mm 22mm 18mm;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 0;
  font-family: "Times New Roman", "Georgia", serif;
  font-size: 12pt;
  line-height: 1.6;
  color: #0f172a;
}
h1, h2, h3 { margin: 16px 0 8px; }
p { margin: 0 0 10px; }
ol, ul { padding-left: 22px; margin: 0 0 10px; }
strong { font-weight: 700; }
article { width: 100%; }
`;

function slugifyFilename(value: string) {
  const safe = String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return safe || "documento";
}

function safeSuffix(filename: string) {
  const ext = path.extname(filename || "");
  if (!ext) return "";
  return ext.replace(/[^a-zA-Z0-9.]+/g, "").toLowerCase();
}

function parseTags(value?: string | string[]) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  return String(value).split(",").map((v) => v.trim()).filter(Boolean);
}

function stripWrappers(html: string) {
  let raw = String(html || "").trim();
  raw = raw.replace(/<script[\s\S]*?<\/script>/gi, "");
  raw = raw.replace(/<style[\s\S]*?<\/style>/gi, "");
  raw = raw.replace(/<\/?(html|head|body)[^>]*>/gi, "");
  return raw.trim();
}

function buildPdfHtml(bodyHtml: string) {
  const cleaned = stripWrappers(bodyHtml);
  return `<!doctype html><html lang="pt-br"><head><meta charset="utf-8"/><style>${DEFAULT_CSS}</style></head><body>${cleaned}</body></html>`;
}

@Injectable()
export class DocumentsService {
  private readonly uploadDir = path.resolve(process.cwd(), "uploads");

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly ai: AiRpaService,
  ) {}

  listTemplates() {
    return DEFAULT_TEMPLATES;
  }

  async draftDocument(payload: Record<string, unknown>) {
    const docType = String(payload.doc_type || payload.docType || "").trim();
    if (!docType) throw new BadRequestException("Tipo de documento obrigatorio.");
    const baseHtml = payload.base_html ? String(payload.base_html) : undefined;
    const result = await this.ai.draftDocument({
      doc_type: docType,
      instructions: String(payload.instructions || ""),
      fields: (payload.fields as Record<string, string>) || {},
      base_html: baseHtml,
    });
    if (!result.ok) {
      throw new BadRequestException(result.error || "Falha na IA.");
    }
    return { ok: true, html: result.html, warning: result.warning };
  }

  async renderPdf(html: string) {
    try {
      const { chromium } = await import("playwright");
      const browser = await chromium.launch();
      try {
        const page = await browser.newPage();
        await page.setContent(buildPdfHtml(html), { waitUntil: "load" });
        return await page.pdf({
          format: "A4",
          printBackground: true,
          margin: { top: "20mm", right: "18mm", bottom: "22mm", left: "18mm" },
        });
      } finally {
        await browser.close();
      }
    } catch (err) {
      throw new BadRequestException(`Falha ao gerar PDF: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  async listDocuments(params: { search?: string; status?: string; page: number; pageSize: number }) {
    const { search, status, page, pageSize } = params;
    const where: Prisma.DocumentWhereInput = {};
    if (search) {
      where.OR = [{ title: { contains: search } }, { docType: { contains: search } }];
    }
    if (status) where.status = status;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.document.count({ where }),
      this.prisma.document.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: rows.map(mapDocument),
      total,
      page,
      page_size: pageSize,
    };
  }

  async createDocument(payload: Record<string, unknown>) {
    const title = String(payload.title || "").trim();
    if (!title) throw new BadRequestException("Informe o titulo do documento.");
    const html = String(payload.html || "").trim();
    if (!html) throw new BadRequestException("HTML do documento obrigatorio.");
    const status = payload.status ? String(payload.status).trim() : "draft";
    const docType = payload.doc_type ? String(payload.doc_type).trim() : null;

    const doc = await this.prisma.document.create({
      data: { title, docType, html, status },
    });
    return mapDocument(doc);
  }

  async getDocument(id: number) {
    const doc = await this.prisma.document.findUnique({ where: { id } });
    if (!doc) throw new NotFoundException("Documento nao encontrado.");
    return mapDocument(doc);
  }

  async updateDocument(id: number, payload: Record<string, unknown>) {
    const existing = await this.prisma.document.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Documento nao encontrado.");

    const data: Prisma.DocumentUpdateInput = {};
    if (payload.title !== undefined) data.title = String(payload.title || "").trim();
    if (payload.doc_type !== undefined) data.docType = payload.doc_type ? String(payload.doc_type).trim() : null;
    if (payload.html !== undefined) data.html = String(payload.html || "").trim();
    if (payload.status !== undefined) data.status = payload.status ? String(payload.status).trim() : null;

    const doc = await this.prisma.document.update({ where: { id }, data });
    return mapDocument(doc);
  }

  async deleteDocument(id: number) {
    const existing = await this.prisma.document.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Documento nao encontrado.");
    await this.prisma.document.delete({ where: { id } });
    return { ok: true };
  }

  async listFiles(params: {
    q?: string;
    caseId?: number;
    clientId?: number;
    status?: string;
    signatureStatus?: string;
    page: number;
    pageSize: number;
  }) {
    const { q, caseId, clientId, status, signatureStatus, page, pageSize } = params;
    const where: Prisma.DocumentFileWhereInput = {};
    if (q) {
      where.OR = [
        { title: { contains: q } },
        { originalFilename: { contains: q } },
      ];
    }
    if (caseId !== undefined) where.caseId = caseId;
    if (clientId !== undefined) where.clientId = clientId;
    if (status) where.status = status;
    if (signatureStatus) where.signatureStatus = signatureStatus;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.documentFile.count({ where }),
      this.prisma.documentFile.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return { items: rows, total, page, page_size: pageSize };
  }

  async getFile(docId: number) {
    const doc = await this.prisma.documentFile.findUnique({ where: { id: docId } });
    if (!doc) throw new NotFoundException("Documento nao encontrado.");
    return doc;
  }

  async uploadFile(opts: {
    fileBuffer: Buffer;
    originalName: string;
    mimeType?: string;
    title?: string;
    version?: number;
    caseId?: number;
    clientId?: number;
    status?: string;
    signatureStatus?: string;
    tags?: string | string[];
  }) {
    const originalName = opts.originalName || "documento";
    const safeTitle = opts.title?.trim() || path.parse(originalName).name || "Documento";
    const storedName = `${randomUUID()}${safeSuffix(originalName)}`;
    await fs.mkdir(this.uploadDir, { recursive: true });
    const targetPath = path.join(this.uploadDir, storedName);
    await fs.writeFile(targetPath, opts.fileBuffer);
    const stat = await fs.stat(targetPath);

    return this.prisma.documentFile.create({
      data: {
        title: safeTitle,
        originalFilename: originalName,
        storedFilename: storedName,
        mimeType: opts.mimeType || null,
        size: stat.size,
        status: opts.status || "ativo",
        signatureStatus: opts.signatureStatus || "nao_enviado",
        version: opts.version || 1,
        tags: parseTags(opts.tags),
        caseId: opts.caseId ?? null,
        clientId: opts.clientId ?? null,
      },
    });
  }

  async updateFile(docId: number, payload: Record<string, unknown>) {
    const doc = await this.prisma.documentFile.findUnique({ where: { id: docId } });
    if (!doc) throw new NotFoundException("Documento nao encontrado.");

    const data: Prisma.DocumentFileUpdateInput = {};
    if (payload.title !== undefined) data.title = String(payload.title || "").trim();
    if (payload.status !== undefined) data.status = String(payload.status || "").trim();
    if (payload.signature_status !== undefined) data.signatureStatus = String(payload.signature_status || "").trim();
    if (payload.signature_provider !== undefined) data.signatureProvider = String(payload.signature_provider || "").trim();
    if (payload.signature_request_id !== undefined) data.signatureRequestId = String(payload.signature_request_id || "").trim();
    if (payload.signature_url !== undefined) data.signatureUrl = String(payload.signature_url || "").trim();
    if (payload.tags !== undefined) data.tags = parseTags(payload.tags as string | string[]);

    return this.prisma.documentFile.update({ where: { id: docId }, data });
  }

  async deleteFile(docId: number) {
    const doc = await this.prisma.documentFile.findUnique({ where: { id: docId } });
    if (!doc) throw new NotFoundException("Documento nao encontrado.");
    const filePath = path.join(this.uploadDir, doc.storedFilename);
    await fs.unlink(filePath).catch(() => undefined);
    await this.prisma.documentFile.delete({ where: { id: docId } });
    return { ok: true };
  }

  async requestSignature(docId: number, payload: Record<string, unknown>, baseUrl: string) {
    const doc = await this.prisma.documentFile.findUnique({ where: { id: docId } });
    if (!doc) throw new NotFoundException("Documento nao encontrado.");

    const client = doc.clientId ? await this.prisma.client.findUnique({ where: { id: doc.clientId } }) : null;
    const caseRow = doc.caseId ? await this.prisma.case.findUnique({ where: { id: doc.caseId } }) : null;

    const downloadUrl = `${baseUrl.replace(/\/$/, "")}/api/documents/files/${doc.id}/download`;
    const integrationPayload = {
      document: {
        id: doc.id,
        title: doc.title,
        original_filename: doc.originalFilename,
        status: doc.status,
        signature_status: doc.signatureStatus,
        version: doc.version,
        download_url: downloadUrl,
      },
      client: client
        ? { id: client.id, name: client.name, email: client.email, phone: client.phone, doc: client.doc }
        : null,
      case: caseRow
        ? { id: caseRow.id, title: caseRow.title, cnj: caseRow.cnj, court: caseRow.court, status: caseRow.status }
        : null,
      recipient: {
        name: payload.recipient_name || null,
        email: payload.recipient_email || null,
        phone: payload.recipient_phone || null,
      },
      provider: payload.provider || null,
      message: payload.message || null,
    };

    const result = await this.notifications.notifyN8n({
      eventType: "document_signature_request",
      payload: integrationPayload,
      entityType: "document",
      entityId: doc.id,
    });

    if (!result.ok) {
      throw new BadRequestException("Falha ao enviar assinatura via webhook.");
    }

    const update: Prisma.DocumentFileUpdateInput = { signatureStatus: "enviado" };
    if (payload.provider) update.signatureProvider = String(payload.provider);
    const resultData = typeof result === "object" ? (result as Record<string, unknown>).data : null;
    if (resultData && typeof resultData === "object") {
      const dataObj = resultData as Record<string, unknown>;
      if (dataObj.signature_request_id || dataObj.request_id) {
        update.signatureRequestId = String(dataObj.signature_request_id || dataObj.request_id);
      }
      if (dataObj.signature_url || dataObj.url) {
        update.signatureUrl = String(dataObj.signature_url || dataObj.url);
      }
      if (dataObj.provider) {
        update.signatureProvider = String(dataObj.provider);
      }
    }

    return this.prisma.documentFile.update({ where: { id: docId }, data: update });
  }

  async signatureCallback(payload: Record<string, unknown>) {
    const docId = Number(payload.doc_id || payload.docId);
    if (!Number.isFinite(docId)) throw new BadRequestException("doc_id invalido.");
    const doc = await this.prisma.documentFile.findUnique({ where: { id: docId } });
    if (!doc) throw new NotFoundException("Documento nao encontrado.");

    const allowed = new Set(["nao_enviado", "enviado", "assinado", "recusado"]);
    const status = String(payload.status || "").trim().toLowerCase();
    if (!allowed.has(status)) throw new BadRequestException("Status de assinatura invalido.");

    return this.prisma.documentFile.update({
      where: { id: docId },
      data: {
        signatureStatus: status,
        signatureProvider: payload.provider ? String(payload.provider) : doc.signatureProvider,
        signatureRequestId: payload.signature_request_id ? String(payload.signature_request_id) : doc.signatureRequestId,
        signatureUrl: payload.signature_url ? String(payload.signature_url) : doc.signatureUrl,
      },
    });
  }
}
