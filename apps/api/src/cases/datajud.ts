export interface OabProcessRow {
  alias?: string;
  tribunal?: string;
  numeroProcesso?: string;
  classe?: string;
  orgaoJulgador?: string;
  nivelSigilo?: string;
  dataAjuizamento?: string;
  ultimaAtualizacao?: string;
}

export interface OabSearchResult {
  ok: boolean;
  total: number;
  rows: OabProcessRow[];
  errors: string[];
  note?: string;
}

const DEFAULT_ALIASES = [
  "api_publica_stf",
  "api_publica_stj",
  "api_publica_tst",
  "api_publica_trf1",
  "api_publica_trf2",
  "api_publica_trf3",
  "api_publica_trf4",
  "api_publica_trf5",
  "api_publica_tjac",
  "api_publica_tjal",
  "api_publica_tjam",
  "api_publica_tjap",
  "api_publica_tjba",
  "api_publica_tjce",
  "api_publica_tjdf",
  "api_publica_tjes",
  "api_publica_tjgo",
  "api_publica_tjma",
  "api_publica_tjmg",
  "api_publica_tjms",
  "api_publica_tjmt",
  "api_publica_tjpa",
  "api_publica_tjpb",
  "api_publica_tjpe",
  "api_publica_tjpi",
  "api_publica_tjpr",
  "api_publica_tjrj",
  "api_publica_tjrn",
  "api_publica_tjro",
  "api_publica_tjrr",
  "api_publica_tjrs",
  "api_publica_tjsc",
  "api_publica_tjse",
  "api_publica_tjsp",
  "api_publica_tjto",
  "api_publica_trt1",
  "api_publica_trt2",
  "api_publica_trt3",
  "api_publica_trt4",
  "api_publica_trt5",
  "api_publica_trt6",
  "api_publica_trt7",
  "api_publica_trt8",
  "api_publica_trt9",
  "api_publica_trt10",
  "api_publica_trt11",
  "api_publica_trt12",
  "api_publica_trt13",
  "api_publica_trt14",
  "api_publica_trt15",
  "api_publica_trt16",
  "api_publica_trt17",
  "api_publica_trt18",
  "api_publica_trt19",
  "api_publica_trt20",
  "api_publica_trt21",
  "api_publica_trt22",
  "api_publica_trt23",
  "api_publica_trt24",
];

export function normalizeOab(ufRaw: string, numRaw: string): { uf: string; num: string } {
  const uf = String(ufRaw || "").trim().toUpperCase();
  let num = String(numRaw || "").trim().toUpperCase();
  num = num.replace(/[^0-9A-Z]/g, "");
  if (!uf || uf.length !== 2) {
    throw new Error("oab_uf invalido (ex.: 'SP').");
  }
  if (!num) {
    throw new Error("oab_numero invalido (ex.: '12345' ou '12345A').");
  }
  return { uf, num };
}

function parseAliases(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function getAliases(custom?: string[], rawEnv?: string): string[] {
  if (custom && custom.length) return custom.filter(Boolean);
  const parsed = parseAliases(rawEnv);
  return parsed.length ? parsed : DEFAULT_ALIASES.slice();
}

function structuredOabQueries(prefixes: string[], uf: string, num: string) {
  const queries: Record<string, unknown>[] = [];
  for (const prefix of prefixes) {
    queries.push({
      bool: {
        must: [
          { match: { [`${prefix}.documentos.tipo`]: "OAB" } },
          { match: { [`${prefix}.documentos.orgaoExpedidorUnidadeFederativa`]: uf } },
          { match: { [`${prefix}.documentos.numero`]: num } },
        ],
      },
    });
    queries.push({ match: { [`${prefix}.numeroOAB`]: num } });
    queries.push({ match: { [`${prefix}.oab`]: num } });
    queries.push({ match: { [`${prefix}.oab`]: `${num}/${uf}` } });
    queries.push({ match: { [`${prefix}.oab`]: `${num}-${uf}` } });
  }
  return queries;
}

function buildOabQuery(uf: string, num: string, size: number, searchAfter?: unknown[]) {
  const queryText = `OAB ${uf} ${num}`;
  const queryTextAlt = `${num} ${uf}`;
  const queryTextCompact = `${num}${uf}`;
  const rootPrefixes = [
    "partes.pessoa",
    "partes.advogados",
    "partes.representantes",
    "advogados",
    "representantes",
  ];

  const nestedPartes = structuredOabQueries(
    ["partes.pessoa", "partes.advogados", "partes.representantes"],
    uf,
    num,
  );
  const nestedAdv = structuredOabQueries(["advogados", "representantes"], uf, num);
  const rootQueries = structuredOabQueries(rootPrefixes, uf, num);

  const body: Record<string, unknown> = {
    size,
    query: {
      bool: {
        should: [
          ...rootQueries,
          {
            nested: {
              path: "partes",
              ignore_unmapped: true,
              query: { bool: { should: nestedPartes, minimum_should_match: 1 } },
            },
          },
          {
            nested: {
              path: "advogados",
              ignore_unmapped: true,
              query: { bool: { should: nestedAdv, minimum_should_match: 1 } },
            },
          },
          {
            bool: {
              must: [
                { match: { "partes.pessoa.documentos.tipo": "OAB" } },
                { match: { "partes.pessoa.documentos.orgaoExpedidorUnidadeFederativa": uf } },
                { match: { "partes.pessoa.documentos.numero": num } },
              ],
            },
          },
          {
            simple_query_string: {
              query: queryText,
              default_operator: "and",
              fields: ["*"],
              lenient: true,
            },
          },
          {
            simple_query_string: {
              query: queryTextAlt,
              default_operator: "and",
              fields: ["*"],
              lenient: true,
            },
          },
          {
            simple_query_string: {
              query: queryTextCompact,
              default_operator: "and",
              fields: ["*"],
              lenient: true,
            },
          },
          {
            query_string: {
              query: queryText,
              default_operator: "and",
              fields: ["*"],
              lenient: true,
            },
          },
        ],
        minimum_should_match: 1,
      },
    },
    sort: [{ "@timestamp": { order: "asc" } }],
  };
  if (searchAfter) body.search_after = searchAfter;
  return body;
}

function safeName(value: unknown): string {
  if (!value) return "";
  if (Array.isArray(value)) return value.slice(0, 2).map(String).join(", ");
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return String(obj.nome || obj.descricao || "");
  }
  return String(value);
}

async function fetchJson(url: string, options: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let data: unknown = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = text;
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${text}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function datajudSearchAlias(opts: {
  alias: string;
  uf: string;
  num: string;
  pageSize: number;
  maxPages: number;
  baseUrl: string;
  apiKey: string;
  headerName: string;
  timeoutMs: number;
}): Promise<OabProcessRow[]> {
  const { alias, uf, num, pageSize, maxPages, baseUrl, apiKey, headerName, timeoutMs } = opts;
  const url = `${baseUrl.replace(/\/$/, "")}/${alias}/_search`;
  const headers: Record<string, string> = {};
  headers[headerName] = apiKey.toLowerCase().startsWith("apikey")
    ? apiKey
    : `APIKey ${apiKey}`;

  const results: OabProcessRow[] = [];
  let searchAfter: unknown[] | undefined;

  for (let page = 0; page < maxPages; page += 1) {
    const body = buildOabQuery(uf, num, pageSize, searchAfter);
    try {
      const data = (await fetchJson(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      }, timeoutMs)) as Record<string, unknown>;

      const hits = (data.hits as Record<string, unknown>)?.hits as Record<string, unknown>[];
      if (!hits || hits.length === 0) break;

      for (const hit of hits) {
        const src = (hit._source as Record<string, unknown>) || {};
        results.push({
          alias,
          tribunal: (src.tribunal as string) || (src.siglaTribunal as string) || alias,
          numeroProcesso: (src.numeroProcesso as string) || (src.numeroProcessoCNJ as string),
          classe: safeName(src.classe || src.classeProcessual),
          orgaoJulgador: safeName(src.orgaoJulgador || src.orgaoJulgadorNome),
          nivelSigilo: src.nivelSigilo as string,
          dataAjuizamento: (src.dataAjuizamento as string) || (src.dataDistribuicao as string),
          ultimaAtualizacao: src.dataHoraUltimaAtualizacao as string,
        });
      }
      const last = hits[hits.length - 1] as Record<string, unknown>;
      searchAfter = (last.sort as unknown[]) || undefined;
      if (!searchAfter) break;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`[${alias}] ${msg}`);
    }
  }

  return results;
}

export async function searchProcessesByOab(opts: {
  uf: string;
  num: string;
  pageSize: number;
  maxPages: number;
  aliases: string[];
  baseUrl: string;
  apiKey: string;
  headerName: string;
  timeoutMs: number;
}) {
  const { uf, num, pageSize, maxPages, aliases, baseUrl, apiKey, headerName, timeoutMs } = opts;
  const errors: string[] = [];
  const rows: OabProcessRow[] = [];
  const seen = new Set<string>();

  const limit = 4;
  for (let i = 0; i < aliases.length; i += limit) {
    const batch = aliases.slice(i, i + limit);
    const batchResults = await Promise.all(
      batch.map((alias) =>
        datajudSearchAlias({
          alias,
          uf,
          num,
          pageSize,
          maxPages,
          baseUrl,
          apiKey,
          headerName,
          timeoutMs,
        })
          .then((data) => ({ alias, data }))
          .catch((err) => ({ alias, error: err })),
      ),
    );

    for (const result of batchResults) {
      if ("error" in result) {
        const msg = result.error instanceof Error ? result.error.message : String(result.error);
        errors.push(msg);
        continue;
      }
      for (const row of result.data) {
        const key = `${row.tribunal || ""}-${row.numeroProcesso || ""}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push(row);
      }
    }
  }

  rows.sort((a, b) => `${a.tribunal || ""}${a.numeroProcesso || ""}`.localeCompare(`${b.tribunal || ""}${b.numeroProcesso || ""}`));

  return { rows, errors };
}
