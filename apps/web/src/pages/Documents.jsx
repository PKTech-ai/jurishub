import { useEffect, useMemo, useState } from "react";
import { fetchJson } from "../api/client.js";

const jsonHeaders = { "Content-Type": "application/json" };

function normalizeFields(fields) {
  return fields.reduce((acc, field) => {
    const key = field.key.trim();
    if (!key) return acc;
    acc[key] = field.value.trim();
    return acc;
  }, {});
}

export default function Documents() {
  const [docs, setDocs] = useState([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsError, setDocsError] = useState("");
  const [docTitle, setDocTitle] = useState("");
  const [docType, setDocType] = useState("");
  const [instructions, setInstructions] = useState("");
  const [baseHtml, setBaseHtml] = useState("");
  const [fields, setFields] = useState([
    { key: "cliente", value: "" },
    { key: "processo", value: "" },
    { key: "descrição", value: "" },
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [draftHtml, setDraftHtml] = useState("");

  const fieldPairs = useMemo(() => normalizeFields(fields), [fields]);

  async function loadDocs() {
    setDocsLoading(true);
    setDocsError("");
    try {
      const res = await fetchJson("/api/documents?page=1&page_size=20");
      setDocs(res.items || []);
    } catch (err) {
      setDocsError(err.message || "Falha ao carregar documentos.");
    } finally {
      setDocsLoading(false);
    }
  }

  useEffect(() => {
    loadDocs();
  }, []);

  function updateField(index, key, value) {
    setFields((prev) =>
      prev.map((field, i) => (i === index ? { ...field, [key]: value } : field)),
    );
  }

  function addField() {
    setFields((prev) => [...prev, { key: "", value: "" }]);
  }

  function removeField(index) {
    setFields((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleGenerate(event) {
    event.preventDefault();
    if (!docType.trim()) return;
    setLoading(true);
    setError("");
    setWarning("");
    try {
      const res = await fetchJson("/api/ai/documents/draft", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          doc_type: docType,
          instructions,
          fields: fieldPairs,
          base_html: baseHtml || undefined,
        }),
      });
      setDraftHtml(res.html || "");
      setWarning(res.warning || "");
    } catch (err) {
      setError(err.message || "Falha ao gerar documento.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveDocument() {
    if (!draftHtml.trim()) return;
    const title = docTitle.trim() || docType.trim() || "Documento";
    setError("");
    try {
      await fetchJson("/api/documents", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          title,
          doc_type: docType || undefined,
          html: draftHtml,
          status: "draft",
        }),
      });
      await loadDocs();
    } catch (err) {
      setError(err.message || "Falha ao salvar documento.");
    }
  }

  async function handleDeleteDocument(id) {
    if (!window.confirm("Excluir este documento?")) return;
    setDocsError("");
    try {
      await fetchJson(`/api/documents/${id}`, { method: "DELETE" });
      await loadDocs();
    } catch (err) {
      setDocsError(err.message || "Falha ao excluir documento.");
    }
  }

  function handleLoadDocument(doc) {
    setDocTitle(doc.title || "");
    setDocType(doc.doc_type || "");
    setDraftHtml(doc.html || "");
  }

  async function handleCopy() {
    if (!draftHtml) return;
    try {
      await navigator.clipboard.writeText(draftHtml);
    } catch {
      setError("Nao foi possivel copiar o HTML.");
    }
  }

  return (
    <div className="space-y-8">
      <div className="reveal" style={{ "--delay": "80ms" }}>
        <h1 className="font-display text-4xl">Documentos</h1>
        <p className="mt-2 text-sm text-text-light-secondary dark:text-dark-secondary">
          Geração inteligente de minutas e documentos legais.
        </p>
      </div>
      <div className="color-rail reveal" style={{ "--delay": "120ms" }}></div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr,1fr]">
        <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "180ms" }}>
          <h2 className="font-display text-2xl">Gerar minuta</h2>
          <form onSubmit={handleGenerate} className="mt-4 space-y-4">
            <div>
              <label className="text-sm">Titulo</label>
              <input
                type="text"
                placeholder="Ex: Petição inicial - Mariana Costa"
                value={docTitle}
                onChange={(event) => setDocTitle(event.target.value)}
                className="mt-2 w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
            </div>
            <div>
              <label className="text-sm">Tipo de documento</label>
              <input
                required
                type="text"
                placeholder="Ex: Petição inicial, contrato, notificação"
                value={docType}
                onChange={(event) => setDocType(event.target.value)}
                className="mt-2 w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
            </div>
            <div>
              <label className="text-sm">Instrucoes</label>
              <textarea
                placeholder="Detalhes adicionais para a IA"
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                className="mt-2 min-h-[120px] w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="text-sm">Campos dinamicos</label>
                <button
                  type="button"
                  onClick={addField}
                  className="rounded-lg border border-border-light px-2 py-1 text-xs hover:bg-background-light dark:border-border-dark dark:hover:bg-background-dark"
                >
                  Adicionar campo
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {fields.map((field, index) => (
                  <div key={`${field.key}-${index}`} className="grid gap-2 sm:grid-cols-[1fr,1fr,auto]">
                    <input
                      type="text"
                      placeholder="Chave"
                      value={field.key}
                      onChange={(event) => updateField(index, "key", event.target.value)}
                      className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
                    />
                    <input
                      type="text"
                      placeholder="Valor"
                      value={field.value}
                      onChange={(event) => updateField(index, "value", event.target.value)}
                      className="rounded-lg border border-border-light bg-transparent px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
                    />
                    <button
                      type="button"
                      onClick={() => removeField(index)}
                      className="rounded-lg border border-border-light px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:border-border-dark dark:hover:bg-red-950/30"
                    >
                      Remover
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <label className="text-sm">HTML base (opcional)</label>
              <textarea
                placeholder="Cole um template HTML se desejar"
                value={baseHtml}
                onChange={(event) => setBaseHtml(event.target.value)}
                className="mt-2 min-h-[120px] w-full rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
              />
            </div>
            <button className="rounded-lg bg-primary px-4 py-2 text-sm text-white">
              {loading ? "Gerando..." : "Gerar documento"}
            </button>
          </form>
          {error && <div className="mt-3 text-sm text-red-500">{error}</div>}
          {warning && <div className="mt-3 text-sm text-amber-600">{warning}</div>}
        </section>

        <section className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "220ms" }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl">Preview</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveDocument}
                className="rounded-lg bg-primary px-3 py-2 text-xs text-white"
              >
                Salvar
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="rounded-lg border border-border-light px-3 py-2 text-xs hover:bg-background-light dark:border-border-dark dark:hover:bg-background-dark"
              >
                Copiar HTML
              </button>
            </div>
          </div>
          <div className="mt-4 space-y-2 text-xs text-text-light-secondary dark:text-dark-secondary">
            {docsLoading && "Carregando documentos..."}
            {docsError && <div className="text-red-500">{docsError}</div>}
            {!docsLoading && !docs.length && !docsError && "Nenhum documento salvo ainda."}
            {!docsLoading && docs.length > 0 && (
              <div className="space-y-2">
                {docs.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between gap-2 rounded-lg border border-border-light px-3 py-2 text-xs dark:border-border-dark">
                    <button
                      type="button"
                      onClick={() => handleLoadDocument(doc)}
                      className="text-left text-sm text-text-light-primary dark:text-text-dark-primary"
                    >
                      {doc.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDocument(doc.id)}
                      className="text-rose-600 hover:text-rose-700"
                    >
                      Excluir
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="mt-4 rounded-lg border border-dashed border-border-light bg-background-light p-4 text-sm text-text-light-secondary dark:border-border-dark dark:bg-background-dark dark:text-dark-secondary">
            {!draftHtml && "Nenhum documento gerado ainda."}
            {draftHtml && (
              <div
                className="prose max-w-none text-text-light-primary dark:prose-invert"
                dangerouslySetInnerHTML={{ __html: draftHtml }}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
