import { BadRequestException, ForbiddenException, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import * as cron from "node-cron";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CamaraConnector } from "./connectors/camara.connector";
import { DatajudConnector } from "./connectors/datajud.connector";
import { DomicilioConnector } from "./connectors/domicilio.connector";
import { OpenRouterConnector } from "./connectors/openrouter.connector";
import { JurisCache } from "./juris.cache";
import { JurisIndex } from "./juris.index";
import { checkLicenseGate } from "./juris.license-gates";
import { JurisMetrics } from "./juris.metrics";
import { detectPromptInjection, legalDisclaimer, safeErrorMessage, sanitizeUserInput } from "./juris.security";
import { JurisStorage } from "./juris.storage";
import {
  JurisCitation,
  JurisIngestJob,
  JurisIngestPayload,
  JurisRankedChunk,
  JurisSearchFilters,
  JurisSearchPayload,
  JurisSearchResponse,
  JurisSourceDocument,
} from "./juris.types";
import { optionalCitationLookup, validateCitation } from "./juris.validation";
import { normalizeText, parseDateToIso, safeOneLine, sha256 } from "./juris.text";

interface StageMarks {
  assist_ms: number;
  sanitize_ms: number;
  hybrid_ms: number;
  rerank_ms: number;
  validate_ms: number;
  generate_ms: number;
  total_ms: number;
}

type SyncTrigger = "bootstrap" | "scheduled" | "manual";

interface SourceSyncResult {
  source: string;
  status: "ok" | "failed" | "skipped";
  docs_indexed: number;
  chunks_indexed: number;
  detail: string;
}

interface SyncRunSummary {
  trigger: SyncTrigger;
  status: "ok" | "partial_failed" | "failed" | "skipped";
  total_docs_indexed: number;
  total_chunks_indexed: number;
  results: SourceSyncResult[];
}

function nowIso(): string {
  return new Date().toISOString();
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function toArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((item) => String(item).trim()).filter(Boolean);
  if (typeof raw === "string") return raw.split(/[;,]/g).map((item) => item.trim()).filter(Boolean);
  return [];
}

function mergeUnique(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  items.forEach((item) => {
    const normalized = normalizeText(item);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    out.push(item);
  });
  return out;
}

function extractFilters(raw: Record<string, unknown> | undefined): JurisSearchFilters {
  if (!raw) return {};
  return {
    tribunal: toArray(raw.tribunal),
    classe: toArray(raw.classe),
    assunto: toArray(raw.assunto),
    orgao: toArray(raw.orgao),
    termos: toArray(raw.termos),
    source_ids: toArray(raw.source_ids),
    data_inicio: raw.data_inicio ? String(raw.data_inicio) : undefined,
    data_fim: raw.data_fim ? String(raw.data_fim) : undefined,
  };
}

function boolEnv(value: unknown, fallback = false): boolean {
  if (value === undefined || value === null || value === "") return fallback;
  const normalized = String(value).trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

function parseJsonObject(raw: unknown): Record<string, unknown> | null {
  const text = String(raw || "").trim();
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

@Injectable()
export class JurisService implements OnModuleInit, OnModuleDestroy {
  private readonly metrics = new JurisMetrics();
  private readonly cache = new JurisCache(
    Math.max(30, Number(process.env.JURIS_CACHE_TTL_SECONDS || 300) || 300),
  );
  private readonly index = new JurisIndex();
  private readonly datajud = new DatajudConnector(this.metrics, this.cache);
  private readonly camara = new CamaraConnector(this.metrics, this.cache);
  private readonly domicilio = new DomicilioConnector(this.metrics, this.cache);
  private readonly openrouter = new OpenRouterConnector(this.metrics);
  private readonly storage = new JurisStorage();
  private readonly jobs = new Map<string, JurisIngestJob>();
  private readonly crossEncoderUrl = String(process.env.JURIS_CROSS_ENCODER_URL || "").trim();
  private readonly autoIngestCron = String(process.env.JURIS_AUTO_INGEST_CRON || "17 */6 * * *").trim();
  private readonly autoIngestTimezone = String(process.env.JURIS_AUTO_INGEST_TZ || "UTC").trim();
  private readonly autoIngestOnEmpty = boolEnv(process.env.JURIS_AUTO_INGEST_ON_EMPTY, true);
  private readonly autoIngestOnSchedule = boolEnv(process.env.JURIS_AUTO_INGEST_SCHEDULED, true);
  private readonly autoSyncSourcesRaw = String(
    process.env.JURIS_AUTO_SYNC_SOURCES
      || "datajud,camara,domicilio-judicial,stj-ckan,trf5-transparencia,tjrs-swagger,lexml-sru,senado,djen,inlabs-dou,courtlistener,eur-lex,ecli,canlii",
  ).trim();
  private readonly autoIngestMaxPages = Math.max(1, Number(process.env.JURIS_AUTO_INGEST_MAX_PAGES || 2) || 2);
  private readonly autoIngestPageSize = Math.min(200, Math.max(1, Number(process.env.JURIS_AUTO_INGEST_PAGE_SIZE || 50) || 50));
  private readonly domicilioSyncPageSize = Math.min(
    100,
    Math.max(1, Number(process.env.JURIS_DOMICILIO_PAGE_SIZE || 25) || 25),
  );
  private readonly autoBootstrapCooldownMs = Math.max(
    5000,
    Number(process.env.JURIS_AUTO_INGEST_BOOTSTRAP_COOLDOWN_MS || 60000) || 60000,
  );
  private bootstrapPromise: Promise<void> | null = null;
  private incrementalPromise: Promise<SyncRunSummary> | null = null;
  private persistTimer: NodeJS.Timeout | null = null;
  private incrementalTask: cron.ScheduledTask | null = null;
  private lastDatajudSyncAt: string | null = null;
  private lastSyncAt: string | null = null;
  private lastSyncTrigger: SyncTrigger | null = null;
  private lastSyncStatus: SyncRunSummary["status"] | null = null;
  private lastSyncResults: SourceSyncResult[] = [];
  private lastBootstrapAttemptAt = 0;
  private indexWriteQueue: Promise<void> = Promise.resolve();

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    await this.loadSnapshotFromDisk();
    this.startIncrementalScheduler();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.incrementalTask) {
      this.incrementalTask.stop();
      this.incrementalTask = null;
    }
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    await this.persistSnapshot();
  }

  private resolveAutoIngestAliases(): string[] {
    const raw = String(process.env.JURIS_AUTO_INGEST_ALIASES || process.env.DATAJUD_TRIBUNAL_ALIASES || "").trim();
    return toArray(raw);
  }

  private normalizeSyncSourceName(sourceRaw: string): string {
    const source = String(sourceRaw || "").trim().toLowerCase();
    if (!source) return "";
    if (source === "domicilio") return "domicilio-judicial";
    if (source === "stj") return "stj-ckan";
    if (source === "trf5") return "trf5-transparencia";
    if (source === "tjrs") return "tjrs-swagger";
    return source;
  }

  private resolveAutoSyncSources(): string[] {
    const raw = this.autoSyncSourcesRaw;
    const out: string[] = [];
    const seen = new Set<string>();
    toArray(raw).forEach((item) => {
      const source = this.normalizeSyncSourceName(item);
      if (!source || seen.has(source)) return;
      seen.add(source);
      out.push(source);
    });
    return out;
  }

  private resolveCamaraUrls(): string[] {
    const raw = String(process.env.JURIS_CAMARA_URLS || "").trim();
    return toArray(raw);
  }

  private resolveDomicilioOnBehalfOf(): string {
    return String(process.env.JURIS_DOMICILIO_ON_BEHALF_OF || "").trim();
  }

  private resolveDomicilioFiltros(): Record<string, unknown> {
    const parsed = parseJsonObject(process.env.JURIS_DOMICILIO_FILTROS_JSON);
    return parsed || {};
  }

  private resolveAutoIngestQueryDsl(): Record<string, unknown> {
    const raw = String(process.env.JURIS_AUTO_INGEST_QUERY_DSL || "").trim();
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        this.metrics.increment("juris_auto_ingest_query_dsl_parse_errors_total");
      }
    }
    const updateField = String(process.env.JURIS_AUTO_INGEST_UPDATED_FIELD || "dataHoraUltimaAtualizacao").trim();
    if (!this.lastDatajudSyncAt) {
      return {
        query: { match_all: {} },
      };
    }
    return {
      query: {
        range: {
          [updateField]: {
            gte: this.lastDatajudSyncAt,
          },
        },
      },
    };
  }

  private buildAutoIngestPayload(): JurisIngestPayload | null {
    if (!this.datajud.isConfigured()) return null;
    const aliases = this.resolveAutoIngestAliases();
    if (!aliases.length) return null;
    return {
      source: "datajud",
      aliases,
      query_dsl: this.resolveAutoIngestQueryDsl(),
      max_pages: this.autoIngestMaxPages,
      page_size: this.autoIngestPageSize,
    };
  }

  private async loadSnapshotFromDisk(): Promise<void> {
    const loaded = await this.storage.load();
    if (!loaded) return;
    const restored = await this.withIndexWriteLock(() => this.index.importSnapshot(loaded.index));
    this.lastDatajudSyncAt = loaded.last_datajud_sync_at || null;
    this.metrics.increment("juris_snapshot_load_success_total");
    this.metrics.increment("juris_snapshot_chunks_loaded_total", restored.chunks_loaded);
  }

  private async persistSnapshot(): Promise<void> {
    try {
      const snapshot = await this.withIndexWriteLock(() => ({
        version: 1,
        saved_at: nowIso(),
        last_datajud_sync_at: this.lastDatajudSyncAt || undefined,
        index: this.index.exportSnapshot(),
      }));
      await this.storage.save(snapshot);
      this.metrics.increment("juris_snapshot_save_success_total");
    } catch {
      this.metrics.increment("juris_snapshot_save_failures_total");
    }
  }

  private schedulePersistSnapshot(delayMs = 500): void {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      void this.persistSnapshot();
    }, delayMs);
  }

  private async withIndexWriteLock<T>(work: () => Promise<T> | T): Promise<T> {
    const previous = this.indexWriteQueue;
    let release!: () => void;
    this.indexWriteQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await work();
    } finally {
      release();
    }
  }

  private async indexSyncedDocs(source: string, docs: JurisSourceDocument[]): Promise<{
    docs_indexed: number;
    chunks_indexed: number;
  }> {
    if (!docs.length) {
      return {
        docs_indexed: 0,
        chunks_indexed: 0,
      };
    }
    const upserted = await this.withIndexWriteLock(() => this.index.upsertDocuments(docs, { rebuild: false }));
    if (source === "datajud") this.lastDatajudSyncAt = nowIso();
    return {
      docs_indexed: upserted.docs_indexed,
      chunks_indexed: upserted.chunks_indexed,
    };
  }

  private async syncOneSource(sourceRaw: string): Promise<SourceSyncResult> {
    const source = this.normalizeSyncSourceName(sourceRaw);
    const license = checkLicenseGate(source);
    if (!license.allowed) {
      return {
        source,
        status: "skipped",
        docs_indexed: 0,
        chunks_indexed: 0,
        detail: license.reason || "Fonte bloqueada por license gate.",
      };
    }

    if (source === "datajud") {
      if (!this.datajud.isConfigured()) {
        return {
          source,
          status: "skipped",
          docs_indexed: 0,
          chunks_indexed: 0,
          detail: "DataJud nao configurado.",
        };
      }
      const payload = this.buildAutoIngestPayload();
      if (!payload || !payload.aliases?.length) {
        return {
          source,
          status: "skipped",
          docs_indexed: 0,
          chunks_indexed: 0,
          detail: "Aliases DataJud nao configurados.",
        };
      }
      const docs = await this.ingestFromDatajud(payload);
      const indexed = await this.indexSyncedDocs(source, docs);
      return {
        source,
        status: "ok",
        docs_indexed: indexed.docs_indexed,
        chunks_indexed: indexed.chunks_indexed,
        detail: `aliases=${payload.aliases.length}; docs_recebidos=${docs.length}`,
      };
    }

    if (source === "camara") {
      const urls = this.resolveCamaraUrls();
      if (!urls.length) {
        return {
          source,
          status: "skipped",
          docs_indexed: 0,
          chunks_indexed: 0,
          detail: "JURIS_CAMARA_URLS nao configurado.",
        };
      }
      const docs: JurisSourceDocument[] = [];
      for (const url of urls) {
        const rows = await this.camara.camaraGetAll(url);
        docs.push(...this.camara.mapToDocs(rows, url));
      }
      const indexed = await this.indexSyncedDocs(source, docs);
      return {
        source,
        status: "ok",
        docs_indexed: indexed.docs_indexed,
        chunks_indexed: indexed.chunks_indexed,
        detail: `urls=${urls.length}; docs_recebidos=${docs.length}`,
      };
    }

    if (source === "domicilio-judicial") {
      if (!this.domicilio.isConfigured()) {
        return {
          source,
          status: "skipped",
          docs_indexed: 0,
          chunks_indexed: 0,
          detail: "Domicilio Judicial nao configurado.",
        };
      }
      const onBehalfOf = this.resolveDomicilioOnBehalfOf();
      if (!onBehalfOf) {
        return {
          source,
          status: "skipped",
          docs_indexed: 0,
          chunks_indexed: 0,
          detail: "JURIS_DOMICILIO_ON_BEHALF_OF nao configurado.",
        };
      }
      const filtros = this.resolveDomicilioFiltros();
      const rows = await this.domicilio.listComunicacoes({
        onBehalfOf,
        page: 0,
        size: this.domicilioSyncPageSize,
        sort: "dataDisponibilizacao,desc",
        filtros,
      });
      const docs = this.domicilio.mapToDocs(rows);
      const indexed = await this.indexSyncedDocs(source, docs);
      return {
        source,
        status: "ok",
        docs_indexed: indexed.docs_indexed,
        chunks_indexed: indexed.chunks_indexed,
        detail: `docs_recebidos=${docs.length}`,
      };
    }

    return {
      source,
      status: "skipped",
      docs_indexed: 0,
      chunks_indexed: 0,
      detail: "Conector nao implementado (TODO).",
    };
  }

  private async runAutoIngest(trigger: SyncTrigger): Promise<SyncRunSummary> {
    if (this.incrementalPromise) return this.incrementalPromise;

    this.incrementalPromise = (async () => {
      const started = Date.now();
      const sources = this.resolveAutoSyncSources();
      const results: SourceSyncResult[] = [];
      let totalDocs = 0;
      let totalChunks = 0;

      for (const source of sources) {
        try {
          const result = await this.syncOneSource(source);
          results.push(result);
          totalDocs += result.docs_indexed;
          totalChunks += result.chunks_indexed;
          this.metrics.incrementLabeled("juris_auto_sync_source_runs_total", {
            trigger,
            source: result.source,
            status: result.status,
          });
        } catch (err) {
          const failed: SourceSyncResult = {
            source,
            status: "failed",
            docs_indexed: 0,
            chunks_indexed: 0,
            detail: safeErrorMessage(err),
          };
          results.push(failed);
          this.metrics.incrementLabeled("juris_auto_sync_source_runs_total", {
            trigger,
            source,
            status: "failed",
          });
        }
      }

      if (totalChunks > 0) this.schedulePersistSnapshot();

      const okCount = results.filter((item) => item.status === "ok").length;
      const failedCount = results.filter((item) => item.status === "failed").length;
      const status: SyncRunSummary["status"] = okCount > 0
        ? (failedCount > 0 ? "partial_failed" : "ok")
        : (failedCount > 0 ? "failed" : "skipped");

      this.metrics.incrementLabeled("juris_auto_ingest_runs_total", { trigger, status });
      this.metrics.increment("juris_auto_ingest_docs_total", totalDocs);
      this.metrics.increment("juris_auto_ingest_chunks_total", totalChunks);
      this.metrics.observe("juris_auto_ingest_ms", Date.now() - started);

      this.lastSyncAt = nowIso();
      this.lastSyncTrigger = trigger;
      this.lastSyncStatus = status;
      this.lastSyncResults = results.slice(0, 30);

      const summary: SyncRunSummary = {
        trigger,
        status,
        total_docs_indexed: totalDocs,
        total_chunks_indexed: totalChunks,
        results,
      };

      if (status === "failed") {
        await this.recordAudit("juris.auto_ingest_failed", sha256(`${trigger}:${this.lastSyncAt}`).slice(0, 16), {
          trigger,
          status,
          total_docs_indexed: totalDocs,
          total_chunks_indexed: totalChunks,
          results,
        });
      } else {
        await this.recordAudit("juris.auto_ingest", sha256(`${trigger}:${this.lastSyncAt}`).slice(0, 16), {
          trigger,
          status,
          total_docs_indexed: totalDocs,
          total_chunks_indexed: totalChunks,
          results,
        });
      }
      return summary;
    })();

    try {
      return await this.incrementalPromise;
    } finally {
      this.incrementalPromise = null;
    }
  }

  async syncNow(wait = false): Promise<{
    ok: boolean;
    started: boolean;
    in_progress: boolean;
    message: string;
    sources: string[];
    last_datajud_sync_at: string | null;
    status?: SyncRunSummary["status"];
    results?: SourceSyncResult[];
  }> {
    const sources = this.resolveAutoSyncSources();
    const hadRunning = Boolean(this.incrementalPromise);

    if (wait) {
      const summary = await this.runAutoIngest("manual");
      const ok = summary.status === "ok" || summary.status === "partial_failed";
      const message = summary.status === "ok"
        ? "Sincronizacao de bases concluida."
        : summary.status === "partial_failed"
          ? "Sincronizacao concluida com falhas em algumas fontes."
          : summary.status === "failed"
            ? "Falha na sincronizacao das fontes configuradas."
            : "Nenhuma fonte sincronizada (verifique configuracao/licencas).";
      return {
        ok,
        started: !hadRunning,
        in_progress: Boolean(this.incrementalPromise),
        message,
        sources,
        last_datajud_sync_at: this.lastDatajudSyncAt,
        status: summary.status,
        results: summary.results,
      };
    }

    if (hadRunning) {
      return {
        ok: true,
        started: false,
        in_progress: true,
        message: "Sincronizacao ja esta em andamento.",
        sources,
        last_datajud_sync_at: this.lastDatajudSyncAt,
      };
    }

    void this.runAutoIngest("manual");
    return {
      ok: true,
      started: true,
      in_progress: true,
      message: "Sincronizacao de bases iniciada em background.",
      sources,
      last_datajud_sync_at: this.lastDatajudSyncAt,
    };
  }

  private async ensureBootstrapIfIndexEmpty(): Promise<void> {
    if (!this.autoIngestOnEmpty) return;
    if (!this.index.isEmpty()) return;
    if (Date.now() - this.lastBootstrapAttemptAt < this.autoBootstrapCooldownMs) return;
    if (this.bootstrapPromise) {
      await this.bootstrapPromise;
      return;
    }
    this.lastBootstrapAttemptAt = Date.now();
    this.bootstrapPromise = this.runAutoIngest("bootstrap")
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => {
        this.bootstrapPromise = null;
      });
    await this.bootstrapPromise;
  }

  private startIncrementalScheduler(): void {
    if (!this.autoIngestOnSchedule) return;
    if (!this.resolveAutoSyncSources().length) return;
    try {
      this.incrementalTask = cron.schedule(
        this.autoIngestCron,
        () => {
          void this.runAutoIngest("scheduled");
        },
        { timezone: this.autoIngestTimezone },
      );
    } catch {
      this.metrics.increment("juris_auto_ingest_schedule_errors_total");
    }
  }

  private localRerank(query: string, ranked: JurisRankedChunk[]): Map<string, { score: number; reason: string }> {
    const qTokens = normalizeText(query).split(/[^a-z0-9]+/g).filter(Boolean);
    const maxBm25 = Math.max(0.0001, ...ranked.map((item) => item.bm25_score || 0));
    const out = new Map<string, { score: number; reason: string }>();

    ranked.forEach((item) => {
      const bm25Norm = (item.bm25_score || 0) / maxBm25;
      const embNorm = (item.embedding_score + 1) / 2;
      const rrfNorm = Math.min(1, item.rrf_score * 100);
      const textNorm = normalizeText(item.trecho);
      const matched = qTokens.filter((token) => textNorm.includes(token)).length;
      const coverage = qTokens.length ? matched / qTokens.length : 0;
      const score = clamp((bm25Norm * 0.35) + (embNorm * 0.2) + (rrfNorm * 0.2) + (coverage * 0.25), 0, 1);
      const reason = [
        `Termos cobertos: ${matched}/${qTokens.length || 1}`,
        `BM25=${bm25Norm.toFixed(2)}`,
        `Emb=${embNorm.toFixed(2)}`,
      ].join(" | ");
      out.set(item.chunk_id, { score, reason });
    });
    return out;
  }

  private async rerankByCrossEncoder(query: string, ranked: JurisRankedChunk[]): Promise<Map<string, { score: number; reason: string }> | null> {
    if (!this.crossEncoderUrl) return null;
    const payload = {
      query,
      pairs: ranked.slice(0, 40).map((item) => ({
        id: item.chunk_id,
        text: item.trecho,
      })),
    };

    const start = Date.now();
    try {
      const res = await fetch(this.crossEncoderUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        this.metrics.incrementLabeled("juris_http_errors_total", {
          source: "cross-encoder",
          code: String(res.status),
        });
        return null;
      }
      const json = (await res.json()) as {
        scores?: Array<{ id?: string; score?: number; reason?: string }>;
      };
      const out = new Map<string, { score: number; reason: string }>();
      (json.scores || []).forEach((row) => {
        const id = String(row.id || "").trim();
        if (!id) return;
        const score = clamp(Number(row.score || 0), 0, 1);
        out.set(id, {
          score,
          reason: safeOneLine(row.reason || "cross-encoder", 180),
        });
      });
      if (!out.size) return null;
      this.metrics.observe("cross_encoder_ms", Date.now() - start);
      return out;
    } catch {
      return null;
    }
  }

  private async rerank(query: string, ranked: JurisRankedChunk[]): Promise<Map<string, { score: number; reason: string }>> {
    const byCrossEncoder = await this.rerankByCrossEncoder(query, ranked);
    if (byCrossEncoder?.size) return byCrossEncoder;

    try {
      const byOpenRouter = await this.openrouter.rerank(query, ranked);
      if (byOpenRouter.size) return byOpenRouter;
    } catch (err) {
      this.metrics.increment("juris_rerank_openrouter_failures_total");
      this.metrics.incrementLabeled("juris_rerank_openrouter_failures_by_error_total", {
        error: safeOneLine(safeErrorMessage(err), 80),
      });
    }
    return this.localRerank(query, ranked);
  }

  private buildCitation(hit: JurisRankedChunk): JurisCitation {
    return {
      source_id: hit.source_id,
      source_url: hit.source_url,
      doc_id: hit.doc_id,
      chunk_id: hit.chunk_id,
      pagina: hit.pagina,
      offsets: {
        start: hit.offsets.start,
        end: hit.offsets.end,
      },
      chunk_hash: hit.chunk_hash,
      trecho: hit.trecho,
    };
  }

  private localAnswer(query: string, hits: JurisRankedChunk[], citations: JurisCitation[]): string {
    const lines: string[] = [];
    lines.push("JULIA (Juridico e Legal IA) - auxiliar de jurisprudencia");
    lines.push(`Consulta: ${query}`);
    lines.push(`Foram recuperados ${hits.length} trechos com evidencia valida.`);
    lines.push("");
    lines.push("Sintese informativa:");
    hits.slice(0, 3).forEach((hit, idx) => {
      lines.push(
        `${idx + 1}) [${hit.source_id}] ${hit.title || "Sem titulo"} - ${hit.why_relevant || "Relevancia contextual confirmada."}`,
      );
    });
    lines.push("");
    lines.push(`Citations: ${citations.map((c) => c.chunk_id).join(", ")}`);
    lines.push(legalDisclaimer());
    return lines.join("\n");
  }

  private async recordAudit(action: string, entityId: string, meta: Record<string, unknown>) {
    try {
      await this.prisma.auditLog.create({
        data: {
          action,
          entityType: "juris",
          entityId,
          metaJson: meta as Prisma.InputJsonValue,
        },
      });
    } catch {
      // Audit nao pode interromper fluxo de busca.
    }
  }

  async search(payload: JurisSearchPayload): Promise<JurisSearchResponse> {
    const started = Date.now();
    const marks: StageMarks = {
      assist_ms: 0,
      sanitize_ms: 0,
      hybrid_ms: 0,
      rerank_ms: 0,
      validate_ms: 0,
      generate_ms: 0,
      total_ms: 0,
    };

    let userQuery = String(payload.query || "").trim();
    const caseDescription = sanitizeUserInput(String(payload.case_description || "").trim());
    let filters = extractFilters(payload.filters);
    let assistNote = "";

    if (caseDescription) {
      const assistStart = Date.now();
      try {
        const assisted = await this.openrouter.assistSearch({
          caseDescription,
          userQuery,
        });
        if (assisted) {
          assistNote = assisted.note;
          if (!userQuery && assisted.query) userQuery = assisted.query;
          filters = {
            ...filters,
            termos: mergeUnique([...(filters.termos || []), ...assisted.termos]),
            tribunal: mergeUnique([...(filters.tribunal || []), ...assisted.tribunal]),
            classe: mergeUnique([...(filters.classe || []), ...assisted.classe]),
            assunto: mergeUnique([...(filters.assunto || []), ...assisted.assunto]),
            orgao: mergeUnique([...(filters.orgao || []), ...assisted.orgao]),
          };
        } else if (!userQuery) {
          userQuery = caseDescription;
        }
      } catch {
        this.metrics.increment("juris_assist_failures_total");
        if (!userQuery) userQuery = caseDescription;
      } finally {
        marks.assist_ms = Date.now() - assistStart;
        this.metrics.observe("search_assist_ms", marks.assist_ms);
      }
    }

    const sanitizeStart = Date.now();
    const query = sanitizeUserInput(userQuery || caseDescription || (filters.termos || []).join(" "));
    if (!query) {
      throw new BadRequestException("Informe query, descricao do processo ou filtros.termos.");
    }
    const topK = clamp(Number(payload.top_k || 10), 1, 30);
    const injectionDetected = detectPromptInjection(query) || detectPromptInjection(caseDescription);
    if (injectionDetected) this.metrics.increment("juris_prompt_injection_detected_total");
    marks.sanitize_ms = Date.now() - sanitizeStart;

    await this.ensureBootstrapIfIndexEmpty();

    const hybridStart = Date.now();
    const ranked = this.index.rankHybrid({
      query,
      filters,
      candidateLimit: Math.max(40, topK * 10),
    });
    marks.hybrid_ms = Date.now() - hybridStart;
    this.metrics.observe("search_hybrid_ms", marks.hybrid_ms);

    if (!ranked.length) {
      const hasIndexedData = this.index.stats().chunks > 0;
      const noEvidence = hasIndexedData
        ? "Sem resultados para esta consulta no indice atual. Tente ampliar os termos ou sincronizar mais dados."
        : "Sem evidencias indexadas para a consulta. Configure as fontes (JURIS_AUTO_SYNC_SOURCES) e rode /api/juris/sync.";
      marks.total_ms = Date.now() - started;
      await this.recordAudit("juris.search", sha256(query).slice(0, 16), {
        query_hash: sha256(query),
        blocked: true,
        reason: hasIndexedData ? "no_match" : "no_evidence",
        used_case_description: Boolean(caseDescription),
      });
      return {
        ok: false,
        blocked: true,
        message: noEvidence,
        query,
        top_k: topK,
        citations: [],
        hits: [],
        injection_detected: injectionDetected,
        latency_ms: { ...marks },
      };
    }

    const rerankStart = Date.now();
    const rerankMap = await this.rerank(query, ranked);
    const reranked = ranked
      .map((item) => {
        const rerank = rerankMap.get(item.chunk_id);
        const rerankScore = rerank ? rerank.score : 0;
        const finalScore = (item.rrf_score * 0.5) + (rerankScore * 0.5);
        return {
          ...item,
          rerank_score: rerankScore,
          final_score: finalScore,
          why_relevant: rerank?.reason || item.why_relevant || "Relevancia contextual.",
        };
      })
      .sort((a, b) => b.final_score - a.final_score);
    marks.rerank_ms = Date.now() - rerankStart;
    this.metrics.observe("search_rerank_ms", marks.rerank_ms);

    const topHits = reranked.slice(0, topK);
    const rawCitations = topHits.map((hit) => this.buildCitation(hit));

    const validateStart = Date.now();
    const validations = await Promise.all(
      rawCitations.map(async (citation) => {
        const local = validateCitation(citation, this.index);
        if (!local.valid) return { citation, valid: false, errors: local.errors };
        const lookup = await optionalCitationLookup(citation);
        if (!lookup.ok) {
          return { citation, valid: false, errors: [lookup.detail || "lookup failure"] };
        }
        return { citation, valid: true, errors: [] as string[] };
      }),
    );
    marks.validate_ms = Date.now() - validateStart;
    this.metrics.observe("search_validate_ms", marks.validate_ms);

    const invalid = validations.filter((row) => !row.valid);
    if (invalid.length > 0) {
      this.metrics.increment("juris_invalid_citations_total", invalid.length);
      marks.total_ms = Date.now() - started;
      await this.recordAudit("juris.search", sha256(query).slice(0, 16), {
        query_hash: sha256(query),
        blocked: true,
        reason: "invalid_citation",
        invalid_count: invalid.length,
        used_case_description: Boolean(caseDescription),
      });
      return {
        ok: false,
        blocked: true,
        message: "Bloqueado: citacao sem evidencia valida. Refine consulta.",
        query,
        top_k: topK,
        citations: [],
        hits: [],
        injection_detected: injectionDetected,
        latency_ms: { ...marks },
      };
    }

    const citations = validations.map((row) => row.citation);
    if (!citations.length) {
      marks.total_ms = Date.now() - started;
      return {
        ok: false,
        blocked: true,
        message: "Bloqueado: sem citations[] validas.",
        query,
        top_k: topK,
        citations: [],
        hits: [],
        injection_detected: injectionDetected,
        latency_ms: { ...marks },
      };
    }

    const shouldGenerate = payload.generate_answer !== false;
    let answer = "";
    if (shouldGenerate) {
      const generateStart = Date.now();
      try {
        const generated = await this.openrouter.generateAnswer({ query, hits: topHits, citations });
        if (generated?.answer && generated.citation_chunk_ids.length) {
          const allowed = new Set(citations.map((c) => c.chunk_id));
          const onlyKnown = generated.citation_chunk_ids.every((id) => allowed.has(id));
          if (onlyKnown) {
            answer = generated.answer;
          }
        }
      } catch {
        // Fallback local abaixo.
      }
      if (!answer) {
        answer = this.localAnswer(query, topHits, citations);
      }
      marks.generate_ms = Date.now() - generateStart;
      this.metrics.observe("search_generate_ms", marks.generate_ms);
    }

    marks.total_ms = Date.now() - started;
    this.metrics.observe("search_total_ms", marks.total_ms);
    this.metrics.increment("juris_search_total");
    await this.recordAudit("juris.search", sha256(query).slice(0, 16), {
      query_hash: sha256(query),
      top_k: topK,
      citations: citations.length,
      blocked: false,
      injection_detected: injectionDetected,
      used_case_description: Boolean(caseDescription),
    });

    return {
      ok: true,
      blocked: false,
      message: assistNote
        ? `Consulta concluida com evidencias validadas. ${assistNote}`
        : "Consulta concluida com evidencias validadas.",
      answer: answer || undefined,
      query,
      top_k: topK,
      citations,
      hits: topHits,
      injection_detected: injectionDetected,
      latency_ms: { ...marks },
    };
  }

  private normalizeManualDoc(source: string, doc: unknown): JurisSourceDocument | null {
    if (!doc || typeof doc !== "object") return null;
    const row = doc as Record<string, unknown>;
    const docId = String(row.doc_id || row.id || "").trim();
    if (!docId) return null;
    const text = String(row.text || row.content || "").trim();
    const ementa = String(row.ementa || "").trim();
    const relatorio = String(row.relatorio || "").trim();
    const fundamentos = String(row.fundamentos || "").trim();
    const dispositivo = String(row.dispositivo || "").trim();
    const combined = [ementa, relatorio, fundamentos, dispositivo, text].filter(Boolean).join("\n\n");
    if (!combined.trim()) return null;
    return {
      source_id: source,
      source_url: row.source_url ? String(row.source_url) : undefined,
      doc_id: docId,
      title: safeOneLine(row.title || `Documento ${docId}`, 180),
      tribunal: row.tribunal ? String(row.tribunal) : "",
      classe: row.classe ? String(row.classe) : "",
      assunto: row.assunto ? String(row.assunto) : "",
      orgao: row.orgao ? String(row.orgao) : "",
      data: row.data ? parseDateToIso(row.data) : "",
      pagina_inicio: row.pagina_inicio !== undefined ? Number(row.pagina_inicio) : null,
      version: row.version !== undefined ? Number(row.version) : 1,
      text,
      ementa,
      relatorio,
      fundamentos,
      dispositivo,
      metadata: row.metadata && typeof row.metadata === "object"
        ? (row.metadata as Record<string, unknown>)
        : {},
    };
  }

  private async ingestFromDatajud(payload: JurisIngestPayload): Promise<JurisSourceDocument[]> {
    if (!this.datajud.isConfigured()) {
      throw new BadRequestException("DataJud nao configurado: definir DATAJUD_APIKEY ou DATAJUD_API_KEY.");
    }
    const aliases = (payload.aliases && payload.aliases.length)
      ? payload.aliases
      : payload.alias
        ? [payload.alias]
        : [];
    if (!aliases.length) {
      throw new BadRequestException("Informe alias/aliases para ingest DataJud.");
    }
    const queryDsl = payload.query_dsl && typeof payload.query_dsl === "object"
      ? payload.query_dsl
      : {
        query: {
          match_all: {},
        },
      };
    const docs: JurisSourceDocument[] = [];
    for (const alias of aliases) {
      const rows = await this.datajud.searchDocuments({
        alias,
        queryDsl,
        maxPages: Math.max(1, Number(payload.max_pages || 10) || 10),
        pageSize: Math.min(200, Math.max(1, Number(payload.page_size || 50) || 50)),
        maxDocs: 5000,
      });
      docs.push(...rows);
    }
    return docs;
  }

  private async ingestFromCamara(payload: JurisIngestPayload): Promise<JurisSourceDocument[]> {
    const url = String(payload.camara_url || "").trim();
    if (!url) {
      throw new BadRequestException("Informe camara_url para ingestao da Camara.");
    }
    const rows = await this.camara.camaraGetAll(url);
    return this.camara.mapToDocs(rows, url);
  }

  private async ingestFromDomicilio(payload: JurisIngestPayload): Promise<JurisSourceDocument[]> {
    if (!this.domicilio.isConfigured()) {
      throw new BadRequestException("Domicilio Judicial nao configurado (DJE_* / CNJ_SSO_*).");
    }
    const onBehalfOf = String(payload.on_behalf_of || "").trim();
    if (!onBehalfOf) {
      throw new BadRequestException("Informe on_behalf_of (CPF) para rastreabilidade.");
    }
    const rows = await this.domicilio.listComunicacoes({
      onBehalfOf,
      page: 0,
      size: Math.min(100, Math.max(1, Number(payload.page_size || 25) || 25)),
      sort: "dataDisponibilizacao,desc",
      filtros: payload.domi_filtros,
    });
    return this.domicilio.mapToDocs(rows);
  }

  private async runIngestJob(jobId: string, payload: JurisIngestPayload): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;
    job.status = "running";
    job.started_at = nowIso();

    try {
      const source = String(payload.source || "manual");
      const license = checkLicenseGate(source);
      if (!license.allowed) throw new ForbiddenException(license.reason || "Fonte bloqueada por licenca.");

      let docs: JurisSourceDocument[] = [];
      if (source === "manual") {
        const rawDocs = Array.isArray(payload.docs) ? payload.docs : [];
        docs = rawDocs
          .map((doc) => this.normalizeManualDoc("manual", doc))
          .filter((doc): doc is JurisSourceDocument => Boolean(doc));
      } else if (source === "datajud") {
        docs = await this.ingestFromDatajud(payload);
      } else if (source === "camara") {
        docs = await this.ingestFromCamara(payload);
      } else if (source === "domicilio-judicial") {
        docs = await this.ingestFromDomicilio(payload);
      } else {
        throw new BadRequestException(`Fonte '${source}' nao especificada no conector atual (TODO).`);
      }

      job.stats.docs_received = docs.length;
      const indexResult = await this.withIndexWriteLock(() => {
        if (payload.rebuild) this.index.beginRebuild();
        try {
          const result = this.index.upsertDocuments(docs, { rebuild: Boolean(payload.rebuild) });
          if (payload.rebuild) this.index.commitRebuild();
          return result;
        } catch (err) {
          if (payload.rebuild) this.index.discardRebuild();
          throw err;
        }
      });

      job.stats.docs_indexed = indexResult.docs_indexed;
      job.stats.chunks_indexed = indexResult.chunks_indexed;
      job.stats.deduped_chunks = indexResult.deduped_chunks;
      job.status = "completed";
      job.finished_at = nowIso();
      if (source === "datajud") this.lastDatajudSyncAt = nowIso();
      this.schedulePersistSnapshot();
      this.metrics.increment("juris_ingest_success_total");
      await this.recordAudit("juris.ingest", jobId, {
        source,
        docs_received: job.stats.docs_received,
        docs_indexed: job.stats.docs_indexed,
        chunks_indexed: job.stats.chunks_indexed,
        rebuild: Boolean(payload.rebuild),
      });
    } catch (err) {
      job.status = "failed";
      job.finished_at = nowIso();
      job.error = safeErrorMessage(err);
      this.metrics.increment("juris_ingest_failure_total");
      await this.recordAudit("juris.ingest_failed", jobId, {
        source: payload.source || "manual",
        error: job.error,
      });
    }
  }

  async ingest(payload: JurisIngestPayload): Promise<{ ok: boolean; job_id: string; status_url: string; source: string }> {
    const source = String(payload.source || "manual");
    const license = checkLicenseGate(source);
    if (!license.allowed) {
      throw new ForbiddenException(license.reason || "Fonte bloqueada por license gate.");
    }

    const id = randomUUID();
    const job: JurisIngestJob = {
      id,
      source,
      status: "queued",
      created_at: nowIso(),
      stats: {
        docs_received: 0,
        docs_indexed: 0,
        chunks_indexed: 0,
        deduped_chunks: 0,
      },
    };
    this.jobs.set(id, job);
    setTimeout(() => {
      void this.runIngestJob(id, payload);
    }, 0);
    return {
      ok: true,
      job_id: id,
      status_url: `/api/juris/job/${id}`,
      source,
    };
  }

  getJob(id: string): JurisIngestJob {
    const job = this.jobs.get(id);
    if (!job) throw new NotFoundException("Job nao encontrado.");
    return job;
  }

  getHealth() {
    const jobs = Array.from(this.jobs.values());
    const running = jobs.filter((job) => job.status === "running").length;
    const queued = jobs.filter((job) => job.status === "queued").length;
    const failed = jobs.filter((job) => job.status === "failed").length;
    const completed = jobs.filter((job) => job.status === "completed").length;
    return {
      ok: true,
      module: "juris",
      index: this.index.stats(),
      jobs: {
        running,
        queued,
        failed,
        completed,
      },
      connectors: {
        datajud: this.datajud.isConfigured(),
        domicilio: this.domicilio.isConfigured(),
        openrouter: this.openrouter.isConfigured(),
      },
      auto_ingest: {
        on_empty: this.autoIngestOnEmpty,
        scheduled: this.autoIngestOnSchedule,
        bootstrap_cooldown_ms: this.autoBootstrapCooldownMs,
        cron: this.autoIngestCron,
        timezone: this.autoIngestTimezone,
        sources_configured: this.resolveAutoSyncSources(),
        datajud_aliases_configured: this.resolveAutoIngestAliases().length,
        camara_urls_configured: this.resolveCamaraUrls().length,
        domicilio_on_behalf_of_configured: Boolean(this.resolveDomicilioOnBehalfOf()),
        in_progress: Boolean(this.incrementalPromise),
        last_sync_at: this.lastSyncAt,
        last_sync_trigger: this.lastSyncTrigger,
        last_sync_status: this.lastSyncStatus,
        last_sync_results: this.lastSyncResults,
        last_datajud_sync_at: this.lastDatajudSyncAt,
      },
      persistence: {
        snapshot_path: this.storage.filePath,
        pending_write: Boolean(this.persistTimer),
      },
    };
  }

  getMetricsText(): string {
    const stats = this.index.stats();
    const base = this.metrics.toPrometheus();
    const extra = [
      `juris_index_docs ${stats.docs}`,
      `juris_index_chunks ${stats.chunks}`,
      `juris_index_avg_doc_len ${stats.avg_doc_len.toFixed(4)}`,
      `juris_index_rebuilding ${stats.rebuilding ? 1 : 0}`,
    ];
    return `${base}${extra.join("\n")}\n`;
  }
}
