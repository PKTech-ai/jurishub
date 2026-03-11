import { JurisCache } from "../juris.cache";
import { JurisMetrics } from "../juris.metrics";
import { retryWithBackoff, RetryableHttpError } from "../juris.retry";
import { JurisSourceDocument } from "../juris.types";
import { safeOneLine } from "../juris.text";

interface DjeComunicacao {
  id?: string | number;
  assunto?: string;
  texto?: string;
  dataDisponibilizacao?: string;
  orgao?: string;
  [key: string]: unknown;
}

export class DomicilioConnector {
  private readonly tokenUrl = String(process.env.CNJ_SSO_TOKEN_URL || "").trim();
  private readonly clientId = String(process.env.DJE_CLIENT_ID || "").trim();
  private readonly clientSecret = String(process.env.DJE_CLIENT_SECRET || "").trim();
  private readonly apiBase = String(process.env.DJE_API_BASE_URL || "").trim();

  constructor(
    private readonly metrics: JurisMetrics,
    private readonly cache: JurisCache,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.tokenUrl && this.clientId && this.clientSecret && this.apiBase);
  }

  async getToken(): Promise<string> {
    const cacheKey = "domicilio:oauth-token";
    const cached = await this.cache.get<{ token: string }>(cacheKey);
    if (cached?.token) return cached.token;

    const start = Date.now();
    const body = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: this.clientId,
      client_secret: this.clientSecret,
    });
    const token = await retryWithBackoff(async () => {
      const res = await fetch(this.tokenUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      });
      if (res.status === 429 || (res.status >= 500 && res.status <= 599)) {
        this.metrics.incrementLabeled("juris_http_errors_total", {
          source: "domicilio",
          code: String(res.status),
        });
        throw new RetryableHttpError(`Domicilio token HTTP ${res.status}`, res.status, "domicilio");
      }
      if (!res.ok) throw new Error(`Token Domicilio HTTP ${res.status}`);
      const json = (await res.json()) as { access_token?: string; expires_in?: number };
      const accessToken = String(json.access_token || "").trim();
      if (!accessToken) throw new Error("Token Domicilio vazio");
      const ttl = Math.max(60, Number(json.expires_in || 300) - 30);
      await this.cache.set(cacheKey, { token: accessToken }, ttl);
      return accessToken;
    }, { retries: 3, minDelayMs: 200, maxDelayMs: 2000 });
    this.metrics.observe("domicilio_token_ms", Date.now() - start);
    return token;
  }

  async listComunicacoes(params: {
    onBehalfOf: string;
    page?: number;
    size?: number;
    sort?: string;
    filtros?: Record<string, unknown>;
  }): Promise<DjeComunicacao[]> {
    const page = Math.max(0, Number(params.page || 0) || 0);
    const size = Math.min(100, Math.max(1, Number(params.size || 25) || 25));
    const sort = String(params.sort || "dataDisponibilizacao,desc");
    const filtros = params.filtros || {};
    const token = await this.getToken();

    const url = new URL(`${this.apiBase.replace(/\/$/, "")}/comunicacoes`);
    url.searchParams.set("page", String(page));
    url.searchParams.set("size", String(size));
    url.searchParams.set("sort", sort);
    Object.entries(filtros).forEach(([key, value]) => {
      if (value === null || value === undefined || value === "") return;
      url.searchParams.set(key, String(value));
    });

    const start = Date.now();
    const rows = await retryWithBackoff(async () => {
      const res = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${token}`,
          "On-behalf-Of": params.onBehalfOf,
          Accept: "application/json",
        },
      });
      if (res.status === 429 || (res.status >= 500 && res.status <= 599)) {
        this.metrics.incrementLabeled("juris_http_errors_total", {
          source: "domicilio",
          code: String(res.status),
        });
        throw new RetryableHttpError(`Domicilio comunicacoes HTTP ${res.status}`, res.status, "domicilio");
      }
      if (!res.ok) throw new Error(`Domicilio comunicacoes HTTP ${res.status}`);
      const json = (await res.json()) as {
        content?: DjeComunicacao[];
        dados?: DjeComunicacao[];
      };
      return json.content || json.dados || [];
    }, { retries: 3, minDelayMs: 200, maxDelayMs: 2500 });
    this.metrics.observe("domicilio_comunicacoes_ms", Date.now() - start);
    return rows;
  }

  mapToDocs(rows: DjeComunicacao[]): JurisSourceDocument[] {
    return rows.map((row) => {
      const docId = row.id !== undefined ? String(row.id) : safeOneLine(JSON.stringify(row), 80);
      const assunto = String(row.assunto || "");
      const texto = String(row.texto || "");
      return {
        source_id: "domicilio-judicial",
        source_url: `${this.apiBase.replace(/\/$/, "")}/comunicacoes`,
        doc_id: docId,
        title: safeOneLine(assunto || `Comunicacao ${docId}`, 180),
        tribunal: "Domicilio Judicial Eletronico",
        classe: "comunicacao",
        assunto,
        orgao: String(row.orgao || ""),
        data: String(row.dataDisponibilizacao || ""),
        text: texto || JSON.stringify(row),
        metadata: row as Record<string, unknown>,
      };
    });
  }
}
