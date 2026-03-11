import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import logo from "../assets/Logo_SVG.svg";
import soLogo from "../assets/SO_Logo.PNG";

const navLinks = [
  { label: "Produto", href: "#produto" },
  { label: "Como funciona", href: "#como-funciona" },
  { label: "Cases", href: "#cases" },
  { label: "Preços", href: "#precos" },
  { label: "FAQ", href: "#faq" },
];

const whyCards = [
  {
    title: "Visão única do escritório",
    copy: "Tudo conectado: clientes, processos, prazos, documentos e financeiro.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
        <path
          d="M4 12h16M12 4v16"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    title: "JULIA traduz o jurídico",
    copy: "Movimentações claras, resumo objetivo e próximos passos sem juridiquês.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
        <path
          d="M6 8h12M6 12h8M6 16h10"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    title: "Prazos sem surpresa",
    copy: "Alertas inteligentes e checklists por área para manter o ritmo.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
        <path
          d="M7 4v3M17 4v3M5 9h14M7 13h5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    title: "Fluxo comercial alinhado",
    copy: "Leads, atividades e conversões acompanhados com contexto.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
        <path
          d="M6 14l4-4 3 3 5-5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
];

const featureBlocks = [
  {
    title: "Clientes e CRM integrados",
    copy:
      "Dados completos, histórico de interações e benefícios sugeridos para conduzir o cliente com clareza.",
    bullets: ["Leads com contexto", "Atividades e follow-ups", "Perfil completo"],
    tone: "from-[#e9ebff] via-white/90 to-transparent",
  },
  {
    title: "Processos e prazos com linha do tempo",
    copy:
      "Checklist por área, movimentações explicadas e alertas que respeitam a urgência real.",
    bullets: ["Linha do tempo clara", "Prazos destacados", "Resumo automático"],
    tone: "from-[#eef0ff] via-white/90 to-transparent",
  },
  {
    title: "Documentos com pedidos em destaque",
    copy:
      "Minutas com IA, anexos organizados e visão imediata do que foi solicitado.",
    bullets: ["Minutas inteligentes", "Pedidos visíveis", "Assinatura pronta"],
    tone: "from-[#f1f2ff] via-white/90 to-transparent",
  },
  {
    title: "Atendimento e financeiro no mesmo ritmo",
    copy:
      "Tickets e receitas caminham juntos, com status claro e categorias que fazem sentido.",
    bullets: ["Fila priorizada", "Receitas previstas", "Sem planilhas soltas"],
    tone: "from-[#ecebff] via-white/90 to-transparent",
  },
];

const caseFilters = ["Todos", "IA", "Automação", "RPA", "BI"];
const caseCards = [
  {
    title: "Triagem de atendimento",
    problem: "Demora para classificar novas demandas.",
    result: "+42% de velocidade",
    tag: "IA",
  },
  {
    title: "Prazos em ordem",
    problem: "Alertas espalhados e pouco confiáveis.",
    result: "-60% de atrasos",
    tag: "Automação",
  },
  {
    title: "Documentos prioritários",
    problem: "Pedidos escondidos em anexos longos.",
    result: "+35% de clareza",
    tag: "IA",
  },
  {
    title: "Visão financeira",
    problem: "Receitas e custos em várias planilhas.",
    result: "+28% de previsibilidade",
    tag: "BI",
  },
  {
    title: "Operações recorrentes",
    problem: "Tarefas manuais em toda revisão.",
    result: "-50% de retrabalho",
    tag: "RPA",
  },
  {
    title: "Controle de leads",
    problem: "Perda de contexto comercial.",
    result: "+33% de conversão",
    tag: "Automação",
  },
];

const pricingPlans = [
  {
    name: "Essencial",
    price: "R$ 490",
    note: "Para escritórios em crescimento",
    items: ["CRM e clientes", "Processos e prazos", "Documentos básicos"],
  },
  {
    name: "Profissional",
    price: "R$ 990",
    note: "Recomendado para equipes",
    items: ["Tudo do Essencial", "JULIA com resumo", "Atendimento completo"],
    featured: true,
  },
  {
    name: "Enterprise",
    price: "Sob medida",
    note: "Operações com alto volume",
    items: ["Governança", "Integrações", "Suporte dedicado"],
  },
];

const faqItems = [
  {
    q: "A JULIA substitui um advogado?",
    a: "Não. A JULIA organiza informações e explica etapas, mas a decisão jurídica continua sendo humana.",
  },
  {
    q: "Consigo usar com meu fluxo atual?",
    a: "Sim. O JurisHub conecta clientes, processos e documentos sem interromper a operação.",
  },
  {
    q: "O que preciso para começar?",
    a: "Basta criar sua conta e cadastrar os primeiros clientes e processos. O resto vai guiando.",
  },
  {
    q: "Posso personalizar campos?",
    a: "Sim. Campos e categorias podem ser ajustados para o seu escritório.",
  },
];

function BrandLogo({ className, alt }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`rounded-full border border-[var(--brand-border)] px-4 py-2 text-xs font-semibold tracking-[0.25em] text-[var(--brand-text)] ${className}`}
      >
        JURISHUB
      </div>
    );
  }
  return (
    <img
      src={logo}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}

function ThemeToggle({ mode, onToggle }) {
  const isDark = mode === "dark";
  return (
    <button
      type="button"
      onClick={onToggle}
      className="inline-flex items-center justify-center rounded-full border border-[var(--brand-border)] bg-[var(--brand-card)] px-3 py-2 text-[var(--brand-text)] shadow-[0_10px_30px_-20px_rgba(15,23,42,0.35)]"
      aria-label={isDark ? "Ativar modo claro" : "Ativar modo escuro"}
    >
      {isDark ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path
            d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 1 0 9.8 9.8Z"
            fill="currentColor"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path
            d="M12 4.5V2m0 20v-2.5m7.5-7.5H22m-20 0h2.5M17.657 6.343l1.768-1.768M4.575 19.425l1.768-1.768m0-11.314L4.575 4.575m14.85 14.85-1.768-1.768M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      )}
    </button>
  );
}

export default function Landing() {
  const [theme, setTheme] = useState(() => {
    if (typeof window === "undefined") return "light";
    const stored = localStorage.getItem("jurishub-theme");
    if (stored === "dark" || stored === "light") return stored;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  const [filter, setFilter] = useState("Todos");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("jurishub-theme", theme);
  }, [theme]);

  const filteredCases = useMemo(() => {
    if (filter === "Todos") return caseCards;
    return caseCards.filter((item) => item.tag === filter);
  }, [filter]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
  };

  return (
    <div className="app-bg min-h-screen bg-[var(--brand-bg)] text-[var(--brand-text)]">
      <header className="sticky top-0 z-50 border-b border-transparent bg-[var(--brand-bg)]/70 backdrop-blur">
        <div className="mx-auto max-w-6xl px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <img src={soLogo} alt="SO Logo" className="h-12 w-auto sm:h-14" />
            <nav className="hidden items-center gap-6 text-xs font-semibold text-[var(--brand-muted)] md:flex">
              {navLinks.map((link) => (
                <a key={link.href} href={link.href} className="hover:text-[var(--brand-text)]">
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="flex items-center gap-3">
              <ThemeToggle mode={theme} onToggle={toggleTheme} />
              <Link
                to="/index"
                className="rounded-full bg-[var(--brand-primary)] px-5 py-2 text-xs font-semibold text-white shadow-[0_14px_30px_-18px_rgba(24,59,255,0.6)]"
              >
                Avaliar JurisHUB
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute left-1/2 -top-[73px] -translate-x-1/2">
            <BrandLogo className="h-48 w-auto sm:h-60 lg:h-72" alt="JurisHub" />
          </div>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(88,120,255,0.18),_transparent_60%)]"></div>
          <div className="absolute bottom-0 right-0 h-96 w-96 translate-x-1/3 rounded-full bg-[radial-gradient(circle,_rgba(45,212,191,0.2),_transparent_70%)]"></div>
          <div className="mx-auto grid max-w-6xl gap-12 px-6 pb-24 pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:pt-28">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[var(--brand-muted)]">
                JURISHUB
              </p>
              <h1 className="mt-4 text-4xl font-semibold leading-tight md:text-5xl lg:text-6xl">
                CENTRALIZANDO O DIREITO COM{" "}
                <span className="text-[var(--brand-hub)]">INTELIGÊNCIA</span>
              </h1>
              <p className="mt-5 max-w-xl text-sm text-[var(--brand-muted)] md:text-base">
                Tudo do escritório jurídico em um fluxo claro, elegante e inteligente.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to="/index"
                  className="rounded-full bg-[var(--brand-primary)] px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_35px_-20px_rgba(24,59,255,0.6)]"
                >
                  Avaliar JurisHUB
                </Link>
                <button className="rounded-full border border-[var(--brand-border)] px-6 py-3 text-sm font-semibold text-[var(--brand-text)]">
                  Entender o fluxo
                </button>
              </div>
            </div>

            <div className="relative">
              <div className="rounded-[28px] border border-[var(--brand-border)] bg-[var(--brand-card)] p-6 shadow-[0_30px_80px_-50px_rgba(15,23,42,0.6)]">
                <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
                  <div className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-soft)] p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-muted)]">
                      Etapas
                    </p>
                    <div className="mt-4 space-y-3 text-xs">
                      {[
                        "Triagem inicial",
                        "Checklist completo",
                        "Revisão de documentos",
                        "Prazos confirmados",
                      ].map((item, index) => (
                        <div
                          key={item}
                          className="flex items-center justify-between rounded-xl border border-[var(--brand-border)] bg-[var(--brand-card)] px-3 py-2"
                        >
                          <span>{item}</span>
                          <span className="text-[10px] text-[var(--brand-muted)]">0{index + 1}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-4">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>Processo ativo</span>
                        <span className="rounded-full bg-[var(--brand-primary-soft)] px-2 py-1 text-[10px] text-[var(--brand-primary)]">
                          Em andamento
                        </span>
                      </div>
                      <div className="mt-3 text-xs text-[var(--brand-muted)]">
                        Audiência designada para 03/05. JULIA resumiu os pedidos principais.
                      </div>
                      <div className="mt-3 h-2 w-full rounded-full bg-[var(--brand-border)]">
                        <div className="h-2 w-3/4 rounded-full bg-[var(--brand-primary)]"></div>
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-4 text-xs text-[var(--brand-muted)]">
                      Financeiro atualizado. 2 parcelas previstas para este mês.
                    </div>
                    <div className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-4 text-xs text-[var(--brand-muted)]">
                      Atendimento: 1 solicitação pendente com prioridade alta.
                    </div>
                  </div>
                </div>
              </div>
              <div className="absolute -bottom-10 -left-10 h-24 w-24 rounded-full bg-[var(--brand-primary)]/20 blur-2xl"></div>
            </div>
          </div>
        </section>

        <section id="produto" className="mx-auto max-w-6xl px-6 pb-24">
          <div className="grid gap-6 md:grid-cols-4">
            {whyCards.map((card) => (
              <div
                key={card.title}
                className="rounded-3xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-6 shadow-[0_20px_40px_-30px_rgba(15,23,42,0.4)]"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
                  {card.icon}
                </div>
                <h3 className="mt-4 text-lg font-semibold">{card.title}</h3>
                <p className="mt-2 text-sm text-[var(--brand-muted)]">{card.copy}</p>
              </div>
            ))}
          </div>
        </section>

        {featureBlocks.map((block, index) => (
          <section
            key={block.title}
            className={`py-20 ${index % 2 === 1 ? "bg-[var(--brand-soft)]" : ""}`}
          >
            <div className="mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-[1fr_1.05fr]">
              <div className={`${index % 2 === 1 ? "lg:order-2" : ""}`}>
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--brand-muted)]">
                  {block.title}
                </p>
                <h2 className="mt-4 text-3xl font-semibold md:text-4xl">{block.title}</h2>
                <p className="mt-4 text-sm text-[var(--brand-muted)] md:text-base">{block.copy}</p>
                <ul className="mt-6 space-y-3 text-sm text-[var(--brand-muted)]">
                  {block.bullets.map((item) => (
                    <li key={item} className="flex items-center gap-3">
                      <span className="h-2 w-2 rounded-full bg-[var(--brand-primary)]"></span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[32px] border border-[var(--brand-border)] bg-[var(--brand-card)] p-6 shadow-[0_30px_60px_-45px_rgba(15,23,42,0.45)]">
                <div className={`rounded-3xl bg-gradient-to-br ${block.tone} p-6`}>
                  <div className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-4">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Resumo rápido</span>
                      <span className="text-[var(--brand-muted)]">Atualizado agora</span>
                    </div>
                    <div className="mt-3 space-y-2 text-xs text-[var(--brand-muted)]">
                      <div className="flex items-center justify-between rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3 py-2">
                        <span>Movimentações claras</span>
                        <span className="text-[10px]">OK</span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3 py-2">
                        <span>Próximos passos</span>
                        <span className="text-[10px]">3</span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3 py-2">
                        <span>Equipe alinhada</span>
                        <span className="text-[10px]">100%</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-4 text-xs text-[var(--brand-muted)]">
                    JULIA entregou o resumo com foco no que importa para o cliente.
                  </div>
                </div>
              </div>
            </div>
          </section>
        ))}

        <section id="cases" className="mx-auto max-w-6xl px-6 py-20">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--brand-muted)]">Cases</p>
              <h2 className="mt-3 text-3xl font-semibold md:text-4xl">
                Resultados que mostram impacto real
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {caseFilters.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  className={`rounded-full px-4 py-2 text-xs font-semibold ${
                    filter === item
                      ? "bg-[var(--brand-primary)] text-white"
                      : "border border-[var(--brand-border)] text-[var(--brand-muted)]"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredCases.map((item) => (
              <div
                key={item.title}
                className="rounded-3xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-6 shadow-[0_20px_40px_-30px_rgba(15,23,42,0.45)]"
              >
                <div className="text-xs font-semibold text-[var(--brand-primary)]">{item.tag}</div>
                <h3 className="mt-3 text-lg font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm text-[var(--brand-muted)]">{item.problem}</p>
                <div className="mt-4 text-2xl font-semibold">{item.result}</div>
              </div>
            ))}
          </div>
        </section>

        <section id="como-funciona" className="bg-[var(--brand-soft)] py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--brand-muted)]">
                  Como funciona
                </p>
                <h2 className="mt-3 text-3xl font-semibold md:text-4xl">
                  Uma jornada simples do início ao resultado
                </h2>
              </div>
              <p className="max-w-sm text-sm text-[var(--brand-muted)]">
                Cada etapa foi pensada para reduzir o atrito e dar confiança ao time.
              </p>
            </div>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {[
                { step: "01", title: "Mapeie o escritório", copy: "Cadastre clientes, processos e documentos." },
                { step: "02", title: "Ative a JULIA", copy: "Movimentações traduzidas e resumo claro." },
                { step: "03", title: "Acompanhe o progresso", copy: "Prazos e financeiro sempre visíveis." },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-3xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-6"
                >
                  <div className="text-xs font-semibold text-[var(--brand-primary)]">{item.step}</div>
                  <h3 className="mt-3 text-lg font-semibold">{item.title}</h3>
                  <p className="mt-2 text-sm text-[var(--brand-muted)]">{item.copy}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="precos" className="mx-auto hidden max-w-6xl px-6 py-20">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--brand-muted)]">Preços</p>
            <h2 className="mt-3 text-3xl font-semibold md:text-4xl">Planos pensados para cada etapa</h2>
          </div>
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {pricingPlans.map((plan) => (
              <div
                key={plan.name}
                className={`rounded-3xl border border-[var(--brand-border)] p-6 ${
                  plan.featured ? "bg-[var(--brand-primary)] text-white" : "bg-[var(--brand-card)]"
                }`}
              >
                <div className="text-sm font-semibold">{plan.name}</div>
                <div className="mt-3 text-3xl font-semibold">{plan.price}</div>
                <p className="mt-2 text-sm opacity-80">{plan.note}</p>
                <ul className="mt-6 space-y-2 text-sm">
                  {plan.items.map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-current"></span>
                      {item}
                    </li>
                  ))}
                </ul>
                <button className="mt-6 w-full rounded-full bg-white/90 px-4 py-2 text-xs font-semibold text-[#1b1f2a]">
                  Avaliar JurisHUB
                </button>
              </div>
            ))}
          </div>
        </section>

        <section id="faq" className="bg-[var(--brand-soft)] py-20">
          <div className="mx-auto max-w-4xl px-6">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--brand-muted)]">FAQ</p>
              <h2 className="mt-3 text-3xl font-semibold md:text-4xl">Perguntas frequentes</h2>
            </div>
            <div className="mt-10 space-y-4">
              {faqItems.map((item) => (
                <details
                  key={item.q}
                  className="group rounded-3xl border border-[var(--brand-border)] bg-[var(--brand-card)] p-6"
                >
                  <summary className="flex cursor-pointer items-center justify-between text-sm font-semibold">
                    {item.q}
                    <span className="text-[var(--brand-muted)] group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 text-sm text-[var(--brand-muted)]">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-20">
          <div
            className="rounded-[36px] p-10 text-white"
            style={{
              background:
                "linear-gradient(90deg, var(--brand-primary), var(--brand-hub), var(--brand-secondary))",
            }}
          >
            <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div>
                <h2 className="text-3xl font-semibold">Centralize o escritório com clareza</h2>
                <p className="mt-3 max-w-xl text-sm text-white/80">
                  Pronto para transformar o fluxo jurídico e mostrar valor real ao cliente.
                </p>
              </div>
              <button className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#1b1f2a]">
                Avaliar JurisHUB
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--brand-border)] bg-[var(--brand-card)]">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 py-12 md:grid-cols-[1.2fr_1fr_1fr_1fr]">
          <div>
            <BrandLogo className="h-8 w-auto" alt="JurisHub" />
            <p className="mt-3 text-sm text-[var(--brand-muted)]">
              Tudo do escritório jurídico em um fluxo claro, elegante e inteligente.
            </p>
          </div>
          <div className="text-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--brand-muted)]">Produto</p>
            <ul className="mt-3 space-y-2 text-[var(--brand-muted)]">
              <li>Clientes</li>
              <li>Processos</li>
              <li>Documentos</li>
              <li>Financeiro</li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--brand-muted)]">Empresa</p>
            <ul className="mt-3 space-y-2 text-[var(--brand-muted)]">
              <li>Sobre</li>
              <li>Segurança</li>
              <li>Privacidade</li>
              <li>Contato</li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--brand-muted)]">Social</p>
            <ul className="mt-3 space-y-2 text-[var(--brand-muted)]">
              <li>LinkedIn</li>
              <li>Instagram</li>
              <li>Youtube</li>
              <li>WhatsApp</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-[var(--brand-border)] px-6 py-4 text-center text-xs text-[var(--brand-muted)]">
          Powered by PK Tech • © 2026 JurisHub
        </div>
      </footer>
    </div>
  );
}
