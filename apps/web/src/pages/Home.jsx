import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchJson } from "../api/client.js";

const quickAccess = [
  { to: "/clientes", icon: "group", title: "Clientes", desc: "Base e benefícios" },
  { to: "/processos", icon: "gavel", title: "Processos", desc: "Andamentos e status" },
  { to: "/prazos", icon: "event", title: "Prazos", desc: "Agenda e lembretes" },
  { to: "/financeiro", icon: "account_balance_wallet", title: "Financeiro", desc: "Receitas e inadimplência" },
  { to: "/documentos", icon: "folder", title: "Documentos", desc: "Upload e organização" },
  { to: "/chat", icon: "chat", title: "JULIA (Chat)", desc: "Consulta jurídica" },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const TONE_CYCLE = ["emerald", "sky", "violet"];

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function daysUntil(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((date.getTime() - base.getTime()) / DAY_MS);
}

function toneForDays(days) {
  if (days === null) return "sky";
  if (days <= 3) return "rose";
  if (days <= 7) return "amber";
  return "sky";
}

function pillForDays(days) {
  if (days === null) return "-";
  if (days < 0) return "atrasado";
  if (days === 0) return "hoje";
  if (days === 1) return "1 dia";
  return `${days} dias`;
}

const financeSummary = [
  { label: "Receitas confirmadas", value: "R$ 28.300" },
  { label: "Despesas projetadas", value: "R$ 11.200" },
  { label: "Saldo estimado", value: "R$ 17.100" },
  { label: "Inadimplencia", value: "R$ 6.900", tone: "rose" },
];

const recentDocuments = [
  { title: "Contrato de honorarios", meta: "Mariana Costa - PDF" },
  { title: "Petição inicial", meta: "Proc. 1047782-47.2025.4.01.1320" },
  { title: "Comprovante de pagamento", meta: "Financeiro - IMG" },
];

export default function Home() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stats, setStats] = useState({
    clients: 0,
    cases: 0,
    deadlines: 0,
    deadlinesSoon: 0,
    leads: 0,
    ticketsOpen: 0,
  });
  const [recentClients, setRecentClients] = useState([]);
  const [recentCases, setRecentCases] = useState([]);
  const [upcomingDeadlines, setUpcomingDeadlines] = useState([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [
          clientsRes,
          casesRes,
          deadlinesRes,
          leadsRes,
          ticketsOpenRes,
        ] = await Promise.all([
          fetchJson("/api/crm/clients?page=1&page_size=6"),
          fetchJson("/api/cases?page=1&page_size=6"),
          fetchJson("/api/deadlines?page=1&page_size=60"),
          fetchJson("/api/crm/leads?page=1&page_size=1"),
          fetchJson("/api/tickets?status=aberto&page=1&page_size=1"),
        ]);

        if (!active) return;

        const clientsList = clientsRes.items || [];
        const casesList = Array.isArray(casesRes) ? casesRes : casesRes.items || [];
        const deadlinesList = Array.isArray(deadlinesRes) ? deadlinesRes : deadlinesRes.items || [];

        const activeDeadlines = deadlinesList.filter((item) => item.status !== "concluido");
        const soonDeadlines = activeDeadlines.filter((item) => {
          const days = daysUntil(item.due_at);
          return days !== null && days <= 7 && days >= 0;
        });

        const upcoming = activeDeadlines
          .filter((item) => item.due_at)
          .sort((a, b) => new Date(a.due_at) - new Date(b.due_at))
          .slice(0, 3)
          .map((item) => {
            const days = daysUntil(item.due_at);
            const metaParts = [formatDate(item.due_at)];
            if (item.case_id) metaParts.unshift(`Processo ${item.case_id}`);
            if (item.client_id) metaParts.unshift(`Cliente ${item.client_id}`);
            return {
              title: item.type || "Prazo",
              meta: metaParts.join(" - "),
              tone: toneForDays(days),
              pill: pillForDays(days),
            };
          });

        setUpcomingDeadlines(upcoming);
        setRecentClients(clientsList.slice(0, 3));
        setRecentCases(casesList.slice(0, 3));
        setStats({
          clients: clientsRes.total ?? clientsList.length,
          cases: casesList.length,
          deadlines: deadlinesList.length,
          deadlinesSoon: soonDeadlines.length,
          leads: leadsRes.total ?? 0,
          ticketsOpen: ticketsOpenRes.total ?? 0,
        });
      } catch (err) {
        if (active) setError(err.message || "Falha ao carregar dados.");
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(
    () => [
      {
        label: "Clientes ativos",
        value: loading ? "..." : stats.clients,
        note: "Clientes cadastrados",
        gradient: "linear-gradient(135deg, #2563eb, #22d3ee)",
      },
      {
        label: "Processos ativos",
        value: loading ? "..." : stats.cases,
        note: "Total de processos",
        gradient: "linear-gradient(135deg, #14b8a6, #22c55e)",
      },
      {
        label: "Prazos em 7 dias",
        value: loading ? "..." : stats.deadlinesSoon,
        note: "Prazos próximos",
        gradient: "linear-gradient(135deg, #f97316, #facc15)",
      },
      {
        label: "Prazos cadastrados",
        value: loading ? "..." : stats.deadlines,
        note: "Todos os prazos",
        gradient: "linear-gradient(135deg, #f43f5e, #fb7185)",
      },
      {
        label: "Leads em pipeline",
        value: loading ? "..." : stats.leads,
        note: "Leads registrados",
        gradient: "linear-gradient(135deg, #6366f1, #8b5cf6)",
      },
      {
        label: "Tickets abertos",
        value: loading ? "..." : stats.ticketsOpen,
        note: "Atendimento pendente",
        gradient: "linear-gradient(135deg, #0ea5e9, #22d3ee)",
      },
    ],
    [loading, stats],
  );

  const recentUpdates = useMemo(
    () =>
      recentCases.map((item) => ({
        title: item.title || `Processo ${item.id}`,
        meta: `Criado em ${formatDate(item.created_at)}`,
      })),
    [recentCases],
  );

  const newClients = useMemo(
    () =>
      recentClients.map((client, index) => ({
        name: client.name,
        tone: TONE_CYCLE[index % TONE_CYCLE.length],
        tag: client.email ? "Contato" : "Cliente",
      })),
    [recentClients],
  );

  const chatStats = useMemo(
    () => [
      {
        label: "Tickets abertos",
        tone: "sky",
        value: loading ? "..." : `${stats.ticketsOpen} abertos`,
      },
      {
        label: "Leads em pipeline",
        tone: "amber",
        value: loading ? "..." : `${stats.leads} leads`,
      },
      {
        label: "Prazos próximos",
        tone: "rose",
        value: loading ? "..." : `${stats.deadlinesSoon} em 7 dias`,
      },
    ],
    [loading, stats],
  );

  return (
    <div className="space-y-8">
      <div className="reveal flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between" style={{ "--delay": "80ms" }}>
        <div>
          <h1 className="font-display text-3xl">Início JurisHUB</h1>
          <p className="mt-2 text-sm text-text-light-secondary dark:text-dark-secondary">
            Mapa rapido dos modulos e acessos do portal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/dashboard"
            className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-white shadow-softsm hover:bg-primary-dark"
          >
            Abrir dashboard
          </Link>
          <Link
            to="/chat"
            className="inline-flex items-center rounded-md border border-border-light px-4 py-2 text-sm font-medium hover:bg-background-light dark:border-border-dark dark:hover:bg-background-dark"
          >
            Abrir JULIA
          </Link>
        </div>
      </div>
      <div className="color-rail reveal" style={{ "--delay": "120ms" }}></div>
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      <section className="reveal rounded-xl border border-border-light bg-card-light p-5 shadow-softsm dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "140ms" }}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-2xl">Acesso rapido</h2>
          <span className="text-xs text-text-light-secondary dark:text-dark-secondary">
            Clique para abrir os modulos principais
          </span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {quickAccess.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center justify-between gap-3 rounded-lg border border-border-light px-4 py-3 hover:bg-background-light dark:border-border-dark dark:hover:bg-background-dark"
            >
              <div className="flex items-center gap-3">
                <span className="material-icons-outlined text-base text-text-light-secondary dark:text-dark-secondary">
                  {item.icon}
                </span>
                <div>
                  <div className="font-medium">{item.title}</div>
                  <div className="text-xs text-text-light-secondary dark:text-dark-secondary">{item.desc}</div>
                </div>
              </div>
              <span className="material-icons-outlined text-sm text-text-light-secondary">
                arrow_forward
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        {kpis.map((card, index) => (
          <div
            key={card.label}
            className="kpi-card reveal rounded-xl p-5 text-white shadow-soft"
            style={{ "--delay": `${160 + index * 40}ms`, background: card.gradient }}
          >
            <div className="text-xs uppercase tracking-wide opacity-80">{card.label}</div>
            <div className="mt-3 text-3xl font-medium">{card.value}</div>
            <div className="mt-3 text-xs opacity-80">{card.note}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="reveal rounded-xl border border-border-light bg-card-light p-5 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "160ms" }}>
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl">Próximos prazos</h3>
            <span className="badge" data-tone="rose">Alta prioridade</span>
          </div>
          <div className="soft-divider my-4"></div>
          <div className="space-y-4 text-sm">
            {loading && upcomingDeadlines.length === 0 && (
              <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                Carregando prazos...
              </div>
            )}
            {!loading && upcomingDeadlines.length === 0 && (
              <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                Nenhum prazo encontrado.
              </div>
            )}
            {upcomingDeadlines.map((item) => (
              <div key={item.title} className="flex items-start justify-between">
                <div>
                  <div className="font-medium">{item.title}</div>
                  <div className="text-xs text-text-light-secondary dark:text-dark-secondary">{item.meta}</div>
                </div>
                <span className="badge" data-tone={item.tone}>{item.pill}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="reveal rounded-xl border border-border-light bg-card-light p-5 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "200ms" }}>
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl">Financeiro do mês</h3>
            <span className="badge" data-tone="emerald">Saudavel</span>
          </div>
          <div className="soft-divider my-4"></div>
          <div className="space-y-4 text-sm">
            {financeSummary.map((item) => (
              <div key={item.label} className="flex items-center justify-between">
                <span>{item.label}</span>
                {item.tone ? (
                  <span className="badge" data-tone={item.tone}>{item.value}</span>
                ) : (
                  <span className="font-medium">{item.value}</span>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="reveal rounded-xl border border-border-light bg-card-light p-5 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "240ms" }}>
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl">Documentos recentes</h3>
            <span className="badge" data-tone="sky">5 novos</span>
          </div>
          <div className="soft-divider my-4"></div>
          <div className="space-y-4 text-sm">
            {recentDocuments.map((item) => (
              <div key={item.title}>
                <div className="font-medium">{item.title}</div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">{item.meta}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="reveal rounded-xl border border-border-light bg-card-light p-5 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "280ms" }}>
          <h3 className="font-display text-2xl">Últimos andamentos</h3>
          <div className="mt-4 space-y-4 text-sm">
            {loading && recentUpdates.length === 0 && (
              <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                Carregando processos...
              </div>
            )}
            {!loading && recentUpdates.length === 0 && (
              <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                Nenhum processo recente.
              </div>
            )}
            {recentUpdates.map((item) => (
              <div key={item.title}>
                <div className="font-medium">{item.title}</div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">{item.meta}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="reveal rounded-xl border border-border-light bg-card-light p-5 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "320ms" }}>
          <h3 className="font-display text-2xl">Clientes novos</h3>
          <div className="mt-4 space-y-4 text-sm">
            {loading && newClients.length === 0 && (
              <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                Carregando clientes...
              </div>
            )}
            {!loading && newClients.length === 0 && (
              <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                Nenhum cliente cadastrado.
              </div>
            )}
            {newClients.map((client) => (
              <div key={client.name} className="flex items-center justify-between">
                <span>{client.name}</span>
                <span className="badge" data-tone={client.tone}>{client.tag}</span>
              </div>
            ))}
          </div>
          <div className="soft-divider my-4"></div>
          <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
            {loading ? "Carregando leads..." : `${stats.leads} leads aguardando análise inicial.`}
          </div>
        </section>

        <section className="reveal rounded-xl border border-border-light bg-card-light p-5 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "360ms" }}>
          <h3 className="font-display text-2xl">Chat e notificações</h3>
          <div className="mt-4 space-y-4 text-sm">
            {chatStats.map((item) => (
              <div key={item.label} className="flex items-center justify-between">
                <span>{item.label}</span>
                <span className="badge" data-tone={item.tone}>{item.value}</span>
              </div>
            ))}
          </div>
          <div className="soft-divider my-4"></div>
          <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
            {loading ? "Atualizando dados..." : "Atualizado agora."}
          </div>
        </section>
      </div>

      <section className="reveal rounded-xl border border-border-light bg-card-light p-5 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "400ms" }}>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="font-display text-2xl">Atalhos rapidos</h3>
            <p className="text-sm text-text-light-secondary dark:text-dark-secondary">
              Acesso direto aos modulos principais.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm font-medium">
            <Link to="/clientes" className="rounded-full bg-primary px-4 py-2 text-white shadow-softsm">
              Clientes
            </Link>
            {[
              { to: "/processos", label: "Processos" },
              { to: "/prazos", label: "Prazos" },
              { to: "/financeiro", label: "Financeiro" },
              { to: "/documentos", label: "Documentos" },
              { to: "/chat", label: "Chat" },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="rounded-full bg-background-light px-4 py-2 dark:bg-background-dark"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
