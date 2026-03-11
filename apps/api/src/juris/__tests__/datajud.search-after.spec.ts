import { JurisCache } from "../juris.cache";
import { DatajudConnector } from "../connectors/datajud.connector";
import { JurisMetrics } from "../juris.metrics";

describe("datajud search_after pagination", () => {
  const previousApiKey = process.env.DATAJUD_APIKEY;
  const previousBase = process.env.DATAJUD_BASE_URL;

  beforeEach(() => {
    process.env.DATAJUD_APIKEY = "test-key";
    process.env.DATAJUD_BASE_URL = "https://api-publica.datajud.cnj.jus.br";
  });

  afterEach(() => {
    process.env.DATAJUD_APIKEY = previousApiKey;
    process.env.DATAJUD_BASE_URL = previousBase;
    jest.restoreAllMocks();
  });

  it("sends search_after starting from second request", async () => {
    const fetchMock = jest
      .spyOn(global, "fetch")
      .mockImplementationOnce(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          hits: {
            hits: [
              { _id: "1", _source: { numeroProcesso: "0000001-00.2020.1.00.0001" }, sort: ["2020-01-01", "1"] },
            ],
          },
        }),
      }) as Response)
      .mockImplementationOnce(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          hits: { hits: [] },
        }),
      }) as Response);

    const connector = new DatajudConnector(new JurisMetrics(), new JurisCache(30));
    const out = [];
    for await (const hit of connector.iterSearch("api_publica_tjmg", { query: { match_all: {} } }, 2, 1)) {
      out.push(hit);
    }

    expect(out).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const firstBody = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    const secondBody = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string);

    expect(firstBody.search_after).toBeUndefined();
    expect(secondBody.search_after).toEqual(["2020-01-01", "1"]);
  });
});
