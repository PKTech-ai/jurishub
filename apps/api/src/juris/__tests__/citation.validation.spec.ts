import { JurisIndex } from "../juris.index";
import { validateCitation } from "../juris.validation";

describe("juris citation validation", () => {
  it("accepts valid citation hash and offsets", () => {
    const index = new JurisIndex();
    index.upsertDocuments([
      {
        source_id: "manual",
        doc_id: "doc-1",
        title: "Doc 1",
        text: "Primeiro paragrafo.\n\nSegundo paragrafo de teste.",
      },
    ]);

    const ranked = index.rankHybrid({ query: "segundo paragrafo", candidateLimit: 5 });
    expect(ranked.length).toBeGreaterThan(0);
    const hit = ranked[0];
    const citation = {
      source_id: hit.source_id,
      source_url: hit.source_url,
      doc_id: hit.doc_id,
      chunk_id: hit.chunk_id,
      pagina: hit.pagina,
      offsets: hit.offsets,
      chunk_hash: hit.chunk_hash,
      trecho: hit.trecho,
    };
    const result = validateCitation(citation, index);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("rejects citation with tampered hash", () => {
    const index = new JurisIndex();
    index.upsertDocuments([
      {
        source_id: "manual",
        doc_id: "doc-2",
        title: "Doc 2",
        text: "Evidencia para validacao de hash.",
      },
    ]);

    const hit = index.rankHybrid({ query: "evidencia", candidateLimit: 5 })[0];
    const result = validateCitation(
      {
        source_id: hit.source_id,
        source_url: hit.source_url,
        doc_id: hit.doc_id,
        chunk_id: hit.chunk_id,
        pagina: hit.pagina,
        offsets: hit.offsets,
        chunk_hash: "deadbeef",
        trecho: hit.trecho,
      },
      index,
    );
    expect(result.valid).toBe(false);
    expect(result.errors).toContain("hash divergente");
  });
});
