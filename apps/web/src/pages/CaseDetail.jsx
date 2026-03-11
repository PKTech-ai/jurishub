import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { fetchJson } from "../api/client.js";

const jsonHeaders = { "Content-Type": "application/json" };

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

export default function CaseDetail() {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const [caseItem, setCaseItem] = useState(null);
  const [updates, setUpdates] = useState([]);
  const [checklist, setChecklist] = useState(null);
  const [checklistError, setChecklistError] = useState("");
  const [templates, setTemplates] = useState([]);
  const [templateSelection, setTemplateSelection] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updateForm, setUpdateForm] = useState({ description: "", date: "" });

  async function loadCase() {
    setLoading(true);
    setError("");
    try {
      const [caseRes, updateRes] = await Promise.all([
        fetchJson(`/api/cases/${caseId}`),
        fetchJson(`/api/cases/${caseId}/updates`),
      ]);
      setCaseItem(caseRes);
      setUpdates(Array.isArray(updateRes) ? updateRes : updateRes.items || []);
    } catch (err) {
      setError(err.message || "Falha ao carregar processo.");
    } finally {
      setLoading(false);
    }
  }

  async function loadChecklist(actionType) {
    setChecklistError("");
    try {
      const [checklistRes, templateRes] = await Promise.all([
        fetchJson(`/api/cases/${caseId}/checklist`),
        fetchJson(`/api/checklists/templates${actionType ? `?action_type=${encodeURIComponent(actionType)}` : ""}`),
      ]);
      setChecklist(checklistRes);
      setTemplates(Array.isArray(templateRes) ? templateRes : []);
      if (templateRes?.length && !templateSelection) {
        setTemplateSelection(String(templateRes[0].id));
      }
    } catch (err) {
      setChecklistError(err.message || "Falha ao carregar checklist.");
    }
  }

  useEffect(() => {
    loadCase();
  }, [caseId]);

  useEffect(() => {
    if (!caseItem) return;
    loadChecklist(caseItem.action_type || "");
  }, [caseItem?.id, caseItem?.action_type]);

  async function handleAddUpdate(event) {
    event.preventDefault();
    if (!updateForm.description.trim()) return;
    try {
      await fetchJson(`/api/cases/${caseId}/updates`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          description: updateForm.description,
          date: updateForm.date || undefined,
        }),
      });
      setUpdateForm({ description: "", date: "" });
      await loadCase();
    } catch (err) {
      setError(err.message || "Falha ao adicionar atualização.");
    }
  }

  async function handleApplyTemplate() {
    if (!templateSelection) return;
    setChecklistError("");
    try {
      await fetchJson(`/api/cases/${caseId}/checklist/apply`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          template_id: Number(templateSelection),
        }),
      });
      await loadChecklist(caseItem?.action_type || "");
    } catch (err) {
      setChecklistError(err.message || "Falha ao aplicar checklist.");
    }
  }

  async function handleToggleItem(item) {
    try {
      await fetchJson(`/api/cases/${caseId}/checklist/${item.id}`, {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ done: !item.done }),
      });
      await loadChecklist(caseItem?.action_type || "");
    } catch (err) {
      setChecklistError(err.message || "Falha ao atualizar item.");
    }
  }

  return (
    <div className="space-y-8">
      <div className="reveal" style={{ "--delay": "80ms" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-4xl">Detalhes do processo</h1>
            <p className="mt-2 text-sm text-text-light-secondary dark:text-dark-secondary">
              Acompanhe movimentações e dados essenciais do caso.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="rounded-lg border border-border-light px-3 py-2 text-xs hover:bg-background-light dark:border-border-dark dark:hover:bg-background-dark"
            >
              Voltar
            </button>
            <Link
              to="/processos"
              className="rounded-lg bg-primary px-3 py-2 text-xs text-white"
            >
              Ver lista
            </Link>
          </div>
        </div>
      </div>
      <div className="color-rail reveal" style={{ "--delay": "120ms" }}></div>

      {loading && <div className="text-text-light-secondary dark:text-dark-secondary">Carregando...</div>}
      {error && <div className="text-red-500">{error}</div>}

      {caseItem && (
        <div className="grid gap-6 lg:grid-cols-[2fr,1fr]">
          <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "180ms" }}>
            <h2 className="font-display text-2xl">{caseItem.title}</h2>
            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">CNJ</div>
                <div className="font-medium">{caseItem.cnj || "-"}</div>
              </div>
              <div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">Tribunal</div>
                <div className="font-medium">{caseItem.court || "-"}</div>
              </div>
              <div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">Tipo de ação</div>
                <div className="font-medium">{caseItem.action_type || "-"}</div>
              </div>
              <div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">Status</div>
                <div className="font-medium capitalize">{caseItem.status || "-"}</div>
              </div>
              <div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">Cliente ID</div>
                <div className="font-medium">{caseItem.client_id || "-"}</div>
              </div>
              <div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">Responsável</div>
                <div className="font-medium">{caseItem.responsible_user_id || "-"}</div>
              </div>
              <div>
                <div className="text-xs text-text-light-secondary dark:text-dark-secondary">Criado em</div>
                <div className="font-medium">{formatDateTime(caseItem.created_at)}</div>
              </div>
            </div>
            {Array.isArray(caseItem.tags) && caseItem.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {caseItem.tags.map((tag) => (
                  <span key={tag} className="badge" data-tone="violet">
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-8">
              <h3 className="font-display text-xl">Movimentações</h3>
              <div className="mt-4 space-y-3 text-sm">
                {updates.length === 0 && (
                  <div className="text-text-light-secondary dark:text-dark-secondary">
                    Nenhuma movimentação registrada.
                  </div>
                )}
                {updates.map((update) => (
                  <div
                    key={update.id}
                    className="rounded-lg border border-border-light p-4 dark:border-border-dark"
                  >
                    <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
                      {formatDateTime(update.date)}
                    </div>
                    <div className="mt-1 font-medium">{update.description}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <div className="space-y-6">
            <aside className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "220ms" }}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl">Checklist do processo</h3>
                {checklist && (
                  <span className="text-xs text-text-light-secondary dark:text-dark-secondary">
                    {checklist.done}/{checklist.total}
                  </span>
                )}
              </div>
              {checklistError && <div className="mt-3 text-sm text-red-500">{checklistError}</div>}
              {checklist && (
                <>
                  <div className="mt-3 text-xs text-text-light-secondary dark:text-dark-secondary">
                    Tipo: {checklist.action_type || caseItem.action_type || "-"}
                  </div>
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs text-text-light-secondary dark:text-dark-secondary">
                      <span>Progresso</span>
                      <span>{checklist.progress}%</span>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-border-light/60 dark:bg-border-dark/60">
                      <div
                        className="h-2 rounded-full bg-primary transition-all"
                        style={{ width: `${checklist.progress}%` }}
                      />
                    </div>
                  </div>
                  <div className="mt-4 space-y-2 text-sm">
                    {checklist.items?.length ? (
                      checklist.items.map((item) => (
                        <label key={item.id} className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={item.done}
                            onChange={() => handleToggleItem(item)}
                            className="mt-1"
                          />
                          <span className={item.done ? "line-through text-text-light-secondary dark:text-dark-secondary" : ""}>
                            {item.label}
                          </span>
                        </label>
                      ))
                    ) : (
                      <div className="text-text-light-secondary dark:text-dark-secondary">
                        Nenhum checklist aplicado.
                      </div>
                    )}
                  </div>
                </>
              )}
              {templates.length > 0 && (
                <div className="mt-4 space-y-2">
                  <select
                    value={templateSelection}
                    onChange={(event) => setTemplateSelection(event.target.value)}
                    className="w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
                  >
                    {templates.map((template) => (
                      <option key={template.id} value={template.id}>
                        {template.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleApplyTemplate}
                    className="w-full rounded-lg border border-border-light px-3 py-2 text-xs hover:bg-background-light dark:border-border-dark dark:hover:bg-background-dark"
                  >
                    Aplicar checklist
                  </button>
                </div>
              )}
            </aside>

            <aside className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "240ms" }}>
              <h3 className="font-display text-xl">Nova movimentação</h3>
              <form onSubmit={handleAddUpdate} className="mt-4 space-y-3">
                <input
                  type="datetime-local"
                  value={updateForm.date}
                  onChange={(event) => setUpdateForm((prev) => ({ ...prev, date: event.target.value }))}
                  className="w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
                />
                <textarea
                  required
                  placeholder="Descrição da movimentação"
                  value={updateForm.description}
                  onChange={(event) => setUpdateForm((prev) => ({ ...prev, description: event.target.value }))}
                  className="min-h-[140px] w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
                />
                <button className="w-full rounded-lg bg-primary px-4 py-2 text-sm text-white">
                  Registrar
                </button>
              </form>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
