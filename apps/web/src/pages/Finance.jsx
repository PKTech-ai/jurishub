import { useEffect, useMemo, useState } from "react";
import { fetchJson } from "../api/client.js";

const gradientPalette = [
  "linear-gradient(90deg, #22c55e, #10b981)",
  "linear-gradient(90deg, #f97316, #f59e0b)",
  "linear-gradient(90deg, #60a5fa, #2563eb)",
  "linear-gradient(90deg, #a855f7, #8b5cf6)",
  "linear-gradient(90deg, #f43f5e, #fb7185)",
];

const summaryGradients = [
  "linear-gradient(135deg, #22c55e, #16a34a)",
  "linear-gradient(135deg, #f97316, #f59e0b)",
  "linear-gradient(135deg, #f43f5e, #e11d48)",
  "linear-gradient(135deg, #6366f1, #8b5cf6)",
];

const statusLabel = {
  open: { label: "Em aberto", tone: "sky" },
  scheduled: { label: "Agendado", tone: "amber" },
  paid: { label: "Pago", tone: "emerald" },
  overdue: { label: "Em atraso", tone: "rose" },
};

const typeLabel = {
  receivable: "A receber",
  payable: "A pagar",
};

function formatMoney(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(num);
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default function Finance() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState({
    receivable: { total: 0, count: 0 },
    payable: { total: 0, count: 0 },
    overdue: { total: 0, count: 0 },
    received_month: { total: 0, count: 0 },
  });
  const [entries, setEntries] = useState([]);
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [summaryRes, entriesRes, categoriesRes] = await Promise.all([
          fetchJson("/api/finance/summary"),
          fetchJson("/api/finance/entries?page=1&page_size=6"),
          fetchJson("/api/finance/categories"),
        ]);
        if (!active) return;
        setSummary(summaryRes);
        setEntries(entriesRes.items || []);
        setCategories(categoriesRes.items || []);
      } catch (err) {
        if (active) setError(err.message || "Falha ao carregar financeiro.");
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
        label: "A receber",
        value: loading ? "..." : formatMoney(summary.receivable.total),
        note: `${summary.receivable.count || 0} lancamentos`,
        gradient: summaryGradients[0],
      },
      {
        label: "A pagar",
        value: loading ? "..." : formatMoney(summary.payable.total),
        note: `${summary.payable.count || 0} lancamentos`,
        gradient: summaryGradients[1],
      },
      {
        label: "Em atraso",
        value: loading ? "..." : formatMoney(summary.overdue.total),
        note: `${summary.overdue.count || 0} lancamentos`,
        gradient: summaryGradients[2],
      },
      {
        label: "Recebido no mes",
        value: loading ? "..." : formatMoney(summary.received_month.total),
        note: `${summary.received_month.count || 0} pagamentos`,
        gradient: summaryGradients[3],
      },
    ],
    [loading, summary],
  );

  const rows = useMemo(
    () =>
      entries.map((entry) => {
        const status = statusLabel[entry.status] || { label: entry.status || "-", tone: "sky" };
        return {
          id: entry.id,
          type: typeLabel[entry.type] || entry.type || "-",
          title: entry.title,
          due: formatDate(entry.due_at),
          value: formatMoney(entry.amount),
          status: status.label,
          tone: status.tone,
        };
      }),
    [entries],
  );

  const categoryRows = useMemo(
    () =>
      categories.map((item, index) => ({
        label: item.label,
        percent: item.percent,
        total: item.total,
        gradient: gradientPalette[index % gradientPalette.length],
      })),
    [categories],
  );

  return (
    <div className="space-y-8">
      <div className="reveal" style={{ "--delay": "80ms" }}>
        <h2 className="font-display text-3xl">Financeiro</h2>
        <p className="text-sm text-text-light-secondary dark:text-dark-secondary">
          Visão geral de receitas, despesas e inadimplência.
        </p>
      </div>
      <div className="color-rail reveal" style={{ "--delay": "120ms" }}></div>
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        {kpis.map((card, index) => (
          <div
            key={card.label}
            className="kpi-card reveal rounded-xl p-5 text-white shadow-soft"
            style={{ "--delay": `${140 + index * 40}ms`, background: card.gradient }}
          >
            <div className="text-xs uppercase tracking-wide opacity-80">{card.label}</div>
            <div className="mt-3 text-3xl font-medium">{card.value}</div>
            <div className="mt-3 text-xs opacity-80">{card.note}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div
          className="reveal overflow-hidden rounded-xl border border-border-light bg-card-light shadow-soft dark:border-border-dark dark:bg-card-dark xl:col-span-2"
          style={{ "--delay": "180ms" }}
        >
          <table className="w-full text-sm">
            <thead className="bg-background-light text-text-light-secondary dark:bg-background-dark dark:text-dark-secondary">
              <tr>
                <th className="px-4 py-3 text-left">Tipo</th>
                <th className="px-4 py-3 text-left">Cliente / Processo</th>
                <th className="px-4 py-3 text-left">Vencimento</th>
                <th className="px-4 py-3 text-left">Valor</th>
                <th className="px-4 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && !loading && (
                <tr className="border-t border-border-light dark:border-border-dark">
                  <td className="px-4 py-4 text-text-light-secondary dark:text-dark-secondary" colSpan={5}>
                    Nenhum lancamento encontrado.
                  </td>
                </tr>
              )}
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-border-light dark:border-border-dark">
                  <td className="px-4 py-3">{row.type}</td>
                  <td className="px-4 py-3">{row.title}</td>
                  <td className="px-4 py-3">{row.due}</td>
                  <td className="px-4 py-3">{row.value}</td>
                  <td className="px-4 py-3">
                    <span className="badge" data-tone={row.tone}>
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <aside
          className="reveal rounded-xl border border-border-light bg-card-light p-5 shadow-soft dark:border-border-dark dark:bg-card-dark"
          style={{ "--delay": "220ms" }}
        >
          <h3 className="font-display text-2xl">Categorias</h3>
          <div className="mt-4 space-y-4 text-sm">
            {categoryRows.length === 0 && !loading && (
              <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                Nenhuma categoria cadastrada.
              </div>
            )}
            {categoryRows.map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs">
                  <span>{item.label}</span>
                  <span>{item.percent}%</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-background-light dark:bg-background-dark">
                  <div className="h-2 rounded-full" style={{ width: `${item.percent}%`, background: item.gradient }}></div>
                </div>
                <div className="mt-1 text-[0.65rem] text-text-light-secondary dark:text-dark-secondary">
                  {formatMoney(item.total)}
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
