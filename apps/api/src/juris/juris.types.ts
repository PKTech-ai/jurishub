export interface JurisOffsets {
  start: number;
  end: number;
}

export interface JurisCitation {
  source_id: string;
  source_url?: string;
  doc_id: string;
  chunk_id: string;
  pagina: number | null;
  offsets: JurisOffsets;
  chunk_hash: string;
  trecho: string;
}

export interface JurisSearchFilters {
  tribunal?: string[];
  classe?: string[];
  assunto?: string[];
  orgao?: string[];
  termos?: string[];
  data_inicio?: string;
  data_fim?: string;
  source_ids?: string[];
}

export interface JurisSearchPayload {
  query?: string;
  case_description?: string;
  top_k?: number;
  filters?: Record<string, unknown>;
  generate_answer?: boolean;
  include_debug?: boolean;
}

export interface JurisSourceDocument {
  source_id: string;
  source_url?: string;
  doc_id: string;
  title?: string;
  tribunal?: string;
  classe?: string;
  assunto?: string;
  orgao?: string;
  data?: string;
  pagina_inicio?: number | null;
  version?: number;
  text?: string;
  ementa?: string;
  relatorio?: string;
  fundamentos?: string;
  dispositivo?: string;
  metadata?: Record<string, unknown>;
}

export interface JurisChunkRecord {
  source_id: string;
  source_url?: string;
  doc_id: string;
  title: string;
  section: string;
  chunk_id: string;
  chunk_hash: string;
  pagina: number | null;
  offsets: JurisOffsets;
  trecho: string;
  tribunal: string;
  classe: string;
  assunto: string;
  orgao: string;
  data: string;
  version: number;
  metadata: Record<string, unknown>;
  tokens: string[];
  token_freq: Record<string, number>;
  token_len: number;
  embedding: number[];
}

export interface JurisRankedChunk extends JurisChunkRecord {
  bm25_score: number;
  embedding_score: number;
  rrf_score: number;
  rerank_score: number;
  final_score: number;
  why_relevant: string;
}

export interface JurisSearchResponse {
  ok: boolean;
  blocked: boolean;
  message: string;
  answer?: string;
  query: string;
  top_k: number;
  citations: JurisCitation[];
  hits: JurisRankedChunk[];
  injection_detected: boolean;
  latency_ms: Record<string, number>;
}

export type JurisJobStatus = "queued" | "running" | "completed" | "failed";

export interface JurisIngestJob {
  id: string;
  status: JurisJobStatus;
  source: string;
  created_at: string;
  started_at?: string;
  finished_at?: string;
  error?: string;
  stats: {
    docs_received: number;
    docs_indexed: number;
    chunks_indexed: number;
    deduped_chunks: number;
  };
}

export interface JurisIngestPayload {
  source?: string;
  rebuild?: boolean;
  alias?: string;
  aliases?: string[];
  query_dsl?: Record<string, unknown>;
  max_pages?: number;
  page_size?: number;
  docs?: unknown[];
  camara_url?: string;
  domi_filtros?: Record<string, unknown>;
  on_behalf_of?: string;
}

export interface JurisConnectorHealth {
  source: string;
  ok: boolean;
  details?: string;
}
