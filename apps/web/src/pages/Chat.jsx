import { useEffect, useRef, useState } from "react";
import { fetchJson } from "../api/client.js";

const jsonHeaders = { "Content-Type": "application/json" };

const initialMessages = [
  {
    role: "assistant",
    content: "Olá! Eu sou a JULIA (Juridico e Legal IA). Em que posso ajudar hoje?",
  },
];

function normalizeLabel(value) {
  if (!value) return "-";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    const items = value
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          return item.descrição || item.nome || "";
        }
        return "";
      })
      .filter(Boolean);
    return items.length ? items.slice(0, 3).join(", ") : "-";
  }
  if (typeof value === "object") {
    return value.descrição || value.nome || "-";
  }
  return String(value);
}

function formatMovementDate(value) {
  if (!value) return "data não informada";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDatajud(datajud) {
  if (!datajud || !datajud.found) return null;
  return {
    número: datajud.número_processo,
    classe: normalizeLabel(datajud.classe),
    assunto: normalizeLabel(datajud.assunto),
    orgao: normalizeLabel(datajud.orgao_julgador),
    data: datajud.data_ajuizamento,
    movimentos: Array.isArray(datajud.movimentos) ? datajud.movimentos : [],
  };
}

function renderAssistantContent(content) {
  if (!content) return null;
  const lines = String(content).split("\n");
  const nodes = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trimEnd();
    if (!line) {
      nodes.push(<div key={`sp-${i}`} className="h-2" />);
      continue;
    }
    if (line.startsWith("Resumo:") || line.startsWith("Movimentações") || line.startsWith("Próximos passos:") || line.startsWith("Aviso profissional:")) {
      nodes.push(
        <div key={`h-${i}`} className="text-sm font-semibold text-text-light-primary dark:text-text-dark-primary">
          {line}
        </div>,
      );
      continue;
    }
    const next = lines[i + 1]?.trim() || "";
    const next2 = lines[i + 2]?.trim() || "";
    const hasLegacy = next.startsWith("O que apareceu:") && next2.startsWith("Em linguagem simples:");
    const hasNew = next.startsWith("Movimentação:") && next2.startsWith("O que significa:");
    if (line.startsWith("- ") && (hasLegacy || hasNew)) {
      const dataLine = line.replace("- ", "");
      const rawLine = lines[i + 1].trim();
      const simpleLine = lines[i + 2].trim();
      const rawText = rawLine
        .replace("O que apareceu:", "")
        .replace("Movimentação:", "")
        .trim();
      const simpleText = simpleLine
        .replace("Em linguagem simples:", "")
        .replace("O que significa:", "")
        .trim();
      const dateValue = dataLine.replace(/^\d+\)\s*Data:\s*/i, "").trim();
      nodes.push(
        <div key={`mov-${i}`} className="rounded-lg border border-border-light/80 bg-background-light/60 p-3 text-xs shadow-soft dark:border-border-dark/80 dark:bg-background-dark/60">
          <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wide text-text-light-secondary dark:text-dark-secondary">
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">Mov.</span>
            <span>{formatMovementDate(dateValue)}</span>
          </div>
          <div className="mt-2 text-sm font-semibold text-text-light-primary dark:text-text-dark-primary">
            {rawText || "Movimentação não informada"}
          </div>
          <div className="mt-1">
            <span className="text-text-light-secondary dark:text-dark-secondary">Movimentação:</span>{" "}
            <span>{rawText || "Nao informado."}</span>
          </div>
          <div className="mt-1">
            <span className="text-text-light-secondary dark:text-dark-secondary">O que significa:</span>{" "}
            <span>{simpleText || "Este registro indica uma etapa do processo. Se desejar, posso explicar em detalhes."}</span>
          </div>
        </div>,
      );
      i += 2;
      continue;
    }
    if (line.startsWith("- ")) {
      nodes.push(
        <div key={`li-${i}`} className="flex gap-2 text-sm">
          <span className="text-text-light-secondary dark:text-dark-secondary">•</span>
          <span>{line.replace("- ", "")}</span>
        </div>,
      );
      continue;
    }
    nodes.push(
      <div key={`p-${i}`} className="text-sm">
        {line}
      </div>,
    );
  }
  return <div className="space-y-2">{nodes}</div>;
}

export default function Chat() {
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [datajudInfo, setDatajudInfo] = useState(null);
  const [threadId, setThreadId] = useState(null);
  const [threads, setThreads] = useState([]);
  const [threadsLoading, setThreadsLoading] = useState(true);
  const [threadsError, setThreadsError] = useState("");
  const [historyEnabled, setHistoryEnabled] = useState(
    () => localStorage.getItem("chat_history") === "true",
  );
  const [threadLoading, setThreadLoading] = useState(true);
  const scrollRef = useRef(null);

  useEffect(() => {
    localStorage.setItem("chat_history", historyEnabled ? "true" : "false");
  }, [historyEnabled]);

  useEffect(() => {
    let active = true;
    async function loadThreads() {
      setThreadsLoading(true);
      setThreadsError("");
      try {
        const res = await fetchJson("/api/chat/threads?limit=20");
        if (!active) return;
        setThreads(res.items || []);
      } catch (err) {
        if (active) setThreadsError(err.message || "Falha ao carregar conversas.");
      } finally {
        if (active) setThreadsLoading(false);
      }
    }
    loadThreads();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function ensureThread() {
      if (threadId || threadsLoading) return;
      setThreadLoading(true);
      try {
        const stored = localStorage.getItem("chat_thread_id");
        if (stored) {
          const parsed = Number(stored);
          if (Number.isFinite(parsed)) {
            setThreadId(parsed);
            return;
          }
        }
        if (threads.length > 0) {
          setThreadId(threads[0].id);
          localStorage.setItem("chat_thread_id", String(threads[0].id));
          return;
        }
        const thread = await fetchJson("/api/chat/threads", {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ title: "Conversa JULIA" }),
        });
        if (!active) return;
        setThreadId(thread.id);
        setThreads((prev) => [thread, ...prev]);
        localStorage.setItem("chat_thread_id", String(thread.id));
      } catch (err) {
        if (active) setError(err.message || "Falha ao iniciar conversa.");
      } finally {
        if (active) setThreadLoading(false);
      }
    }
    ensureThread();
    return () => {
      active = false;
    };
  }, [threadId, threads, threadsLoading]);

  useEffect(() => {
    if (!historyEnabled && threadId) {
      setMessages(initialMessages);
      setDatajudInfo(null);
    }
  }, [historyEnabled, threadId]);

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      if (!historyEnabled || !threadId) return;
      try {
        const res = await fetchJson(`/api/chat/threads/${threadId}/messages`);
        if (!active) return;
        const items = res.items || [];
        if (items.length === 0) {
          setMessages(initialMessages);
          return;
        }
        setMessages(items.map((msg) => ({ role: msg.role, content: msg.content })));
      } catch (err) {
        if (active) setError(err.message || "Falha ao carregar histórico.");
      }
    }
    loadHistory();
    return () => {
      active = false;
    };
  }, [historyEnabled, threadId]);

  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loading]);

  async function handleSend(event) {
    event.preventDefault();
    if (!input.trim() || loading || threadLoading) return;
    const userMessage = { role: "user", content: input.trim() };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);
    setError("");

    try {
      const history = historyEnabled
        ? messages.map((msg) => ({ role: msg.role, content: msg.content }))
        : [];
      if (threadId) {
        await fetchJson(`/api/chat/threads/${threadId}/messages`, {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ role: "user", content: userMessage.content }),
        });
      }
      const res = await fetchJson("/api/ai/chat/reply", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          message: userMessage.content,
          history,
        }),
      });
      const assistantMessage = { role: "assistant", content: res.reply || "" };
      setMessages((prev) => [...prev, assistantMessage]);
      if (threadId) {
        await fetchJson(`/api/chat/threads/${threadId}/messages`, {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ role: "assistant", content: assistantMessage.content }),
        });
      }
      setDatajudInfo(formatDatajud(res.datajud));
    } catch (err) {
      setError(err.message || "Falha ao gerar resposta.");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Desculpe, ocorreu um erro ao processar sua mensagem.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function handleNewThread() {
    setError("");
    setLoading(false);
    setDatajudInfo(null);
    setMessages(initialMessages);
    try {
      const thread = await fetchJson("/api/chat/threads", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ title: "Conversa JULIA" }),
      });
      setThreadId(thread.id);
      setThreads((prev) => [thread, ...prev]);
      localStorage.setItem("chat_thread_id", String(thread.id));
    } catch (err) {
      setError(err.message || "Falha ao criar nova conversa.");
    }
  }

  async function handleSelectThread(id) {
    setError("");
    setThreadId(id);
    localStorage.setItem("chat_thread_id", String(id));
  }

  async function handleDeleteThread(id) {
    if (!window.confirm("Excluir esta conversa?")) return;
    setThreadsError("");
    try {
      await fetchJson(`/api/chat/threads/${id}`, { method: "DELETE" });
      setThreads((prev) => prev.filter((thread) => thread.id !== id));
      if (threadId === id) {
        setThreadId(null);
        localStorage.removeItem("chat_thread_id");
        setMessages(initialMessages);
      }
    } catch (err) {
      setThreadsError(err.message || "Falha ao excluir conversa.");
    }
  }

  const threadLabel = (thread) => thread.title || `Conversa #${thread.id}`;

  return (
    <div className="space-y-8">
      <div className="reveal" style={{ "--delay": "80ms" }}>
        <h1 className="font-display text-4xl">JULIA</h1>
        <p className="mt-2 text-sm text-text-light-secondary dark:text-dark-secondary">
          Assistente jurídica com IA e consulta ao Datajud.
        </p>
      </div>
      <div className="color-rail reveal" style={{ "--delay": "120ms" }}></div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr,1fr]">
        <section className="reveal flex flex-col rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "180ms" }}>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">Chat</h2>
            <span className="text-xs text-text-light-secondary dark:text-dark-secondary">
              {threadLoading ? "Iniciando..." : loading ? "Digitando..." : "Online"}
            </span>
          </div>
          <div
            ref={scrollRef}
            className="mt-4 flex-1 space-y-3 overflow-y-auto rounded-lg border border-border-light bg-background-light p-4 text-sm dark:border-border-dark dark:bg-background-dark"
            style={{ minHeight: "320px", maxHeight: "520px" }}
          >
            {messages.map((msg, index) => (
              <div
                key={`${msg.role}-${index}`}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2 ${
                    msg.role === "user"
                      ? "bg-primary text-white"
                      : "bg-card-light text-text-light-primary dark:bg-card-dark dark:text-text-dark-primary"
                  }`}
                >
                  {msg.role === "assistant" ? renderAssistantContent(msg.content) : msg.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="max-w-[80%] rounded-2xl bg-card-light px-4 py-2 text-text-light-secondary dark:bg-card-dark dark:text-dark-secondary">
                  Pensando...
                </div>
              </div>
            )}
          </div>
          <form onSubmit={handleSend} className="mt-4 flex items-center gap-3">
            <input
              type="text"
              placeholder="Digite sua mensagem..."
              value={input}
              onChange={(event) => setInput(event.target.value)}
              disabled={loading || threadLoading}
              className="flex-1 rounded-lg border border-border-light bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary dark:border-border-dark"
            />
            <button
              disabled={loading || threadLoading}
              className="rounded-lg bg-primary px-4 py-2 text-sm text-white disabled:opacity-60"
            >
              Enviar
            </button>
          </form>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-text-light-secondary dark:text-dark-secondary">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={historyEnabled}
                onChange={(event) => setHistoryEnabled(event.target.checked)}
                className="rounded border-border-light dark:border-border-dark bg-background-light dark:bg-background-dark"
              />
              <span>Carregar histórico</span>
            </label>
            <button
              type="button"
              onClick={handleNewThread}
              className="rounded-lg border border-border-light px-3 py-2 text-xs hover:bg-background-light dark:border-border-dark dark:hover:bg-background-dark"
            >
              Nova conversa
            </button>
          </div>
          {error && <div className="mt-3 text-sm text-red-500">{error}</div>}
          <div className="mt-3 text-xs text-text-light-secondary dark:text-dark-secondary">
            A resposta da JULIA não substitui orientação profissional.
          </div>
        </section>

        <aside className="reveal rounded-xl border border-border-light bg-card-light p-6 shadow-soft dark:border-border-dark dark:bg-card-dark" style={{ "--delay": "220ms" }}>
          <div className="space-y-6">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl">Conversas</h2>
                <button
                  type="button"
                  onClick={handleNewThread}
                  className="rounded-lg border border-border-light px-2 py-1 text-xs hover:bg-background-light dark:border-border-dark dark:hover:bg-background-dark"
                >
                  Nova
                </button>
              </div>
              <div className="mt-4 space-y-2 text-xs text-text-light-secondary dark:text-dark-secondary">
                {threadsLoading && "Carregando conversas..."}
                {threadsError && <div className="text-red-500">{threadsError}</div>}
                {!threadsLoading && threads.length === 0 && !threadsError && "Nenhuma conversa registrada."}
                {threads.map((thread) => (
                  <div
                    key={thread.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                      threadId === thread.id
                        ? "border-primary bg-primary/10 text-text-light-primary dark:border-primary"
                        : "border-border-light dark:border-border-dark"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectThread(thread.id)}
                      className="text-left text-xs text-text-light-primary dark:text-text-dark-primary"
                    >
                      {threadLabel(thread)}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteThread(thread.id)}
                      className="text-rose-600 hover:text-rose-700"
                    >
                      excluir
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-display text-2xl">Atalhos rapidos</h2>
              <div className="mt-4 space-y-2 text-sm">
                {[
                  "Explique o que é um benefício por incapacidade temporária.",
                  "Quais são os passos básicos para entrar com ação previdenciária?",
                  "Tenho dúvidas sobre revisão tributária. Pode explicar de forma simples?",
                  "Meu processo tem número 0000000-00.0000.0.00.0000. Quero as movimentações e o que significam.",
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setInput(prompt)}
                    className="w-full rounded-lg border border-border-light px-3 py-2 text-left text-xs hover:bg-background-light dark:border-border-dark dark:hover:bg-background-dark"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-display text-2xl">Contexto Datajud</h2>
              <div className="mt-4 space-y-3 text-sm text-text-light-secondary dark:text-dark-secondary">
                {!datajudInfo && (
                  <div>
                    Nenhuma consulta Datajud detectada. Informe um número de processo (CNJ) na conversa para obter dados.
                  </div>
                )}
                {datajudInfo && (
                  <div className="space-y-3">
                    <div>
                      <div className="text-xs uppercase tracking-wide">Processo</div>
                      <div className="font-medium text-text-light-primary dark:text-text-dark-primary">
                        {datajudInfo.número || "-"}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs uppercase tracking-wide">Classe</div>
                      <div>{datajudInfo.classe}</div>
                    </div>
                    <div>
                      <div className="text-xs uppercase tracking-wide">Assunto</div>
                      <div>{datajudInfo.assunto}</div>
                    </div>
                    <div>
                      <div className="text-xs uppercase tracking-wide">Orgao julgador</div>
                      <div>{datajudInfo.orgao}</div>
                    </div>
                    <div>
                      <div className="text-xs uppercase tracking-wide">Ajuizamento</div>
                      <div>{datajudInfo.data || "-"}</div>
                    </div>
                    {datajudInfo.movimentos.length > 0 && (
                      <div>
                        <div className="text-xs uppercase tracking-wide">Movimentações</div>
                        <ul className="mt-2 space-y-2 text-xs">
                          {datajudInfo.movimentos.slice(0, 5).map((mov, index) => (
                            <li key={`${mov.data}-${index}`}>
                              <span className="font-medium">{mov.data || "-"}</span>
                              <span className="ml-2">{mov.descrição || "-"}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div>
              <h2 className="font-display text-2xl">Especialidades</h2>
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <span className="badge" data-tone="sky">Tributario</span>
                <span className="badge" data-tone="emerald">Previdenciario</span>
                <span className="badge" data-tone="rose">Penal</span>
                <span className="badge" data-tone="violet">Civil</span>
                <span className="badge" data-tone="amber">Trabalhista</span>
              </div>
            </div>

            <div className="text-xs text-text-light-secondary dark:text-dark-secondary">
              Dica: informe detalhes como tribunal, vara ou assunto para respostas mais precisas.
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
