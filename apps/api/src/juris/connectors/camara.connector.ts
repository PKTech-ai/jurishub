import { JurisCache } from "../juris.cache";
import { JurisMetrics } from "../juris.metrics";
import { retryWithBackoff, RetryableHttpError } from "../juris.retry";
import { JurisSourceDocument } from "../juris.types";
import { safeOneLine, sha256 } from "../juris.text";

interface CamaraResponse {
  dados?: Array<Record<string, unknown>>;
  links?: Array<{ rel?: string; href?: string }>;
}

export class CamaraConnector {
  constructor(
    private readonly metrics: JurisMetrics,
    private readonly cache: JurisCache,
  ) {}

  private async fetchPage(url: string): Promise<CamaraResponse> {
    const cacheKey = `camara:${url}`;
    const cached = await this.cache.get<CamaraResponse>(cacheKey);
    if (cached) return cached;
    const start = Date.now();
    const data = await retryWithBackoff(async () => {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
      });
      if (res.status === 429 || (res.status >= 500 && res.status <= 599)) {
        this.metrics.incrementLabeled("juris_http_errors_total", {
          source: "camara",
          code: String(res.status),
        });
        throw new RetryableHttpError(`Camara HTTP ${res.status}`, res.status, "camara");
      }
      if (!res.ok) {
        this.metrics.incrementLabeled("juris_http_errors_total", {
          source: "camara",
          code: String(res.status),
        });
        throw new Error(`Camara HTTP ${res.status}`);
      }
      return (await res.json()) as CamaraResponse;
    }, { retries: 3, minDelayMs: 200, maxDelayMs: 2500 });
    this.metrics.observe("camara_request_ms", Date.now() - start);
    await this.cache.set(cacheKey, data, 120);
    return data;
  }

  // Paginated crawler based on links.next contract.
  async camaraGetAll(url: string): Promise<Array<Record<string, unknown>>> {
    const out: Array<Record<string, unknown>> = [];
    let nextUrl: string | null = url;
    while (nextUrl) {
      const data = await this.fetchPage(nextUrl);
      out.push(...(data.dados || []));
      nextUrl = (data.links || []).find((link) => link.rel === "next")?.href || null;
    }
    return out;
  }

  mapToDocs(rows: Array<Record<string, unknown>>, sourceUrl: string): JurisSourceDocument[] {
    return rows.map((row) => {
      const rawId = row.id !== undefined ? String(row.id) : sha256(JSON.stringify(row));
      const title = safeOneLine(
        String(row.ementa || row.titulo || row.descricaoTipo || row.sigla || `Camara ${rawId}`),
        180,
      );
      const body = [
        row.ementa ? `Ementa: ${row.ementa}` : "",
        row.descricaoTipo ? `Tipo: ${row.descricaoTipo}` : "",
        row.url ? `URL: ${row.url}` : "",
      ].filter(Boolean).join("\n");
      return {
        source_id: "camara",
        source_url: sourceUrl,
        doc_id: rawId,
        title,
        tribunal: "Camara dos Deputados",
        classe: String(row.descricaoTipo || ""),
        assunto: String(row.ementa || ""),
        orgao: String(row.sigla || ""),
        data: String(row.data || row.dataHora || ""),
        version: 1,
        text: body,
        metadata: row,
      };
    });
  }
}
