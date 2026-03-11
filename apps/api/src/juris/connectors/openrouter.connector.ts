import { JurisMetrics } from "../juris.metrics";
import { retryWithBackoff, RetryableHttpError } from "../juris.retry";
import { JurisCitation, JurisRankedChunk } from "../juris.types";
import { safeOneLine } from "../juris.text";

interface OrMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface JuliaAssistResult {
  query: string;
  termos: string[];
  tribunal: string[];
  classe: string[];
  assunto: string[];
  orgao: string[];
  note: string;
}

function stripFence(text: string): string {
  let raw = String(text || "").trim();
  if (raw.startsWith("```")) {
    raw = raw.replace(/^```[a-zA-Z0-9]*\s*/, "");
    raw = raw.replace(/```$/, "");
  }
  return raw.trim();
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  const raw = stripFence(text);
  const match = raw.match(/\{[\s\S]*\}/);
  const jsonText = match ? match[0] : raw;
  try {
    return JSON.parse(jsonText) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .slice(0, 12);
}

export class OpenRouterConnector {
  private readonly key = String(process.env.OPENROUTER_API_KEY || "").trim();
  private readonly model = String(process.env.JURIS_OPENROUTER_MODEL || process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini").trim();
  private readonly baseUrl = String(process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1").trim();
  private readonly timeoutMs = Math.max(10_000, Number(process.env.JURIS_OPENROUTER_TIMEOUT_MS || 60_000) || 60_000);

  constructor(private readonly metrics: JurisMetrics) {}

  isConfigured(): boolean {
    return Boolean(this.key && this.model);
  }

  private async chat(messages: OrMessage[], temperature = 0.2): Promise<string> {
    if (!this.key) throw new Error("OPENROUTER_API_KEY nao configurado");
    const started = Date.now();
    const url = `${this.baseUrl.replace(/\/$/, "")}/chat/completions`;
    const content = await retryWithBackoff(async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: this.model,
            temperature,
            messages,
          }),
          signal: controller.signal,
        });
        if (res.status === 429 || (res.status >= 500 && res.status <= 599)) {
          this.metrics.incrementLabeled("juris_http_errors_total", {
            source: "openrouter",
            code: String(res.status),
          });
          throw new RetryableHttpError(`OpenRouter HTTP ${res.status}`, res.status, "openrouter");
        }
        if (!res.ok) {
          const body = await res.text();
          throw new Error(`OpenRouter HTTP ${res.status}: ${safeOneLine(body, 180)}`);
        }
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        return String(json.choices?.[0]?.message?.content || "").trim();
      } finally {
        clearTimeout(timer);
      }
    }, { retries: 2, minDelayMs: 350, maxDelayMs: 2800 });
    this.metrics.observe("openrouter_request_ms", Date.now() - started);
    return content;
  }

  async rerank(query: string, candidates: JurisRankedChunk[]): Promise<Map<string, { score: number; reason: string }>> {
    if (!this.isConfigured()) return new Map();
    const compact = candidates.slice(0, 30).map((item) => ({
      chunk_id: item.chunk_id,
      trecho: item.trecho.slice(0, 420),
      bm25: Number(item.bm25_score.toFixed(4)),
      emb: Number(item.embedding_score.toFixed(4)),
      rrf: Number(item.rrf_score.toFixed(6)),
    }));

    const prompt = [
      "Voce e a JULIA (Juridico e Legal IA), auxiliar de jurisprudencia e reranker juridico.",
      "Classifique os chunks por relevancia contextual para a consulta.",
      "Retorne APENAS JSON: {\"scores\":[{\"chunk_id\":\"...\",\"score\":0-1,\"reason\":\"...\"}]}",
      "Nao invente ids; use somente os chunk_id fornecidos.",
      `Consulta: ${query}`,
      `Chunks: ${JSON.stringify(compact)}`,
    ].join("\n");

    const content = await this.chat(
      [
        { role: "system", content: "Retorne apenas JSON valido." },
        { role: "user", content: prompt },
      ],
      0.1,
    );
    const parsed = parseJsonObject(content);
    const scores = Array.isArray(parsed?.scores) ? parsed?.scores : [];
    const out = new Map<string, { score: number; reason: string }>();
    scores.forEach((item) => {
      if (!item || typeof item !== "object") return;
      const row = item as Record<string, unknown>;
      const chunkId = String(row.chunk_id || "").trim();
      const scoreRaw = Number(row.score);
      const score = Number.isFinite(scoreRaw) ? Math.min(1, Math.max(0, scoreRaw)) : 0;
      const reason = safeOneLine(row.reason || "Relevancia contextual", 180);
      if (!chunkId) return;
      out.set(chunkId, { score, reason });
    });
    return out;
  }

  async assistSearch(params: {
    caseDescription: string;
    userQuery?: string;
  }): Promise<JuliaAssistResult | null> {
    if (!this.isConfigured()) return null;
    const prompt = [
      "Voce e a JULIA (Juridico e Legal IA), auxiliar de pesquisa de jurisprudencia.",
      "Transforme a descricao do caso em consulta objetiva para retrieval juridico.",
      "Retorne APENAS JSON valido no formato:",
      "{\"query\":\"...\",\"termos\":[\"...\"],\"tribunal\":[\"...\"],\"classe\":[\"...\"],\"assunto\":[\"...\"],\"orgao\":[\"...\"],\"note\":\"...\"}",
      "Regras:",
      "1) Nao inventar fatos ou precedentes.",
      "2) Nao incluir orientacao juridica; apenas transformar consulta.",
      "3) Use termos tecnicos uteis para busca.",
      `Descricao do processo: ${params.caseDescription}`,
      params.userQuery ? `Consulta digitada pelo usuario: ${params.userQuery}` : "",
    ].filter(Boolean).join("\n");

    const content = await this.chat(
      [
        { role: "system", content: "Retorne somente JSON valido." },
        { role: "user", content: prompt },
      ],
      0.2,
    );

    const parsed = parseJsonObject(content);
    if (!parsed) return null;

    const query = safeOneLine(parsed.query || "", 220);
    const termos = toStringArray(parsed.termos);
    const tribunal = toStringArray(parsed.tribunal);
    const classe = toStringArray(parsed.classe);
    const assunto = toStringArray(parsed.assunto);
    const orgao = toStringArray(parsed.orgao);
    const note = safeOneLine(parsed.note || "Consulta refinada pela JULIA.", 240);

    if (!query && !termos.length) return null;
    return {
      query,
      termos,
      tribunal,
      classe,
      assunto,
      orgao,
      note,
    };
  }

  async generateAnswer(params: {
    query: string;
    hits: JurisRankedChunk[];
    citations: JurisCitation[];
  }): Promise<{ answer: string; citation_chunk_ids: string[] } | null> {
    if (!this.isConfigured()) return null;
    const compactHits = params.hits.slice(0, 8).map((item) => ({
      chunk_id: item.chunk_id,
      source_id: item.source_id,
      doc_id: item.doc_id,
      trecho: item.trecho.slice(0, 520),
      why_relevant: item.why_relevant,
    }));

    const prompt = [
      "Voce e a JULIA (Juridico e Legal IA), auxiliar de jurisprudencia do JurisHUB.",
      "Responda somente com JSON valido.",
      "Formato: {\"answer\":\"...\",\"citation_chunk_ids\":[\"id1\",\"id2\"]}",
      "Regras obrigatorias:",
      "1) Nunca dar aconselhamento juridico; resposta apenas informativa.",
      "2) Use apenas os chunks fornecidos como evidencia.",
      "3) citation_chunk_ids deve conter somente ids existentes.",
      `Consulta: ${params.query}`,
      `Chunks: ${JSON.stringify(compactHits)}`,
      `Citations disponiveis: ${JSON.stringify(params.citations.map((c) => c.chunk_id))}`,
    ].join("\n");

    const content = await this.chat(
      [
        { role: "system", content: "Voce e a JULIA (Juridico e Legal IA), assistente de pesquisa juridica com foco em evidencias." },
        { role: "user", content: prompt },
      ],
      0.2,
    );
    const parsed = parseJsonObject(content);
    if (!parsed) return null;
    const answer = safeOneLine(parsed.answer || "", 1800);
    const chunkIds = Array.isArray(parsed.citation_chunk_ids)
      ? parsed.citation_chunk_ids.map((item) => String(item)).filter(Boolean)
      : [];
    if (!answer || !chunkIds.length) return null;
    return {
      answer,
      citation_chunk_ids: chunkIds,
    };
  }
}
