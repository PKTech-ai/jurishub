import { useEffect, useState } from "react";
import { buildQuery, fetchJson } from "../api/client.js";

const jsonHeaders = { "Content-Type": "application/json" };

const statusOptions = [
  { value: "", label: "Todos" },
  { value: "aberto", label: "Aberto" },
  { value: "pendente", label: "Pendente" },
  { value: "em_andamento", label: "Em andamento" },
  { value: "resolvido", label: "Resolvido" },
  { value: "fechado", label: "Fechado" },
];

const priorityOptions = [
  { value: "normal", label: "Normal" },
  { value: "alta", label: "Alta" },
  { value: "urgente", label: "Urgente" },
];

const channelOptions = [
  { value: "web", label: "Web" },
  { value: "email", label: "Email" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "telefone", label: "Telefone" },
];

function formatDate(value) {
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

export default function Atendimento() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    status: "",
    client_id: "",
    assigned_user_id: "",
  });

  const [form, setForm] = useState({
    subject: "",
    status: "aberto",
    priority: "normal",
    channel: "web",
    client_id: "",
    assigned_user_id: "",
    thread_id: "",
  });

  async function loadTickets() {
    setLoading(true);
    setError("");
    try {
      const query = buildQuery({
        status: filters.status,
        client_id: filters.client_id,
        assigned_user_id: filters.assigned_user_id,
        page: 1,
        page_size: 50,
      });
      const res = await fetchJson(`/api/tickets${query}`);
      const items = Array.isArray(res) ? res : res.items || [];
      setTickets(items);
    } catch (err) {
      setError(err.message || "Falha ao carregar tickets.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTickets();
  }, []);

  async function handleCreateTicket(event) {
    event.preventDefault();
    if (!form.subject.trim()) return;
    const payload = {
      ...form,
      client_id: form.client_id || undefined,
      assigned_user_id: form.assigned_user_id || undefined,
      thread_id: form.thread_id || undefined,
    };
    try {
      await fetchJson("/api/tickets", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      });
      setForm({
        subject: "",
        status: "aberto",
        priority: "normal",
        channel: "web",
        client_id: "",
        assigned_user_id: "",
        thread_id: "",
      });
      await loadTickets();
    } catch (err) {
      setError(err.message || "Falha ao criar ticket.");
    }
  }

  async function handleDeleteTicket(id) {
    if (!window.confirm("Excluir este ticket?")) return;
    try {
      await fetchJson(`/api/tickets/${id}`, { method: "DELETE" });
      await loadTickets();
    } catch (err) {
      setError(err.message || "Falha ao excluir ticket.");
    }
  }

  return (
    <div className="space-y-8">
      <div className="reveal" style={{ "--delay": "80ms" }}>
        <h1 className="font-display text-4xl">Atendimento</h1>
        <p className="mt-2 text-sm text-text-light-secondary dark:text-dark-secondary">
          Gerencie tickets, filas e acompanhamento de solicitações.
        </p>
      </div>
      <div className="color-rail reveal" style={{ "--delay": "120ms" }}></div>

      <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "180ms" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Tickets</h2>
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              loadTickets();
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
              type="number"
              placeholder="Cliente ID"
              value={filters.client_id}
              onChange={(event) => setFilters((prev) => ({ ...prev, client_id: event.target.value }))}
              className="w-28 rounded-lg border border-border-light bg-transparent px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="number"
              placeholder="Responsável"
              value={filters.assigned_user_id}
              onChange={(event) => setFilters((prev) => ({ ...prev, assigned_user_id: event.target.value }))}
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
          {!loading && !tickets.length && !error && (
            <div className="text-text-light-secondary dark:text-dark-secondary">Nenhum ticket encontrado.</div>
          )}
          {tickets.map((ticket) => (
            <div
              key={ticket.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-light px-4 py-3 dark:border-border-dark"
            >
              <div>
                <div className="font-medium">{ticket.subject}</div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                  Cliente: {ticket.client_id || "-"} • Canal: {ticket.channel} • Prioridade: {ticket.priority}
                </div>
                <div className="mt-1 text-xs text-text-light-secondary dark:text-dark-secondary">
                  Status: {ticket.status} • Criado em {formatDate(ticket.created_at)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteTicket(ticket.id)}
                className="rounded-full border border-border-light px-2 py-1 text-red-600 hover:bg-red-50 dark:border-border-dark dark:hover:bg-red-950/30"
              >
                Excluir
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "220ms" }}>
        <h2 className="font-display text-2xl">Novo ticket</h2>
        <form onSubmit={handleCreateTicket} className="mt-4 space-y-3">
          <input
            required
            type="text"
            placeholder="Assunto"
            value={form.subject}
            onChange={(event) => setForm((prev) => ({ ...prev, subject: event.target.value }))}
            className="w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
          />
          <div className="grid gap-3 md:grid-cols-2">
            <select
              value={form.status}
              onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            >
              {statusOptions.filter((option) => option.value).map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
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
              value={form.channel}
              onChange={(event) => setForm((prev) => ({ ...prev, channel: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            >
              {channelOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Cliente ID"
              value={form.client_id}
              onChange={(event) => setForm((prev) => ({ ...prev, client_id: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="number"
              placeholder="Responsável ID"
              value={form.assigned_user_id}
              onChange={(event) => setForm((prev) => ({ ...prev, assigned_user_id: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="number"
              placeholder="Thread ID"
              value={form.thread_id}
              onChange={(event) => setForm((prev) => ({ ...prev, thread_id: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
          </div>
          <button className="rounded-lg bg-primary px-4 py-2 text-sm text-white">
            Salvar ticket
          </button>
        </form>
      </section>
    </div>
  );
}
