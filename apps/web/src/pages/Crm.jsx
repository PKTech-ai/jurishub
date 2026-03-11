import { useEffect, useMemo, useState } from "react";
import { buildQuery, fetchJson } from "../api/client.js";

const jsonHeaders = { "Content-Type": "application/json" };

const leadStatuses = [
  { value: "", label: "Todos" },
  { value: "novo", label: "Novo" },
  { value: "contato", label: "Contato" },
  { value: "qualificado", label: "Qualificado" },
  { value: "convertido", label: "Convertido" },
  { value: "perdido", label: "Perdido" },
];

const leadStages = [
  { value: "", label: "Todas" },
  { value: "triagem", label: "Triagem" },
  { value: "followup", label: "Follow-up" },
  { value: "proposta", label: "Proposta" },
  { value: "fechamento", label: "Fechamento" },
];

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default function Crm() {
  const [clients, setClients] = useState([]);
  const [leads, setLeads] = useState([]);
  const [activities, setActivities] = useState([]);
  const [clientLoading, setClientLoading] = useState(true);
  const [leadLoading, setLeadLoading] = useState(true);
  const [activityLoading, setActivityLoading] = useState(true);
  const [clientError, setClientError] = useState("");
  const [leadError, setLeadError] = useState("");
  const [activityError, setActivityError] = useState("");

  const [clientSearch, setClientSearch] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const [leadStatus, setLeadStatus] = useState("");
  const [leadStage, setLeadStage] = useState("");

  const [clientForm, setClientForm] = useState({
    name: "",
    doc: "",
    phone: "",
    email: "",
    address: "",
    notes: "",
  });
  const [leadForm, setLeadForm] = useState({
    name: "",
    email: "",
    phone: "",
    source: "",
    status: "novo",
    stage: "",
    assigned_user_id: "",
    client_id: "",
    notes: "",
  });
  const [activityForm, setActivityForm] = useState({
    lead_id: "",
    client_id: "",
    type: "nota",
    summary: "",
    occurred_at: "",
  });

  const stats = useMemo(
    () => ({
      clients: clients.length,
      leads: leads.length,
      activities: activities.length,
    }),
    [clients, leads, activities],
  );

  async function loadClients() {
    setClientLoading(true);
    setClientError("");
    try {
      const query = buildQuery({ search: clientSearch, page: 1, page_size: 50 });
      const res = await fetchJson(`/api/crm/clients${query}`);
      setClients(res.items || []);
    } catch (err) {
      setClientError(err.message || "Falha ao carregar clientes.");
    } finally {
      setClientLoading(false);
    }
  }

  async function loadLeads() {
    setLeadLoading(true);
    setLeadError("");
    try {
      const query = buildQuery({
        search: leadSearch,
        status: leadStatus,
        stage: leadStage,
        page: 1,
        page_size: 50,
      });
      const res = await fetchJson(`/api/crm/leads${query}`);
      setLeads(res.items || []);
    } catch (err) {
      setLeadError(err.message || "Falha ao carregar leads.");
    } finally {
      setLeadLoading(false);
    }
  }

  async function loadActivities() {
    setActivityLoading(true);
    setActivityError("");
    try {
      const res = await fetchJson("/api/crm/activities");
      setActivities(Array.isArray(res) ? res : res.items || res);
    } catch (err) {
      setActivityError(err.message || "Falha ao carregar atividades.");
    } finally {
      setActivityLoading(false);
    }
  }

  useEffect(() => {
    loadClients();
    loadLeads();
    loadActivities();
  }, []);

  async function handleCreateClient(event) {
    event.preventDefault();
    if (!clientForm.name.trim()) return;
    try {
      await fetchJson("/api/crm/clients", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(clientForm),
      });
      setClientForm({
        name: "",
        doc: "",
        phone: "",
        email: "",
        address: "",
        notes: "",
      });
      await loadClients();
    } catch (err) {
      setClientError(err.message || "Falha ao criar cliente.");
    }
  }

  async function handleDeleteClient(id) {
    if (!window.confirm("Excluir este cliente?")) return;
    try {
      await fetchJson(`/api/crm/clients/${id}`, { method: "DELETE" });
      await loadClients();
    } catch (err) {
      setClientError(err.message || "Falha ao excluir cliente.");
    }
  }

  async function handleCreateLead(event) {
    event.preventDefault();
    if (!leadForm.name.trim()) return;
    const payload = {
      ...leadForm,
      assigned_user_id: leadForm.assigned_user_id || undefined,
      client_id: leadForm.client_id || undefined,
      stage: leadForm.stage || undefined,
    };
    try {
      await fetchJson("/api/crm/leads", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      });
      setLeadForm({
        name: "",
        email: "",
        phone: "",
        source: "",
        status: "novo",
        stage: "",
        assigned_user_id: "",
        client_id: "",
        notes: "",
      });
      await loadLeads();
    } catch (err) {
      setLeadError(err.message || "Falha ao criar lead.");
    }
  }

  async function handleConvertLead(id) {
    try {
      await fetchJson(`/api/crm/leads/${id}/convert`, { method: "POST" });
      await loadLeads();
      await loadClients();
    } catch (err) {
      setLeadError(err.message || "Falha ao converter lead.");
    }
  }

  async function handleDeleteLead(id) {
    if (!window.confirm("Excluir este lead?")) return;
    try {
      await fetchJson(`/api/crm/leads/${id}`, { method: "DELETE" });
      await loadLeads();
    } catch (err) {
      setLeadError(err.message || "Falha ao excluir lead.");
    }
  }

  async function handleCreateActivity(event) {
    event.preventDefault();
    if (!activityForm.summary.trim()) return;
    const payload = {
      ...activityForm,
      lead_id: activityForm.lead_id || undefined,
      client_id: activityForm.client_id || undefined,
      occurred_at: activityForm.occurred_at || undefined,
    };
    try {
      await fetchJson("/api/crm/activities", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      });
      setActivityForm({
        lead_id: "",
        client_id: "",
        type: "nota",
        summary: "",
        occurred_at: "",
      });
      await loadActivities();
    } catch (err) {
      setActivityError(err.message || "Falha ao criar atividade.");
    }
  }

  return (
    <div className="space-y-8">
      <div className="reveal" style={{ "--delay": "80ms" }}>
        <h1 className="font-display text-4xl">Clientes</h1>
        <p className="mt-2 text-sm text-text-light-secondary dark:text-dark-secondary">
          Gestao de clientes, leads e atividades comerciais.
        </p>
      </div>
      <div className="color-rail reveal" style={{ "--delay": "120ms" }}></div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Clientes ativos", value: stats.clients, tone: "sky" },
          { label: "Leads em pipeline", value: stats.leads, tone: "amber" },
          { label: "Atividades recentes", value: stats.activities, tone: "emerald" },
        ].map((card, index) => (
          <div
            key={card.label}
            className="reveal rounded-xl border border-border-light bg-card-light p-5 shadow-soft dark:border-border-dark dark:bg-card-dark"
            style={{ "--delay": `${140 + index * 40}ms` }}
          >
            <div className="text-xs uppercase tracking-wide text-text-light-secondary dark:text-dark-secondary">
              {card.label}
            </div>
            <div className="mt-3 flex items-center justify-between">
              <span className="font-display text-2xl">{card.value}</span>
              <span className="badge" data-tone={card.tone}>Atualizado</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "220ms" }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl">Clientes</h2>
            <form
              className="flex w-full max-w-xs items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                loadClients();
              }}
            >
              <input
                type="text"
                placeholder="Buscar por nome, email ou doc"
                value={clientSearch}
                onChange={(event) => setClientSearch(event.target.value)}
                className="w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <button className="rounded-lg bg-primary px-3 py-2 text-xs text-white">
                Buscar
              </button>
            </form>
          </div>

          <div className="mt-5 space-y-3 text-sm">
            {clientLoading && <div className="text-text-light-secondary dark:text-dark-secondary">Carregando...</div>}
            {clientError && <div className="text-red-500">{clientError}</div>}
            {!clientLoading && !clients.length && !clientError && (
              <div className="text-text-light-secondary dark:text-dark-secondary">Nenhum cliente cadastrado.</div>
            )}
            {clients.map((client) => (
              <div
                key={client.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-light px-4 py-3 dark:border-border-dark"
              >
                <div>
                  <div className="font-medium">{client.name}</div>
                  <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                    {client.email || client.phone || "Sem contato"}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-full border border-border-light px-2 py-1 dark:border-border-dark">
                    {client.doc || "Sem doc"}
                  </span>
                  <span className="text-text-light-secondary dark:text-dark-secondary">
                    {formatDate(client.created_at)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteClient(client.id)}
                    className="rounded-full border border-border-light px-2 py-1 text-red-600 hover:bg-red-50 dark:border-border-dark dark:hover:bg-red-950/30"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateClient} className="mt-6 space-y-3">
            <h3 className="font-display text-lg">Novo cliente</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <input
                required
                type="text"
                placeholder="Nome completo"
                value={clientForm.name}
                onChange={(event) => setClientForm((prev) => ({ ...prev, name: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <input
                type="text"
                placeholder="Documento"
                value={clientForm.doc}
                onChange={(event) => setClientForm((prev) => ({ ...prev, doc: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <input
                type="text"
                placeholder="Telefone"
                value={clientForm.phone}
                onChange={(event) => setClientForm((prev) => ({ ...prev, phone: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <input
                type="email"
                placeholder="Email"
                value={clientForm.email}
                onChange={(event) => setClientForm((prev) => ({ ...prev, email: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
            </div>
            <input
              type="text"
              placeholder="Endereco"
              value={clientForm.address}
              onChange={(event) => setClientForm((prev) => ({ ...prev, address: event.target.value }))}
              className="w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <textarea
              placeholder="Observações"
              value={clientForm.notes}
              onChange={(event) => setClientForm((prev) => ({ ...prev, notes: event.target.value }))}
              className="min-h-[90px] w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <button className="rounded-lg bg-primary px-4 py-2 text-sm text-white">
              Salvar cliente
            </button>
          </form>
        </section>

        <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "260ms" }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl">Leads</h2>
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                loadLeads();
              }}
            >
              <input
                type="text"
                placeholder="Buscar lead"
                value={leadSearch}
                onChange={(event) => setLeadSearch(event.target.value)}
                className="w-40 rounded-lg border border-border-light bg-transparent px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <select
                value={leadStatus}
                onChange={(event) => setLeadStatus(event.target.value)}
                className="w-32 rounded-lg border border-border-light bg-transparent px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              >
                {leadStatuses.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <select
                value={leadStage}
                onChange={(event) => setLeadStage(event.target.value)}
                className="w-32 rounded-lg border border-border-light bg-transparent px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              >
                {leadStages.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <button className="rounded-lg bg-primary px-3 py-2 text-xs text-white">
                Filtrar
              </button>
            </form>
          </div>

          <div className="mt-5 space-y-3 text-sm">
            {leadLoading && <div className="text-text-light-secondary dark:text-dark-secondary">Carregando...</div>}
            {leadError && <div className="text-red-500">{leadError}</div>}
            {!leadLoading && !leads.length && !leadError && (
              <div className="text-text-light-secondary dark:text-dark-secondary">Nenhum lead encontrado.</div>
            )}
            {leads.map((lead) => (
              <div
                key={lead.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-light px-4 py-3 dark:border-border-dark"
              >
                <div>
                  <div className="font-medium">{lead.name}</div>
                  <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                    {lead.email || lead.phone || "Sem contato"}
                  </div>
                  <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                    Status: {lead.status || "novo"} • Etapa: {lead.stage || "-"}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleConvertLead(lead.id)}
                    className="rounded-full bg-primary px-3 py-1 text-white"
                  >
                    Converter
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteLead(lead.id)}
                    className="rounded-full border border-border-light px-2 py-1 text-red-600 hover:bg-red-50 dark:border-border-dark dark:hover:bg-red-950/30"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateLead} className="mt-6 space-y-3">
            <h3 className="font-display text-lg">Novo lead</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <input
                required
                type="text"
                placeholder="Nome"
                value={leadForm.name}
                onChange={(event) => setLeadForm((prev) => ({ ...prev, name: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <input
                type="text"
                placeholder="Fonte"
                value={leadForm.source}
                onChange={(event) => setLeadForm((prev) => ({ ...prev, source: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <input
                type="email"
                placeholder="Email"
                value={leadForm.email}
                onChange={(event) => setLeadForm((prev) => ({ ...prev, email: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <input
                type="text"
                placeholder="Telefone"
                value={leadForm.phone}
                onChange={(event) => setLeadForm((prev) => ({ ...prev, phone: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <select
                value={leadForm.status}
                onChange={(event) => setLeadForm((prev) => ({ ...prev, status: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              >
                {leadStatuses.filter((option) => option.value).map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <select
                value={leadForm.stage}
                onChange={(event) => setLeadForm((prev) => ({ ...prev, stage: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              >
                <option value="">Etapa</option>
                {leadStages.filter((option) => option.value).map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <input
                type="number"
                placeholder="ID cliente (opcional)"
                value={leadForm.client_id}
                onChange={(event) => setLeadForm((prev) => ({ ...prev, client_id: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
              <input
                type="number"
                placeholder="ID responsável"
                value={leadForm.assigned_user_id}
                onChange={(event) => setLeadForm((prev) => ({ ...prev, assigned_user_id: event.target.value }))}
                className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
            </div>
            <textarea
              placeholder="Observações"
              value={leadForm.notes}
              onChange={(event) => setLeadForm((prev) => ({ ...prev, notes: event.target.value }))}
              className="min-h-[90px] w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <button className="rounded-lg bg-primary px-4 py-2 text-sm text-white">
              Salvar lead
            </button>
          </form>
        </section>
      </div>

      <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "320ms" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Atividades</h2>
          <span className="text-xs text-text-light-secondary dark:text-dark-secondary">
            {activityLoading ? "Carregando..." : `${activities.length} registros`}
          </span>
        </div>
        {activityError && <div className="mt-3 text-sm text-red-500">{activityError}</div>}
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {activities.slice(0, 8).map((activity) => (
            <div
              key={activity.id}
              className="rounded-lg border border-border-light p-4 text-sm dark:border-border-dark"
            >
              <div className="flex items-center justify-between text-xs text-text-light-secondary dark:text-dark-secondary">
                <span>Tipo: {activity.type}</span>
                <span>{formatDate(activity.occurred_at)}</span>
              </div>
              <div className="mt-2 font-medium">{activity.summary}</div>
              <div className="mt-1 text-xs text-text-light-secondary dark:text-dark-secondary">
                Lead {activity.lead_id || "-"} • Cliente {activity.client_id || "-"}
              </div>
            </div>
          ))}
          {!activityLoading && !activities.length && (
            <div className="text-sm text-text-light-secondary dark:text-dark-secondary">
              Nenhuma atividade registrada ainda.
            </div>
          )}
        </div>

        <form onSubmit={handleCreateActivity} className="mt-6 space-y-3">
          <h3 className="font-display text-lg">Registrar atividade</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <input
              type="number"
              placeholder="Lead ID (opcional)"
              value={activityForm.lead_id}
              onChange={(event) => setActivityForm((prev) => ({ ...prev, lead_id: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="number"
              placeholder="Cliente ID (opcional)"
              value={activityForm.client_id}
              onChange={(event) => setActivityForm((prev) => ({ ...prev, client_id: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="text"
              placeholder="Tipo (nota, chamada, email)"
              value={activityForm.type}
              onChange={(event) => setActivityForm((prev) => ({ ...prev, type: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <input
              type="datetime-local"
              placeholder="Data"
              value={activityForm.occurred_at}
              onChange={(event) => setActivityForm((prev) => ({ ...prev, occurred_at: event.target.value }))}
              className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
          </div>
          <textarea
            required
            placeholder="Resumo da atividade"
            value={activityForm.summary}
            onChange={(event) => setActivityForm((prev) => ({ ...prev, summary: event.target.value }))}
            className="min-h-[90px] w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
          />
          <button className="rounded-lg bg-primary px-4 py-2 text-sm text-white">
            Salvar atividade
          </button>
        </form>
      </section>
    </div>
  );
}
