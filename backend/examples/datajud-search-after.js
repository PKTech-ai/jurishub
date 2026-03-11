import axios from "axios";

const BASE = "https://api-publica.datajud.cnj.jus.br";
const APIKEY = process.env.DATAJUD_APIKEY || process.env.DATAJUD_API_KEY;

export async function* datajudIter(alias, queryDsl) {
  let searchAfter = null;
  while (true) {
    const body = {
      ...queryDsl,
      size: 50,
      sort: [{ dataHoraUltimaAtualizacao: "desc" }, { _id: "desc" }],
      ...(searchAfter ? { search_after: searchAfter } : {}),
    };
    const { data } = await axios.post(`${BASE}/${alias}/_search`, body, {
      headers: { Authorization: `APIKey ${APIKEY}` },
      timeout: 30_000,
    });
    const hits = data?.hits?.hits || [];
    if (!hits.length) break;
    for (const hit of hits) yield hit;
    searchAfter = hits.at(-1)?.sort || null;
  }
}
