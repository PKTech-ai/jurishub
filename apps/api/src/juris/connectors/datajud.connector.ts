import { CircuitBreaker } from "../juris.circuit-breaker";
import { JurisCache } from "../juris.cache";
import { JurisMetrics } from "../juris.metrics";
import { MinuteRateLimiter } from "../juris.rate-limit";
import { RetryableHttpError, retryWithBackoff } from "../juris.retry";
import { JurisSourceDocument } from "../juris.types";
import { normalizeCnj, safeOneLine, sha256 } from "../juris.text";

interface DatajudHit {
  _id?: string;
  _source?: Record<string, unknown>;
  sort?: unknown[];
}

interface DatajudSearchResponse {
  hits?: {
    hits?: DatajudHit[];
  };
}

function safeName(value: unknown): string {
  if (!value) return "";
  if (Array.isArray(value)) return value.slice(0, 2).map((part) => String(part)).join(", ");
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return String(obj.nome || obj.descricao || obj.value || "");
  }
  return String(value);
}

function pickString(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = obj[key];
    if (value === null || value === undefined) continue;
    const asString = typeof value === "string" ? value : safeName(value);
    if (asString.trim()) return asString.trim();
  }
  return "";
}

function toSectionText(source: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = source[key];
    if (!value) continue;
    if (typeof value === "string" && value.trim()) return value.trim();
    if (Array.isArray(value)) {
      const joined = value
        .map((item) => safeName(item))
        .filter(Boolean)
        .join("\n");
      if (joined.trim()) return joined.trim();
    }
  }
  return "";
}

export class DatajudConnector {
  private readonly baseUrl = String(process.env.DATAJUD_BASE_URL || "https://api-publica.datajud.cnj.jus.br").trim();
  private readonly headerName = String(process.env.DATAJUD_HEADER || "Authorization").trim();
  private readonly apiKey = String(process.env.DATAJUD_APIKEY || process.env.DATAJUD_API_KEY || "").trim();
  private readonly timeoutMs = Number(process.env.DATAJUD_TIMEOUT || 30_000) || 30_000;
  private readonly sortField = String(process.env.DATAJUD_SORT_FIELD || "dataHoraUltimaAtualizacao").trim();
  private readonly tieBreakerField = String(process.env.DATAJUD_TIEBREAKER_FIELD || "_id").trim();
  private readonly maxPerMinute = Math.min(
    120,
    Math.max(1, Number(process.env.JURIS_DATAJUD_RPM || 120) || 120),
  );
  private readonly rateLimiter = new MinuteRateLimiter(this.maxPerMinute);
  private readonly breaker: CircuitBreaker;
  private allowIdTieBreaker = true;

  constructor(
    private readonly metrics: JurisMetrics,
    private readonly cache: JurisCache,
  ) {
    this.breaker = new CircuitBreaker("datajud", 5, 20_000, () => {
      this.metrics.increment("juris_circuit_breaker_trips_total");
      this.metrics.incrementLabeled("juris_circuit_breaker_trips_by_source_total", { source: "datajud" });
    });
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  private authHeaderValue(): string {
    if (this.apiKey.toLowerCase().startsWith("apikey")) return this.apiKey;
    return `APIKey ${this.apiKey}`;
  }

  private sortClause(): Array<Record<string, unknown>> {
    const base: Array<Record<string, unknown>> = [
      {
        [this.sortField]: {
          order: "desc",
          missing: "_last",
          unmapped_type: "date",
        },
      },
    ];
    if (this.tieBreakerField === "_id") {
      if (this.allowIdTieBreaker) base.push({ _id: "desc" });
      return base;
    }
    if (this.tieBreakerField) base.push({ [this.tieBreakerField]: "desc" });
    return base;
  }

  private isIdSortDisallowedError(err: unknown): boolean {
    const message = String((err as { message?: string })?.message || "").toLowerCase();
    return message.includes("_id field is disallowed") || message.includes("indices.id_field_data.enabled");
  }

  private async postSearch(alias: string, body: Record<string, unknown>): Promise<DatajudSearchResponse> {
    if (!this.apiKey) {
      throw new Error("DATAJUD_APIKEY/ DATAJUD_API_KEY nao configurado");
    }
    const url = `${this.baseUrl.replace(/\/$/, "")}/${alias}/_search`;
    const cacheKey = `datajud:${alias}:${sha256(JSON.stringify(body))}`;
    const cached = await this.cache.get<DatajudSearchResponse>(cacheKey);
    if (cached) return cached;

    const started = Date.now();
    const data = await retryWithBackoff(async () => {
      await this.rateLimiter.acquire();
      return this.breaker.execute(async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeoutMs);
        try {
          const res = await fetch(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              [this.headerName]: this.authHeaderValue(),
            },
            body: JSON.stringify(body),
            signal: controller.signal,
          });
          if (res.status === 429 || (res.status >= 500 && res.status <= 599)) {
            this.metrics.incrementLabeled("juris_http_errors_total", {
              source: "datajud",
              code: String(res.status),
            });
            throw new RetryableHttpError(`DataJud HTTP ${res.status}`, res.status, "datajud");
          }
          if (!res.ok) {
            this.metrics.incrementLabeled("juris_http_errors_total", {
              source: "datajud",
              code: String(res.status),
            });
            const text = await res.text();
            throw new Error(`DataJud HTTP ${res.status}: ${safeOneLine(text, 220)}`);
          }
          const json = (await res.json()) as DatajudSearchResponse;
          return json;
        } finally {
          clearTimeout(timer);
        }
      });
    }, { retries: 3, minDelayMs: 250, maxDelayMs: 3000 });

    this.metrics.observe("datajud_request_ms", Date.now() - started);
    await this.cache.set(cacheKey, data, 60);
    return data;
  }

  async *iterSearch(alias: string, queryDsl: Record<string, unknown>, maxPages = 20, pageSize = 50): AsyncGenerator<DatajudHit> {
    let searchAfter: unknown[] | null = null;
    for (let page = 0; page < maxPages; page += 1) {
      let data: DatajudSearchResponse | null = null;
      let retriedWithoutId = false;
      while (!data) {
        const sort = this.sortClause();
        const body: Record<string, unknown> = {
          ...queryDsl,
          size: pageSize,
          sort,
        };
        if (searchAfter && searchAfter.length === sort.length) {
          body.search_after = searchAfter;
        }
        try {
          data = await this.postSearch(alias, body);
        } catch (err) {
          if (!retriedWithoutId && this.allowIdTieBreaker && this.tieBreakerField === "_id" && this.isIdSortDisallowedError(err)) {
            this.allowIdTieBreaker = false;
            retriedWithoutId = true;
            searchAfter = null;
            this.metrics.increment("juris_datajud_sort_fallback_total");
            continue;
          }
          throw err;
        }
      }
      const hits = data.hits?.hits || [];
      if (!hits.length) break;
      for (const hit of hits) yield hit;
      searchAfter = hits[hits.length - 1]?.sort || null;
      if (!searchAfter) break;
    }
  }

  private mapHit(alias: string, hit: DatajudHit): JurisSourceDocument {
    const source = hit._source || {};
    const docId = String(hit._id || pickString(source, ["id", "numeroProcesso", "numeroProcessoCNJ"]) || sha256(JSON.stringify(source)));
    const numeroProcesso = pickString(source, ["numeroProcesso", "numeroProcessoCNJ"]);
    const cnj = normalizeCnj(numeroProcesso);
    const tribunal = pickString(source, ["tribunal", "siglaTribunal", "orgaoJulgadorNome"]);
    const classe = pickString(source, ["classe", "classeProcessual"]);
    const assunto = pickString(source, ["assunto", "assuntos"]);
    const orgao = pickString(source, ["orgaoJulgador", "orgaoJulgadorNome"]);
    const data = pickString(source, ["dataHoraUltimaAtualizacao", "dataAjuizamento", "dataDistribuicao"]);
    const ementa = toSectionText(source, ["ementa", "resumo", "textoEmenta"]);
    const relatorio = toSectionText(source, ["relatorio", "textoRelatorio"]);
    const fundamentos = toSectionText(source, ["fundamentacao", "fundamentos", "textoFundamentacao"]);
    const dispositivo = toSectionText(source, ["dispositivo", "textoDispositivo"]);
    const fallbackText = [
      `Numero processo: ${cnj?.formatted || numeroProcesso || "-"}`,
      `Classe: ${classe || "-"}`,
      `Assunto: ${assunto || "-"}`,
      `Orgao julgador: ${orgao || "-"}`,
    ].join("\n");

    return {
      source_id: `datajud:${alias}`,
      source_url: `${this.baseUrl.replace(/\/$/, "")}/${alias}/_search`,
      doc_id: docId,
      title: safeOneLine(pickString(source, ["titulo", "numeroProcesso", "numeroProcessoCNJ"]) || `DataJud ${alias} ${docId}`, 180),
      tribunal,
      classe,
      assunto,
      orgao,
      data,
      version: 1,
      ementa,
      relatorio,
      fundamentos,
      dispositivo,
      text: [ementa, relatorio, fundamentos, dispositivo, fallbackText].filter(Boolean).join("\n\n"),
      metadata: {
        alias,
        numero_processo: cnj?.formatted || numeroProcesso || "",
      },
    };
  }

  async searchDocuments(params: {
    alias: string;
    queryDsl: Record<string, unknown>;
    maxPages?: number;
    pageSize?: number;
    maxDocs?: number;
  }): Promise<JurisSourceDocument[]> {
    const maxPages = Math.max(1, params.maxPages || 10);
    const pageSize = Math.min(200, Math.max(1, params.pageSize || 50));
    const maxDocs = Math.max(1, params.maxDocs || 1000);
    const docs: JurisSourceDocument[] = [];
    for await (const hit of this.iterSearch(params.alias, params.queryDsl, maxPages, pageSize)) {
      docs.push(this.mapHit(params.alias, hit));
      if (docs.length >= maxDocs) break;
    }
    return docs;
  }
}
