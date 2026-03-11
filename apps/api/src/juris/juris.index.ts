import { buildChunks } from "./juris.chunking";
import { JurisChunkRecord, JurisRankedChunk, JurisSearchFilters, JurisSourceDocument } from "./juris.types";
import { cosine, frequency, hashEmbedding, normalizeText, parseDateEpoch, tokenize } from "./juris.text";

interface IndexState {
  chunks: Map<string, JurisChunkRecord>;
  docToChunks: Map<string, Set<string>>;
  docFreq: Map<string, number>;
  avgDocLen: number;
}

export interface JurisIndexSnapshot {
  version: number;
  created_at: string;
  chunks: JurisChunkRecord[];
  meta?: Record<string, unknown>;
}

function createIndexState(): IndexState {
  return {
    chunks: new Map<string, JurisChunkRecord>(),
    docToChunks: new Map<string, Set<string>>(),
    docFreq: new Map<string, number>(),
    avgDocLen: 1,
  };
}

function makeDocKey(sourceId: string, docId: string): string {
  return `${sourceId}::${docId}`;
}

function makeChunkKey(chunk: JurisChunkRecord): string {
  return `${chunk.source_id}::${chunk.doc_id}::${chunk.chunk_id}`;
}

function arrIncludesNormalized(haystack: string, needles: string[]): boolean {
  if (!needles.length) return true;
  const base = normalizeText(haystack);
  return needles.some((needle) => base.includes(normalizeText(needle)));
}

function normalizeFilterArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === "string") {
    return value.split(/[;,]/g).map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

function toFilters(raw: JurisSearchFilters | Record<string, unknown> | undefined): JurisSearchFilters {
  if (!raw) return {};
  return {
    tribunal: normalizeFilterArray(raw.tribunal),
    classe: normalizeFilterArray(raw.classe),
    assunto: normalizeFilterArray(raw.assunto),
    orgao: normalizeFilterArray(raw.orgao),
    termos: normalizeFilterArray(raw.termos),
    source_ids: normalizeFilterArray(raw.source_ids),
    data_inicio: raw.data_inicio ? String(raw.data_inicio) : undefined,
    data_fim: raw.data_fim ? String(raw.data_fim) : undefined,
  };
}

function toNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeTokenFreq(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([key, value]) => {
    const token = String(key || "").trim();
    const count = Number(value);
    if (!token || !Number.isFinite(count) || count <= 0) return;
    out[token] = Math.floor(count);
  });
  return out;
}

function normalizeChunkRecord(raw: unknown): JurisChunkRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<JurisChunkRecord>;
  const sourceId = String(row.source_id || "").trim();
  const docId = String(row.doc_id || "").trim();
  const chunkId = String(row.chunk_id || "").trim();
  const trecho = String(row.trecho || "").trim();
  if (!sourceId || !docId || !chunkId || !trecho) return null;

  const tokens = Array.isArray(row.tokens)
    ? row.tokens.map((token) => String(token).trim()).filter(Boolean)
    : tokenize(trecho);
  const tokenFreq = normalizeTokenFreq(row.token_freq);
  const fixedFreq = Object.keys(tokenFreq).length ? tokenFreq : frequency(tokens);
  const rawEmbedding = Array.isArray(row.embedding)
    ? row.embedding.map((item) => Number(item)).filter((item) => Number.isFinite(item))
    : [];
  const embedding = rawEmbedding.length ? rawEmbedding : hashEmbedding(trecho);

  const paginaRaw = row.pagina;
  const pagina = paginaRaw === null || paginaRaw === undefined
    ? null
    : (Number.isFinite(Number(paginaRaw)) ? Math.floor(Number(paginaRaw)) : null);

  const offsets = row.offsets && typeof row.offsets === "object" && !Array.isArray(row.offsets)
    ? row.offsets
    : { start: 0, end: trecho.length };
  const offsetStart = Math.max(0, Math.floor(toNumber(offsets.start, 0)));
  const offsetEnd = Math.max(offsetStart, Math.floor(toNumber(offsets.end, offsetStart + trecho.length)));

  return {
    source_id: sourceId,
    source_url: row.source_url ? String(row.source_url) : undefined,
    doc_id: docId,
    title: String(row.title || docId),
    section: String(row.section || "texto"),
    chunk_id: chunkId,
    chunk_hash: String(row.chunk_hash || ""),
    pagina,
    offsets: {
      start: offsetStart,
      end: offsetEnd,
    },
    trecho,
    tribunal: String(row.tribunal || ""),
    classe: String(row.classe || ""),
    assunto: String(row.assunto || ""),
    orgao: String(row.orgao || ""),
    data: String(row.data || ""),
    version: Math.max(1, Math.floor(toNumber(row.version, 1))),
    metadata: row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? row.metadata as Record<string, unknown>
      : {},
    tokens,
    token_freq: fixedFreq,
    token_len: Math.max(tokens.length, Math.floor(toNumber(row.token_len, tokens.length))),
    embedding,
  };
}

export class JurisIndex {
  private active = createIndexState();
  private staging: IndexState | null = null;

  beginRebuild(): void {
    this.staging = createIndexState();
  }

  commitRebuild(): void {
    if (this.staging) {
      this.recomputeStats(this.staging);
      this.active = this.staging;
      this.staging = null;
    }
  }

  discardRebuild(): void {
    this.staging = null;
  }

  private targetState(rebuild = false): IndexState {
    if (rebuild) {
      if (!this.staging) this.staging = createIndexState();
      return this.staging;
    }
    return this.active;
  }

  private removeDoc(state: IndexState, sourceId: string, docId: string): void {
    const docKey = makeDocKey(sourceId, docId);
    const keys = state.docToChunks.get(docKey);
    if (!keys) return;
    keys.forEach((chunkKey) => state.chunks.delete(chunkKey));
    state.docToChunks.delete(docKey);
  }

  private recomputeStats(state: IndexState): void {
    const docFreq = new Map<string, number>();
    let totalLen = 0;
    let docCount = 0;

    for (const chunk of state.chunks.values()) {
      totalLen += chunk.token_len;
      docCount += 1;
      const seen = new Set<string>();
      chunk.tokens.forEach((term) => {
        if (seen.has(term)) return;
        seen.add(term);
        docFreq.set(term, (docFreq.get(term) || 0) + 1);
      });
    }

    state.docFreq = docFreq;
    state.avgDocLen = docCount ? totalLen / docCount : 1;
  }

  upsertDocuments(
    docs: JurisSourceDocument[],
    opts: { rebuild?: boolean } = {},
  ): { docs_indexed: number; chunks_indexed: number; deduped_chunks: number } {
    const state = this.targetState(Boolean(opts.rebuild));
    let docsIndexed = 0;
    let chunksIndexed = 0;
    let deduped = 0;

    docs.forEach((doc) => {
      const sourceId = String(doc.source_id || "").trim();
      const docId = String(doc.doc_id || "").trim();
      if (!sourceId || !docId) return;

      this.removeDoc(state, sourceId, docId);
      const chunks = buildChunks(doc);
      const docKey = makeDocKey(sourceId, docId);
      const chunkKeys = new Set<string>();
      const chunkDedupByHash = new Set<string>();

      chunks.forEach((chunk) => {
        const dedupKey = `${chunk.source_id}::${chunk.doc_id}::${chunk.chunk_hash}`;
        if (chunkDedupByHash.has(dedupKey)) {
          deduped += 1;
          return;
        }
        chunkDedupByHash.add(dedupKey);
        const chunkKey = makeChunkKey(chunk);
        state.chunks.set(chunkKey, chunk);
        chunkKeys.add(chunkKey);
        chunksIndexed += 1;
      });
      state.docToChunks.set(docKey, chunkKeys);
      docsIndexed += 1;
    });

    this.recomputeStats(state);
    return {
      docs_indexed: docsIndexed,
      chunks_indexed: chunksIndexed,
      deduped_chunks: deduped,
    };
  }

  getChunk(sourceId: string, docId: string, chunkId: string): JurisChunkRecord | null {
    const key = `${sourceId}::${docId}::${chunkId}`;
    return this.active.chunks.get(key) || null;
  }

  stats(): { docs: number; chunks: number; avg_doc_len: number; rebuilding: boolean } {
    return {
      docs: this.active.docToChunks.size,
      chunks: this.active.chunks.size,
      avg_doc_len: this.active.avgDocLen,
      rebuilding: Boolean(this.staging),
    };
  }

  isEmpty(): boolean {
    return this.active.chunks.size === 0;
  }

  exportSnapshot(meta?: Record<string, unknown>): JurisIndexSnapshot {
    const payload: JurisIndexSnapshot = {
      version: 1,
      created_at: new Date().toISOString(),
      chunks: Array.from(this.active.chunks.values()),
    };
    if (meta && Object.keys(meta).length) payload.meta = meta;
    return payload;
  }

  importSnapshot(snapshot: Partial<JurisIndexSnapshot> | null | undefined): {
    docs_loaded: number;
    chunks_loaded: number;
  } {
    const next = createIndexState();
    const rows = Array.isArray(snapshot?.chunks) ? snapshot?.chunks : [];

    rows.forEach((raw) => {
      const chunk = normalizeChunkRecord(raw);
      if (!chunk) return;
      const chunkKey = makeChunkKey(chunk);
      next.chunks.set(chunkKey, chunk);
      const docKey = makeDocKey(chunk.source_id, chunk.doc_id);
      if (!next.docToChunks.has(docKey)) next.docToChunks.set(docKey, new Set<string>());
      next.docToChunks.get(docKey)?.add(chunkKey);
    });

    this.recomputeStats(next);
    this.active = next;
    this.staging = null;

    return {
      docs_loaded: this.active.docToChunks.size,
      chunks_loaded: this.active.chunks.size,
    };
  }

  private filterChunks(filtersRaw?: JurisSearchFilters | Record<string, unknown>): JurisChunkRecord[] {
    const filters = toFilters(filtersRaw);
    const fromEpoch = parseDateEpoch(filters.data_inicio);
    const toEpoch = parseDateEpoch(filters.data_fim);
    const termos = (filters.termos || []).map((term) => normalizeText(term)).filter(Boolean);
    const out: JurisChunkRecord[] = [];

    for (const chunk of this.active.chunks.values()) {
      if (filters.source_ids?.length && !arrIncludesNormalized(chunk.source_id, filters.source_ids)) continue;
      if (filters.tribunal?.length && !arrIncludesNormalized(chunk.tribunal, filters.tribunal)) continue;
      if (filters.classe?.length && !arrIncludesNormalized(chunk.classe, filters.classe)) continue;
      if (filters.assunto?.length && !arrIncludesNormalized(chunk.assunto, filters.assunto)) continue;
      if (filters.orgao?.length && !arrIncludesNormalized(chunk.orgao, filters.orgao)) continue;

      if (fromEpoch || toEpoch) {
        const curr = parseDateEpoch(chunk.data);
        if (fromEpoch && (!curr || curr < fromEpoch)) continue;
        if (toEpoch && (!curr || curr > toEpoch)) continue;
      }

      if (termos.length) {
        const normalized = normalizeText(chunk.trecho);
        const hits = termos.filter((term) => normalized.includes(term)).length;
        if (!hits) continue;
      }

      out.push(chunk);
    }
    return out;
  }

  private bm25Score(chunk: JurisChunkRecord, queryTokens: string[]): number {
    if (!queryTokens.length) return 0;
    const N = Math.max(1, this.active.chunks.size);
    const k1 = 1.2;
    const b = 0.75;
    const dl = Math.max(1, chunk.token_len);
    const avgdl = Math.max(1, this.active.avgDocLen);
    let score = 0;

    queryTokens.forEach((term) => {
      const tf = chunk.token_freq[term] || 0;
      if (!tf) return;
      const df = this.active.docFreq.get(term) || 0;
      const idf = Math.log(1 + ((N - df + 0.5) / (df + 0.5)));
      const numerator = tf * (k1 + 1);
      const denominator = tf + k1 * (1 - b + (b * dl) / avgdl);
      score += idf * (numerator / denominator);
    });
    return score;
  }

  rankHybrid(params: {
    query: string;
    filters?: JurisSearchFilters | Record<string, unknown>;
    candidateLimit?: number;
  }): JurisRankedChunk[] {
    const query = String(params.query || "").trim();
    const queryTokens = normalizeText(query)
      .split(/[^a-z0-9]+/g)
      .map((term) => term.trim())
      .filter(Boolean);
    const candidates = this.filterChunks(params.filters);
    if (!candidates.length) return [];

    const bm25Sorted = candidates
      .map((chunk) => ({ chunk, score: this.bm25Score(chunk, queryTokens) }))
      .sort((a, b) => b.score - a.score);

    const queryEmbedding = hashEmbedding(query);
    const vectorSorted = candidates
      .map((chunk) => ({ chunk, score: cosine(queryEmbedding, chunk.embedding) }))
      .sort((a, b) => b.score - a.score);

    const rrfK = 60;
    const byKey = new Map<string, JurisRankedChunk>();
    const bm25Rank = new Map<string, number>();
    const embRank = new Map<string, number>();
    const bm25Score = new Map<string, number>();
    const embScore = new Map<string, number>();

    bm25Sorted.forEach((item, idx) => {
      const key = makeChunkKey(item.chunk);
      bm25Rank.set(key, idx + 1);
      bm25Score.set(key, item.score);
    });
    vectorSorted.forEach((item, idx) => {
      const key = makeChunkKey(item.chunk);
      embRank.set(key, idx + 1);
      embScore.set(key, item.score);
    });

    candidates.forEach((chunk) => {
      const key = makeChunkKey(chunk);
      const lexicalRank = bm25Rank.get(key) || 10_000;
      const vectorRank = embRank.get(key) || 10_000;
      const rrf = (1 / (rrfK + lexicalRank)) + (1 / (rrfK + vectorRank));

      byKey.set(key, {
        ...chunk,
        bm25_score: bm25Score.get(key) || 0,
        embedding_score: embScore.get(key) || 0,
        rrf_score: rrf,
        rerank_score: 0,
        final_score: rrf,
        why_relevant: "",
      });
    });

    const merged = Array.from(byKey.values()).sort((a, b) => b.rrf_score - a.rrf_score);
    const limit = Math.max(10, params.candidateLimit || 80);
    return merged.slice(0, limit);
  }
}
