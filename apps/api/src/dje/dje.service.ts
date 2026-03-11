import { Injectable } from "@nestjs/common";

export type DjeEntry = {
  source: string;
  date?: string;
  title?: string;
  summary?: string;
  url?: string;
};

@Injectable()
export class DjeService {
  private readonly tjamEndpoint = String(process.env.DJE_TJAM_ENDPOINT || "").trim();
  private readonly tjamQueryParam = String(process.env.DJE_TJAM_QUERY_PARAM || "q").trim();
  private readonly tjamTimeoutMs = Number(process.env.DJE_TJAM_TIMEOUT || 15000) || 15000;

  private async fetchJson(url: string, timeoutMs: number) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      const text = await res.text();
      let data: unknown = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = text;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${text}`);
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  async searchAmazonasByCnj(cnjDigits: string, cnjFormatted: string): Promise<DjeEntry[]> {
    if (!this.tjamEndpoint) return [];
    const query = encodeURIComponent(cnjFormatted || cnjDigits);
    const sep = this.tjamEndpoint.includes("?") ? "&" : "?";
    const url = `${this.tjamEndpoint}${sep}${this.tjamQueryParam}=${query}`;
    const data = (await this.fetchJson(url, this.tjamTimeoutMs)) as Record<string, unknown>;

    const items = (data.items || data.results || data.data) as unknown;
    if (!Array.isArray(items)) return [];

    return items.slice(0, 20).map((item) => {
      const row = item as Record<string, unknown>;
      return {
        source: "DJE TJAM",
        date: String(row.date || row.data || row.published_at || row.publicationDate || ""),
        title: String(row.title || row.titulo || row.assunto || ""),
        summary: String(row.summary || row.resumo || row.texto || row.descricao || ""),
        url: row.url ? String(row.url) : undefined,
      };
    });
  }
}
