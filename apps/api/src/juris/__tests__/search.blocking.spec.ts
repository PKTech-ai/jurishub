import { JurisService } from "../juris.service";

describe("juris search blocking", () => {
  it("blocks when there is no indexed evidence", async () => {
    const prevAutoIngest = process.env.JURIS_AUTO_INGEST_ON_EMPTY;
    process.env.JURIS_AUTO_INGEST_ON_EMPTY = "0";
    const prismaMock = {
      auditLog: { create: jest.fn().mockResolvedValue(null) },
    } as any;

    try {
      const service = new JurisService(prismaMock);
      const result = await service.search({ query: "jurisprudencia inexistente", top_k: 5 });

      expect(result.ok).toBe(false);
      expect(result.blocked).toBe(true);
      expect(result.citations).toHaveLength(0);
    } finally {
      if (prevAutoIngest === undefined) {
        delete process.env.JURIS_AUTO_INGEST_ON_EMPTY;
      } else {
        process.env.JURIS_AUTO_INGEST_ON_EMPTY = prevAutoIngest;
      }
    }
  });
});
