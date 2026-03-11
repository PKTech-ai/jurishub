import { useMemo, useState } from "react";
import { fetchJson } from "../api/client.js";

const jsonHeaders = { "Content-Type": "application/json" };

function formatScore(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "-";
  return num.toFixed(4);
}

export default function Jurisprudencia() {
  const [query, setQuery] = useState("");
  const [caseDescription, setCaseDescription] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [selectedChunkId, setSelectedChunkId] = useState("");

  const [ingestDocId, setIngestDocId] = useState("");
  const [ingestText, setIngestText] = useState("");
  const [ingestLoading, setIngestLoading] = useState(false);
  const [ingestMessage, setIngestMessage] = useState("");

  const hits = useMemo(() => (Array.isArray(result?.hits) ? result.hits : []), [result]);
  const citations = useMemo(() => (Array.isArray(result?.citations) ? result.citations : []), [result]);
  const selectedHit = useMemo(
    () => hits.find((hit) => hit.chunk_id === selectedChunkId) || hits[0] || null,
    [hits, selectedChunkId],
  );
  const selectedCitation = useMemo(
    () => citations.find((citation) => citation.chunk_id === selectedHit?.chunk_id) || null,
    [citations, selectedHit],
  );

  async function handleSearch(event) {
    event.preventDefault();
    if (!query.trim() && !caseDescription.trim()) {
      setError("Descreva o processo ou informe palavras-chave.");
      return;
    }
    setSearchLoading(true);
    setError("");
    setResult(null);
    setSelectedChunkId("");

    try {
      const payload = {
        query: query.trim(),
        case_description: caseDescription.trim(),
        generate_answer: true,
      };
      const res = await fetchJson("/api/juris/search", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      });
      setResult(res);
      const first = Array.isArray(res?.hits) ? res.hits[0] : null;
      if (first?.chunk_id) setSelectedChunkId(first.chunk_id);
      if (res?.ok === false) setError(res.message || "Busca bloqueada.");
    } catch (err) {
      setError(err.message || "Falha ao pesquisar jurisprudencia.");
    } finally {
      setSearchLoading(false);
    }
  }

  async function handleSyncNow() {
    setSyncLoading(true);
    setError("");
    setSyncMessage("");
    try {
      const res = await fetchJson("/api/juris/sync", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ wait: true }),
      });
      setSyncMessage(res?.message || "Sincronizacao concluida.");
    } catch (err) {
      setError(err.message || "Falha ao sincronizar DataJud.");
    } finally {
      setSyncLoading(false);
    }
  }

  async function handleIngestManual(event) {
    event.preventDefault();
    setIngestMessage("");
    setError("");
    if (!ingestDocId.trim() || !ingestText.trim()) {
      setError("Informe doc_id e texto para ingestao manual.");
      return;
    }

    setIngestLoading(true);
    try {
      const create = await fetchJson("/api/juris/ingest", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          source: "manual",
          docs: [
            {
              doc_id: ingestDocId.trim(),
              title: `Documento manual ${ingestDocId.trim()}`,
              text: ingestText.trim(),
            },
          ],
        }),
      });

      let status = null;
      for (let i = 0; i < 30; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        status = await fetchJson(`/api/juris/job/${create.job_id}`);
        if (status.status === "completed" || status.status === "failed") break;
      }
      if (status?.status === "completed") {
        setIngestMessage(`Ingestao concluida: ${status.stats?.chunks_indexed || 0} chunks indexados.`);
        setIngestDocId("");
        setIngestText("");
      } else if (status?.status === "failed") {
        setError(status.error || "Ingestao falhou.");
      } else {
        setIngestMessage("Ingestao em andamento. Consulte /api/juris/job/:id.");
      }
    } catch (err) {
      setError(err.message || "Falha na ingestao manual.");
    } finally {
      setIngestLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark">
        <h1 className="font-display text-3xl">Pesquisa de Jurisprudencia com a JULIA</h1>
        <p className="mt-2 text-sm text-text-light-secondary dark:text-dark-secondary">
          JULIA (Juridico e Legal IA) auxilia a busca hibrida (BM25 + embeddings + RRF + reranking) com citations validadas.
        </p>
      </section>

      <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark">
        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid gap-3">
            <textarea
              rows={3}
              placeholder="Descreva o processo (fatos, tese, pedidos, fase processual). A JULIA transforma isso em consulta de jurisprudencia."
              value={caseDescription}
              onChange={(event) => setCaseDescription(event.target.value)}
              className="w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="text"
              placeholder="Palavras-chave (opcional) - ex: responsabilidade civil dano moral"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <div className="flex items-end">
              <div className="grid w-full gap-2 sm:grid-cols-2">
                <button
                  type="submit"
                  className="w-full rounded-lg bg-primary px-4 py-2 text-sm text-white"
                >
                  {searchLoading ? "Pesquisando..." : "Pesquisar jurisprudencia"}
                </button>
                <button
                  type="button"
                  onClick={handleSyncNow}
                  disabled={syncLoading}
                  className="w-full rounded-lg border border-border-light px-4 py-2 text-sm hover:bg-background-light disabled:opacity-60 dark:border-border-dark dark:hover:bg-background-dark"
                >
                  {syncLoading ? "Sincronizando bases..." : "Sincronizar bases agora"}
                </button>
              </div>
            </div>
            {syncMessage && (
              <div className="text-xs text-emerald-600">{syncMessage}</div>
            )}
          </div>
        </form>
      </section>

      <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark">
        <h2 className="font-display text-2xl">Ingestao manual (sandbox)</h2>
        <p className="mt-1 text-xs text-text-light-secondary dark:text-dark-secondary">
          Use para indexar textos internos rapidamente sem alterar conectores existentes.
        </p>
        <form onSubmit={handleIngestManual} className="mt-4 space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <input
              type="text"
              value={ingestDocId}
              onChange={(event) => setIngestDocId(event.target.value)}
              placeholder="doc_id"
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <button
              type="submit"
              disabled={ingestLoading}
              className="rounded-lg border border-border-light px-3 py-2 text-sm hover:bg-background-light disabled:opacity-60 dark:border-border-dark dark:hover:bg-background-dark"
            >
              {ingestLoading ? "Indexando..." : "Ingerir documento manual"}
            </button>
          </div>
          <textarea
            rows={4}
            value={ingestText}
            onChange={(event) => setIngestText(event.target.value)}
            placeholder="Cole aqui o texto juridico para indexacao..."
            className="w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
          />
          {ingestMessage && <div className="text-xs text-emerald-600">{ingestMessage}</div>}
        </form>
      </section>

      {error && (
        <section className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </section>
      )}

      {result && (
        <section className="grid gap-6 xl:grid-cols-2">
          <div className="rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl">Top {result.top_k || hits.length}</h2>
              <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                p95 sem LLM alvo: 1.5s | com LLM alvo: 8s
              </div>
            </div>
            <div className="mb-4 grid gap-2 text-xs text-text-light-secondary dark:text-dark-secondary sm:grid-cols-2">
              <span>sanitize: {formatScore(result.latency_ms?.sanitize_ms)} ms</span>
              <span>hybrid: {formatScore(result.latency_ms?.hybrid_ms)} ms</span>
              <span>rerank: {formatScore(result.latency_ms?.rerank_ms)} ms</span>
              <span>validate: {formatScore(result.latency_ms?.validate_ms)} ms</span>
              <span>generate: {formatScore(result.latency_ms?.generate_ms)} ms</span>
              <span>total: {formatScore(result.latency_ms?.total_ms)} ms</span>
            </div>
            <div className="space-y-3">
              {hits.map((hit) => (
                <button
                  key={hit.chunk_id}
                  type="button"
                  onClick={() => setSelectedChunkId(hit.chunk_id)}
                  className={`w-full rounded-lg border px-4 py-3 text-left transition ${
                    selectedHit?.chunk_id === hit.chunk_id
                      ? "border-primary bg-primary/5"
                      : "border-border-light hover:bg-background-light dark:border-border-dark dark:hover:bg-background-dark"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <strong className="text-sm">{hit.title || hit.doc_id}</strong>
                    <span className="text-xs">score {formatScore(hit.final_score)}</span>
                  </div>
                  <div className="mt-1 text-xs text-text-light-secondary dark:text-dark-secondary">
                    {hit.source_id} | BM25 {formatScore(hit.bm25_score)} | Emb {formatScore(hit.embedding_score)}
                  </div>
                  <p className="mt-2 text-xs text-text-light-secondary dark:text-dark-secondary">
                    {hit.why_relevant || "Relevancia contextual."}
                  </p>
                </button>
              ))}
              {!hits.length && (
                <div className="text-sm text-text-light-secondary dark:text-dark-secondary">
                  Nenhum resultado com evidencia valida.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark">
            <h2 className="font-display text-2xl">Painel de evidencias</h2>
            {selectedHit ? (
              <div className="mt-4 space-y-4 text-sm">
                <div className="rounded-lg border border-border-light p-4 dark:border-border-dark">
                  <div className="text-xs text-text-light-secondary dark:text-dark-secondary">Trecho</div>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{selectedHit.trecho}</p>
                </div>
                <div className="rounded-lg border border-border-light p-4 dark:border-border-dark">
                  <div className="text-xs text-text-light-secondary dark:text-dark-secondary">Citation</div>
                  <pre className="mt-2 overflow-auto text-xs">
{JSON.stringify(selectedCitation || {}, null, 2)}
                  </pre>
                </div>
                <div className="rounded-lg border border-border-light p-4 dark:border-border-dark">
                  <div className="text-xs text-text-light-secondary dark:text-dark-secondary">Por que e relevante</div>
                  <p className="mt-1 text-sm">{selectedHit.why_relevant}</p>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-text-light-secondary dark:text-dark-secondary">
                Selecione um resultado para visualizar as evidencias.
              </p>
            )}
            {result?.answer && (
              <div className="mt-6 rounded-lg border border-border-light p-4 dark:border-border-dark">
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                  Resposta sintetizada (informativa)
                </div>
                <pre className="mt-2 whitespace-pre-wrap text-sm">{result.answer}</pre>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
