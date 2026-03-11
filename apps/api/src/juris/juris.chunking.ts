import { JurisChunkRecord, JurisSourceDocument } from "./juris.types";
import {
  frequency,
  hashEmbedding,
  parseDateToIso,
  safeOneLine,
  shortHash,
  splitByLength,
  splitParagraphs,
  tokenize,
  sha256,
} from "./juris.text";

interface SectionChunk {
  section: string;
  text: string;
  offsetStart: number;
  offsetEnd: number;
}

function sectionText(doc: JurisSourceDocument, name: "ementa" | "relatorio" | "fundamentos" | "dispositivo"): string {
  const value = doc[name];
  return value ? String(value).trim() : "";
}

function fallbackBody(doc: JurisSourceDocument): string {
  return String(doc.text || "").trim();
}

function makeSections(doc: JurisSourceDocument): Array<{ name: string; content: string }> {
  const sections: Array<{ name: string; content: string }> = [
    { name: "ementa", content: sectionText(doc, "ementa") },
    { name: "relatorio", content: sectionText(doc, "relatorio") },
    { name: "fundamentos", content: sectionText(doc, "fundamentos") },
    { name: "dispositivo", content: sectionText(doc, "dispositivo") },
  ].filter((item) => Boolean(item.content));
  if (sections.length) return sections;
  return [{ name: "texto", content: fallbackBody(doc) }];
}

function splitSection(sectionName: string, content: string): SectionChunk[] {
  const paragraphs = splitParagraphs(content);
  const units = paragraphs.length ? paragraphs : [content];
  const chunks: SectionChunk[] = [];
  let globalCursor = 0;

  units.forEach((unit) => {
    const parts = splitByLength(unit, 950, 120);
    parts.forEach((part) => {
      const idx = content.indexOf(part, globalCursor);
      const start = idx >= 0 ? idx : globalCursor;
      const end = Math.min(content.length, start + part.length);
      globalCursor = end;
      chunks.push({
        section: sectionName,
        text: part,
        offsetStart: start,
        offsetEnd: end,
      });
    });
  });
  return chunks;
}

export function buildChunks(doc: JurisSourceDocument): JurisChunkRecord[] {
  const sections = makeSections(doc);
  const version = Number.isFinite(doc.version) ? Number(doc.version) : 1;
  const title = safeOneLine(doc.title || doc.doc_id || "Documento jurisprudencial", 180);
  const dataIso = parseDateToIso(doc.data);
  const tribunal = safeOneLine(doc.tribunal || "", 120);
  const classe = safeOneLine(doc.classe || "", 120);
  const assunto = safeOneLine(doc.assunto || "", 120);
  const orgao = safeOneLine(doc.orgao || "", 120);

  const chunks: JurisChunkRecord[] = [];
  sections.forEach((section) => {
    splitSection(section.name, section.content).forEach((piece, idx) => {
      const rawTrecho = safeOneLine(piece.text, 1800);
      if (!rawTrecho) return;
      const chunkIdSeed = `${doc.source_id}|${doc.doc_id}|${version}|${section.name}|${idx}|${piece.offsetStart}|${piece.offsetEnd}`;
      const chunkId = shortHash(chunkIdSeed, 20);
      const tokens = tokenize(rawTrecho);
      const tokenFreq = frequency(tokens);
      chunks.push({
        source_id: doc.source_id,
        source_url: doc.source_url,
        doc_id: doc.doc_id,
        title,
        section: section.name,
        chunk_id: chunkId,
        chunk_hash: sha256(rawTrecho),
        pagina: doc.pagina_inicio ?? null,
        offsets: {
          start: piece.offsetStart,
          end: piece.offsetEnd,
        },
        trecho: rawTrecho,
        tribunal,
        classe,
        assunto,
        orgao,
        data: dataIso,
        version,
        metadata: doc.metadata || {},
        tokens,
        token_freq: tokenFreq,
        token_len: tokens.length,
        embedding: hashEmbedding(rawTrecho),
      });
    });
  });
  return chunks;
}
