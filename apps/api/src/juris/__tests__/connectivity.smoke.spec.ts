import { JurisCache } from "../juris.cache";
import { DatajudConnector } from "../connectors/datajud.connector";
import { DomicilioConnector } from "../connectors/domicilio.connector";
import { JurisMetrics } from "../juris.metrics";

describe("connector smoke (credential-aware)", () => {
  it("reports configured status without calling network", () => {
    const metrics = new JurisMetrics();
    const cache = new JurisCache(30);

    const datajud = new DatajudConnector(metrics, cache);
    const domicilio = new DomicilioConnector(metrics, cache);

    expect(typeof datajud.isConfigured()).toBe("boolean");
    expect(typeof domicilio.isConfigured()).toBe("boolean");
  });

  it("skips live check when credentials are missing", async () => {
    if (!process.env.DATAJUD_APIKEY && !process.env.DATAJUD_API_KEY) {
      expect(true).toBe(true);
      return;
    }
    const connector = new DatajudConnector(new JurisMetrics(), new JurisCache(30));
    expect(connector.isConfigured()).toBe(true);
  });
});
