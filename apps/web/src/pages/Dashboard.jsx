import { useEffect, useState } from "react";
import { fetchJson } from "../api/client.js";

export default function Dashboard() {
  const [stats, setStats] = useState({
    clients: 0,
    cases: 0,
    deadlines: 0,
    tickets: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [clientsRes, casesRes, deadlinesRes, ticketsRes] = await Promise.all([
          fetchJson("/api/crm/clients?page=1&page_size=1"),
          fetchJson("/api/cases?page_size=200"),
          fetchJson("/api/deadlines?page_size=200"),
          fetchJson("/api/tickets?page=1&page_size=1"),
        ]);
        if (!active) return;
        const caseItems = Array.isArray(casesRes) ? casesRes : casesRes.items || [];
        const deadlineItems = Array.isArray(deadlinesRes) ? deadlinesRes : deadlinesRes.items || [];
        setStats({
          clients: clientsRes.total ?? clientsRes.items?.length ?? 0,
          cases: caseItems.length,
          deadlines: deadlineItems.length,
          tickets: ticketsRes.total ?? ticketsRes.items?.length ?? 0,
        });
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-8">
      <div className="reveal" style={{ "--delay": "80ms" }}>
        <h2 className="font-display text-3xl">Dashboard</h2>
        <p className="text-sm text-text-light-secondary dark:text-dark-secondary">
          Visão geral do escritório e dos principais indicadores.
        </p>
      </div>
      <div className="color-rail reveal" style={{ "--delay": "120ms" }}></div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Clientes", value: stats.clients, tone: "sky" },
          { label: "Processos", value: stats.cases, tone: "violet" },
          { label: "Prazos", value: stats.deadlines, tone: "amber" },
          { label: "Tickets", value: stats.tickets, tone: "emerald" },
        ].map((card, idx) => (
          <div
            key={card.label}
            className="kpi-card reveal rounded-xl border border-border-light bg-card-light p-5 shadow-soft dark:border-border-dark dark:bg-card-dark"
            style={{ "--delay": `${140 + idx * 40}ms` }}
          >
            <div className="text-xs uppercase tracking-wide text-text-light-secondary dark:text-dark-secondary">
              {card.label}
            </div>
            <div className="mt-3 flex items-center justify-between">
              <span className="font-display text-3xl">
                {loading ? "..." : card.value}
              </span>
              <span className="badge" data-tone={card.tone}>
                {loading ? "Carregando" : "Atualizado"}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "220ms" }}>
          <h3 className="font-display text-2xl">Resumo operacional</h3>
          <p className="mt-3 text-sm text-text-light-secondary dark:text-dark-secondary">
            Acompanhe a distribuição de tarefas e organize prioridades da semana.
          </p>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span>Processos ativos</span>
              <span className="font-medium">{loading ? "..." : stats.cases}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Prazos em aberto</span>
              <span className="font-medium">{loading ? "..." : stats.deadlines}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Chamados pendentes</span>
              <span className="font-medium">{loading ? "..." : stats.tickets}</span>
            </div>
          </div>
        </div>

        <div className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "260ms" }}>
          <h3 className="font-display text-2xl">Próximas ações</h3>
          <ul className="mt-4 space-y-3 text-sm text-text-light-secondary dark:text-dark-secondary">
            <li>Revise prazos criticos e sinalize prioridades da equipe.</li>
            <li>Atualize processos com movimentações recentes.</li>
            <li>Concentre o atendimento em tickets com status pendente.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
