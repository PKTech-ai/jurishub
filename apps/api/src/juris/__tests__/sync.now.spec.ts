import { JurisService } from "../juris.service";

describe("juris manual sync", () => {
  it("returns controlled status when configured sources are unavailable", async () => {
    const prevApiKey = process.env.DATAJUD_APIKEY;
    const prevApiKeyAlt = process.env.DATAJUD_API_KEY;
    const prevAliases = process.env.JURIS_AUTO_INGEST_ALIASES;
    const prevSources = process.env.JURIS_AUTO_SYNC_SOURCES;
    delete process.env.DATAJUD_APIKEY;
    delete process.env.DATAJUD_API_KEY;
    process.env.JURIS_AUTO_INGEST_ALIASES = "api_publica_tjmg";
    process.env.JURIS_AUTO_SYNC_SOURCES = "datajud";

    const prismaMock = {
      auditLog: { create: jest.fn().mockResolvedValue(null) },
    } as any;

    try {
      const service = new JurisService(prismaMock);
      const result = await service.syncNow(true);
      expect(result.ok).toBe(false);
      expect(result.started).toBe(true);
      expect(result.in_progress).toBe(false);
      expect(result.status).toBe("skipped");
    } finally {
      if (prevApiKey === undefined) delete process.env.DATAJUD_APIKEY;
      else process.env.DATAJUD_APIKEY = prevApiKey;
      if (prevApiKeyAlt === undefined) delete process.env.DATAJUD_API_KEY;
      else process.env.DATAJUD_API_KEY = prevApiKeyAlt;
      if (prevAliases === undefined) delete process.env.JURIS_AUTO_INGEST_ALIASES;
      else process.env.JURIS_AUTO_INGEST_ALIASES = prevAliases;
      if (prevSources === undefined) delete process.env.JURIS_AUTO_SYNC_SOURCES;
      else process.env.JURIS_AUTO_SYNC_SOURCES = prevSources;
    }
  });
});
