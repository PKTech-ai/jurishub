import { JurisCitation } from "./juris.types";
import { JurisIndex } from "./juris.index";
import { safeErrorMessage } from "./juris.security";
import { sha256 } from "./juris.text";

export interface CitationValidationResult {
  valid: boolean;
  errors: string[];
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function validateCitation(citation: JurisCitation, index: JurisIndex): CitationValidationResult {
  const errors: string[] = [];
  if (!citation.source_id) errors.push("source_id ausente");
  if (!citation.doc_id) errors.push("doc_id ausente");
  if (!citation.chunk_id) errors.push("chunk_id ausente");
  if (!citation.chunk_hash) errors.push("chunk_hash ausente");
  if (!citation.trecho) errors.push("trecho ausente");

  const start = citation.offsets?.start;
  const end = citation.offsets?.end;
  if (!isFiniteNumber(start) || !isFiniteNumber(end) || end <= start) {
    errors.push("offsets invalidos");
  }

  const stored = index.getChunk(citation.source_id, citation.doc_id, citation.chunk_id);
  if (!stored) {
    errors.push("chunk inexistente no indice");
    return { valid: false, errors };
  }

  const expectedHash = sha256(stored.trecho);
  if (expectedHash !== citation.chunk_hash) {
    errors.push("hash divergente");
  }

  if (stored.offsets.start !== citation.offsets.start || stored.offsets.end !== citation.offsets.end) {
    errors.push("offsets divergentes");
  }

  if (!stored.trecho.includes(citation.trecho.slice(0, Math.min(60, citation.trecho.length)))) {
    errors.push("trecho sem correspondencia");
  }

  return { valid: errors.length === 0, errors };
}

async function fetchJson(url: string, headers: Record<string, string>): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Optional external verification when citation source allows lookup.
export async function optionalCitationLookup(citation: JurisCitation): Promise<{ ok: boolean; detail?: string }> {
  const source = String(citation.source_id || "").toLowerCase();
  if (!source.includes("courtlistener")) {
    return { ok: true };
  }
  const token = String(process.env.COURTLISTENER_API_TOKEN || "").trim();
  if (!token) {
    return { ok: true, detail: "COURTLISTENER_API_TOKEN nao configurado" };
  }
  const url = `https://www.courtlistener.com/api/rest/v4/citation-lookup/?citation=${encodeURIComponent(citation.doc_id)}`;
  try {
    const data = await fetchJson(url, { Authorization: `Token ${token}` });
    if (!data) return { ok: false, detail: "lookup sem retorno" };
    return { ok: true };
  } catch (err) {
    return { ok: false, detail: safeErrorMessage(err) };
  }
}
