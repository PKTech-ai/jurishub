import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { buildQuery, fetchJson } from "../api/client.js";

const jsonHeaders = { "Content-Type": "application/json" };

const statusOptions = [
  { value: "", label: "Todos" },
  { value: "ativo", label: "Ativo" },
  { value: "suspenso", label: "Suspenso" },
  { value: "encerrado", label: "Encerrado" },
];

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default function Cases() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const [caseForm, setCaseForm] = useState({
    title: "",
    cnj: "",
    court: "",
    action_type: "",
    status: "ativo",
    client_id: "",
    tags: "",
  });

  const [oabForm, setOabForm] = useState({
    oab_uf: "",
    oab_número: "",
  });
  const [oabResults, setOabResults] = useState([]);
  const [oabError, setOabError] = useState("");
  const [oabLoading, setOabLoading] = useState(false);

  async function loadCases() {
    setLoading(true);
    setError("");
    try {
      const query = buildQuery({ search, status, page: 1, page_size: 50 });
      const res = await fetchJson(`/api/cases${query}`);
      const items = Array.isArray(res) ? res : res.items || [];
      setCases(items);
    } catch (err) {
      setError(err.message || "Falha ao carregar processos.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCases();
  }, []);

  async function handleCreateCase(event) {
    event.preventDefault();
    if (!caseForm.title.trim()) return;
    const payload = {
      ...caseForm,
      client_id: caseForm.client_id || undefined,
      tags: caseForm.tags ? caseForm.tags.split(",").map((tag) => tag.trim()).filter(Boolean) : [],
    };
    try {
      await fetchJson("/api/cases", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      });
      setCaseForm({
        title: "",
        cnj: "",
        court: "",
        action_type: "",
        status: "ativo",
        client_id: "",
        tags: "",
      });
      await loadCases();
    } catch (err) {
      setError(err.message || "Falha ao criar processo.");
    }
  }

  async function handleDeleteCase(id) {
    if (!window.confirm("Excluir este processo?")) return;
    try {
      await fetchJson(`/api/cases/${id}`, { method: "DELETE" });
      await loadCases();
    } catch (err) {
      setError(err.message || "Falha ao excluir processo.");
    }
  }

  async function handleSearchOab(event) {
    event.preventDefault();
    setOabLoading(true);
    setOabError("");
    try {
      const payload = {
        oab_uf: oabForm.oab_uf.trim(),
        oab_número: oabForm.oab_número.trim(),
      };
      const res = await fetchJson("/api/cases/oab-search", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      });
      setOabResults(res.rows || []);
      if (res.note) setOabError(res.note);
    } catch (err) {
      setOabError(err.message || "Falha ao consultar OAB.");
    } finally {
      setOabLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="reveal" style={{ "--delay": "80ms" }}>
        <h1 className="font-display text-4xl">Processos</h1>
        <p className="mt-2 text-sm text-text-light-secondary dark:text-dark-secondary">
          Central de casos, movimentações e pesquisa por OAB.
        </p>
      </div>
      <div className="color-rail reveal" style={{ "--delay": "120ms" }}></div>

      <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "180ms" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Processos cadastrados</h2>
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              loadCases();
            }}
          >
            <input
              type="text"
              placeholder="Buscar por titulo ou CNJ"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-48 rounded-lg border border-border-light bg-transparent px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="w-36 rounded-lg border border-border-light bg-transparent px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <button className="rounded-lg bg-primary px-3 py-2 text-xs text-white">
              Filtrar
            </button>
          </form>
        </div>

        <div className="mt-5 space-y-3 text-sm">
          {loading && <div className="text-text-light-secondary dark:text-dark-secondary">Carregando...</div>}
          {error && <div className="text-red-500">{error}</div>}
          {!loading && !cases.length && !error && (
            <div className="text-text-light-secondary dark:text-dark-secondary">Nenhum processo encontrado.</div>
          )}
          {cases.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-light px-4 py-3 dark:border-border-dark"
            >
              <div>
                <div className="font-medium">{item.title}</div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                  {item.cnj || "CNJ não informado"} • {item.court || "Tribunal não informado"}
                </div>
                <div className="mt-1 flex flex-wrap gap-2 text-xs text-text-light-secondary dark:text-dark-secondary">
                  <span>Status: {item.status}</span>
                  <span>Tipo: {item.action_type || "-"}</span>
                  <span>Cliente: {item.client_id || "-"}</span>
                  <span>Atualizado em {formatDate(item.created_at)}</span>
                </div>
                {Array.isArray(item.tags) && item.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {item.tags.map((tag) => (
                      <span key={tag} className="badge" data-tone="violet">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <Link
                  to={`/processos/${item.id}`}
                  className="rounded-full border border-border-light px-3 py-1 hover:bg-background-light dark:border-border-dark dark:hover:bg-background-dark"
                >
                  Detalhes
                </Link>
                <button
                  type="button"
                  onClick={() => handleDeleteCase(item.id)}
                  className="rounded-full border border-border-light px-2 py-1 text-red-600 hover:bg-red-50 dark:border-border-dark dark:hover:bg-red-950/30"
                >
                  Excluir
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "220ms" }}>
          <h2 className="font-display text-2xl">Novo processo</h2>
          <form onSubmit={handleCreateCase} className="mt-4 space-y-3">
            <input
              required
              type="text"
              placeholder="Titulo do processo"
              value={caseForm.title}
              onChange={(event) => setCaseForm((prev) => ({ ...prev, title: event.target.value }))}
              className="w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <div className="grid gap-3 md:grid-cols-2">
              <input
                type="text"
                placeholder="CNJ"
                value={caseForm.cnj}
                onChange={(event) => setCaseForm((prev) => ({ ...prev, cnj: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <input
                type="text"
                placeholder="Tribunal"
                value={caseForm.court}
                onChange={(event) => setCaseForm((prev) => ({ ...prev, court: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <input
                type="text"
                placeholder="Tipo de ação (ex: previdenciario)"
                value={caseForm.action_type}
                onChange={(event) => setCaseForm((prev) => ({ ...prev, action_type: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <select
                value={caseForm.status}
                onChange={(event) => setCaseForm((prev) => ({ ...prev, status: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              >
                {statusOptions.filter((option) => option.value).map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <input
                type="number"
                placeholder="ID do cliente"
                value={caseForm.client_id}
                onChange={(event) => setCaseForm((prev) => ({ ...prev, client_id: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
            </div>
            <input
              type="text"
              placeholder="Tags (separadas por virgula)"
              value={caseForm.tags}
              onChange={(event) => setCaseForm((prev) => ({ ...prev, tags: event.target.value }))}
              className="w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <button className="rounded-lg bg-primary px-4 py-2 text-sm text-white">
              Salvar processo
            </button>
          </form>
        </section>

        <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "260ms" }}>
          <h2 className="font-display text-2xl">Consulta OAB</h2>
          <p className="mt-2 text-sm text-text-light-secondary dark:text-dark-secondary">
            Pesquise processos associados a uma OAB (Datajud).
          </p>
          <form onSubmit={handleSearchOab} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                type="text"
                placeholder="UF (ex: SP)"
                value={oabForm.oab_uf}
                onChange={(event) => setOabForm((prev) => ({ ...prev, oab_uf: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <input
                required
                type="text"
                placeholder="Número OAB"
                value={oabForm.oab_número}
                onChange={(event) => setOabForm((prev) => ({ ...prev, oab_número: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
            </div>
            <button className="rounded-lg bg-primary px-4 py-2 text-sm text-white">
              {oabLoading ? "Buscando..." : "Pesquisar"}
            </button>
          </form>
          {oabError && <div className="mt-3 text-sm text-amber-600">{oabError}</div>}
          <div className="mt-4 space-y-3 text-sm">
            {oabResults.map((row, index) => (
              <div key={`${row.númeroProcesso || index}`} className="rounded-lg border border-border-light p-3 dark:border-border-dark">
                <div className="font-medium">{row.númeroProcesso || "Processo sem número"}</div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                  {row.tribunal || row.alias || "Tribunal não informado"}
                </div>
                <div className="mt-1 text-xs text-text-light-secondary dark:text-dark-secondary">
                  {row.classe || "-"} • {row.orgaoJulgador || "-"}
                </div>
                <div className="mt-1 text-xs text-text-light-secondary dark:text-dark-secondary">
                  Ajuizado em {row.dataAjuizamento || "-"}
                </div>
              </div>
            ))}
            {!oabLoading && !oabResults.length && (
              <div className="text-text-light-secondary dark:text-dark-secondary">
                Sem resultados ainda.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
