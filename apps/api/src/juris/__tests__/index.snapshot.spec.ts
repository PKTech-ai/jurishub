import { JurisIndex } from "../juris.index";
import { JurisSourceDocument } from "../juris.types";

describe("juris index snapshot", () => {
  it("exports and restores indexed chunks", () => {
    const docs: JurisSourceDocument[] = [
      {
        source_id: "manual",
        doc_id: "doc-1",
        title: "Acidente de transito",
        text: "Responsabilidade civil por acidente de automovel com dano moral e dano material.",
        ementa: "Acidente de transito com culpa comprovada e dever de indenizar.",
      },
    ];

    const first = new JurisIndex();
    const indexed = first.upsertDocuments(docs);
    expect(indexed.docs_indexed).toBe(1);
    expect(indexed.chunks_indexed).toBeGreaterThan(0);

    const snapshot = first.exportSnapshot({ test: true });

    const second = new JurisIndex();
    const loaded = second.importSnapshot(snapshot);
    expect(loaded.docs_loaded).toBe(1);
    expect(loaded.chunks_loaded).toBe(indexed.chunks_indexed);

    const ranked = second.rankHybrid({
      query: "dano moral acidente de automovel",
      candidateLimit: 20,
    });
    expect(ranked.length).toBeGreaterThan(0);
    expect(ranked[0]?.chunk_hash).toBeTruthy();
  });
});
