import { useEffect, useState } from "react";
import { buildQuery, fetchJson } from "../api/client.js";

const jsonHeaders = { "Content-Type": "application/json" };

const statusOptions = [
  { value: "", label: "Todos" },
  { value: "pendente", label: "Pendente" },
  { value: "concluido", label: "Concluido" },
  { value: "atrasado", label: "Atrasado" },
];

const priorityOptions = [
  { value: "normal", label: "Normal" },
  { value: "alta", label: "Alta" },
  { value: "critica", label: "Critica" },
];

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Deadlines() {
  const [deadlines, setDeadlines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    status: "",
    due_from: "",
    due_to: "",
    client_id: "",
    case_id: "",
  });

  const [form, setForm] = useState({
    type: "",
    due_at: "",
    priority: "normal",
    status: "pendente",
    case_id: "",
    client_id: "",
    remind_at: "",
  });

  async function loadDeadlines() {
    setLoading(true);
    setError("");
    try {
      const query = buildQuery({
        status: filters.status,
        due_from: filters.due_from,
        due_to: filters.due_to,
        client_id: filters.client_id,
        case_id: filters.case_id,
        page: 1,
        page_size: 50,
      });
      const res = await fetchJson(`/api/deadlines${query}`);
      const items = Array.isArray(res) ? res : res.items || [];
      setDeadlines(items);
    } catch (err) {
      setError(err.message || "Falha ao carregar prazos.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDeadlines();
  }, []);

  async function handleCreateDeadline(event) {
    event.preventDefault();
    if (!form.type.trim() || !form.due_at) return;
    const payload = {
      ...form,
      case_id: form.case_id || undefined,
      client_id: form.client_id || undefined,
      remind_at: form.remind_at || undefined,
    };
    try {
      await fetchJson("/api/deadlines", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      });
      setForm({
        type: "",
        due_at: "",
        priority: "normal",
        status: "pendente",
        case_id: "",
        client_id: "",
        remind_at: "",
      });
      await loadDeadlines();
    } catch (err) {
      setError(err.message || "Falha ao criar prazo.");
    }
  }

  async function handleDeleteDeadline(id) {
    if (!window.confirm("Excluir este prazo?")) return;
    try {
      await fetchJson(`/api/deadlines/${id}`, { method: "DELETE" });
      await loadDeadlines();
    } catch (err) {
      setError(err.message || "Falha ao excluir prazo.");
    }
  }

  return (
    <div className="space-y-8">
      <div className="reveal" style={{ "--delay": "80ms" }}>
        <h1 className="font-display text-4xl">Prazos</h1>
        <p className="mt-2 text-sm text-text-light-secondary dark:text-dark-secondary">
          Controle de prazos judiciais e lembretes internos.
        </p>
      </div>
      <div className="color-rail reveal" style={{ "--delay": "120ms" }}></div>

      <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "180ms" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Prazos ativos</h2>
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              loadDeadlines();
            }}
          >
            <select
              value={filters.status}
              onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}
              className="w-32 rounded-lg border border-border-light bg-transparent px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <input
              type="date"
              value={filters.due_from}
              onChange={(event) => setFilters((prev) => ({ ...prev, due_from: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="date"
              value={filters.due_to}
              onChange={(event) => setFilters((prev) => ({ ...prev, due_to: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="number"
              placeholder="Cliente ID"
              value={filters.client_id}
              onChange={(event) => setFilters((prev) => ({ ...prev, client_id: event.target.value }))}
              className="w-28 rounded-lg border border-border-light bg-transparent px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="number"
              placeholder="Processo ID"
              value={filters.case_id}
              onChange={(event) => setFilters((prev) => ({ ...prev, case_id: event.target.value }))}
              className="w-28 rounded-lg border border-border-light bg-transparent px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <button className="rounded-lg bg-primary px-3 py-2 text-xs text-white">
              Filtrar
            </button>
          </form>
        </div>

        <div className="mt-5 space-y-3 text-sm">
          {loading && <div className="text-text-light-secondary dark:text-dark-secondary">Carregando...</div>}
          {error && <div className="text-red-500">{error}</div>}
          {!loading && !deadlines.length && !error && (
            <div className="text-text-light-secondary dark:text-dark-secondary">Nenhum prazo encontrado.</div>
          )}
          {deadlines.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-light px-4 py-3 dark:border-border-dark"
            >
              <div>
                <div className="font-medium">{item.type}</div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                  Vencimento: {formatDateTime(item.due_at)}
                </div>
                <div className="mt-1 flex flex-wrap gap-2 text-xs text-text-light-secondary dark:text-dark-secondary">
                  <span>Prioridade: {item.priority}</span>
                  <span>Status: {item.status}</span>
                  <span>Processo: {item.case_id || "-"}</span>
                  <span>Cliente: {item.client_id || "-"}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteDeadline(item.id)}
                className="rounded-full border border-border-light px-2 py-1 text-red-600 hover:bg-red-50 dark:border-border-dark dark:hover:bg-red-950/30"
              >
                Excluir
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "220ms" }}>
        <h2 className="font-display text-2xl">Novo prazo</h2>
        <form onSubmit={handleCreateDeadline} className="mt-4 space-y-3">
          <input
            required
            type="text"
            placeholder="Descrição do prazo"
            value={form.type}
            onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value }))}
            className="w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
          />
          <div className="grid gap-3 md:grid-cols-2">
            <input
              required
              type="datetime-local"
              value={form.due_at}
              onChange={(event) => setForm((prev) => ({ ...prev, due_at: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="datetime-local"
              placeholder="Lembrete"
              value={form.remind_at}
              onChange={(event) => setForm((prev) => ({ ...prev, remind_at: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <select
              value={form.priority}
              onChange={(event) => setForm((prev) => ({ ...prev, priority: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            >
              {priorityOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <select
              value={form.status}
              onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            >
              {statusOptions.filter((option) => option.value).map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Processo ID"
              value={form.case_id}
              onChange={(event) => setForm((prev) => ({ ...prev, case_id: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="number"
              placeholder="Cliente ID"
              value={form.client_id}
              onChange={(event) => setForm((prev) => ({ ...prev, client_id: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
          </div>
          <button className="rounded-lg bg-primary px-4 py-2 text-sm text-white">
            Salvar prazo
          </button>
        </form>
      </section>
    </div>
  );
}
