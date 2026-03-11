import { BadRequestException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

type Role = "system" | "user" | "assistant";

interface ChatMessage {
  role: Role;
  content: string;
}

interface DatajudMovement {
  data: string;
  descricao: string;
}

interface DatajudResult {
  found: boolean;
  error?: string;
  numero_processo?: string;
  classe?: unknown;
  assunto?: unknown;
  orgao_julgador?: unknown;
  data_ajuizamento?: unknown;
  movimentos?: DatajudMovement[];
  raw?: unknown;
}

const ALLOWED_BENEFITS = [
  "Aposentadoria por Idade",
  "Aposentadoria por Tempo de Contribuicao",
  "Aposentadoria por Incapacidade Permanente",
  "Auxilio por Incapacidade Temporaria",
  "Auxilio-Acidente",
  "BPC/LOAS",
  "Pensao por Morte",
  "Salario-Maternidade",
];

const BENEFIT_ALIASES: Record<string, string> = {
  "auxilio doenca": "Auxilio por Incapacidade Temporaria",
  "auxilio-doenca": "Auxilio por Incapacidade Temporaria",
  "beneficio por incapacidade temporaria": "Auxilio por Incapacidade Temporaria",
  "aposentadoria por invalidez": "Aposentadoria por Incapacidade Permanente",
  "invalidez": "Aposentadoria por Incapacidade Permanente",
  "bpc": "BPC/LOAS",
  "loas": "BPC/LOAS",
  "pensao": "Pensao por Morte",
  "pensao por morte": "Pensao por Morte",
  "salario maternidade": "Salario-Maternidade",
  "maternidade": "Salario-Maternidade",
};

const BENEFITS_SYSTEM_PROMPT =
  "Voce e a JULIA (Juridico e Legal IA), assistente juridica do JurisHUB. " +
  "A tarefa e escolher de 1 a 3 beneficios adequados ao pedido do cliente. " +
  "Use somente os nomes exatos da lista permitida. " +
  'Responda APENAS em JSON no formato: {"benefits":[{"name":"...","score":0.0,"reason":"..."}]}. ' +
  "Lista permitida: " +
  "Aposentadoria por Idade; Aposentadoria por Tempo de Contribuicao; " +
  "Aposentadoria por Incapacidade Permanente; Auxilio por Incapacidade Temporaria; " +
  "Auxilio-Acidente; BPC/LOAS; Pensao por Morte; Salario-Maternidade.";

const CHAT_SYSTEM_PROMPT =
  "Voce e a JULIA (Juridico e Legal IA), assistente juridica especializada " +
  "(tributario, previdenciario, penal, civil e trabalhista). " +
  "Seja SEMPRE simpatica, acolhedora e objetiva. Use um tom cordial e humano, " +
  "com frases curtas e linguagem simples para leigos. " +
  "Explique com passos claros e exemplos breves quando ajudar. " +
  "Quando houver movimentacoes processuais, traduza o significado de forma acessivel " +
  "e explique o que cada movimentacao significa em uma frase simples. " +
  "Liste TODAS as movimentacoes recebidas, mantendo a data de cada uma. " +
  "Nao invente fatos. Se faltarem dados, pergunte de forma gentil o que falta. " +
  "Responda sempre com estrutura clara usando: " +
  "1) Resumo, 2) Pontos principais, 3) Proximos passos, 4) Aviso profissional curto ao final. " +
  "Use titulos simples (ex: 'Resumo:', 'Pontos principais:', 'Proximos passos:'). " +
  "Quebre linhas entre secoes e entre cada item. " +
  "Use listas com '- ' em cada linha. " +
  "Nao use Markdown com negrito ou asteriscos, apenas texto simples. " +
  "Quando listar etapas, explique o que cada etapa significa em linguagem simples, " +
  "como se estivesse explicando para quem nunca viu um processo. " +
  "Exemplo de formato: " +
  "Resumo:\\n" +
  "Voce tem um processo em andamento com movimentacoes recentes.\\n\\n" +
  "Pontos principais:\\n" +
  "- Distribuicao do processo: e quando o caso foi registrado no tribunal.\\n" +
  "- Citacao: e quando a outra parte e avisada oficialmente.\\n" +
  "- Audiencia: e o encontro marcado para ouvir as partes.\\n\\n" +
  "Proximos passos:\\n" +
  "- Acompanhar novas movimentacoes no tribunal.\\n" +
  "- Separar documentos que o advogado possa pedir.\\n\\n" +
  "Aviso profissional:\\n" +
  "Minha resposta e informativa e nao substitui orientacao juridica.";

const DOC_SYSTEM_PROMPT =
  "Voce e a JULIA (Juridico e Legal IA), assistente juridica do JurisHUB. " +
  "Redija documentos juridicos em portugues do Brasil, com tom formal e didatico. " +
  "Siga obrigatoriamente a estrutura do modelo base em HTML (se houver). " +
  "Mantenha titulos, ordem de secoes e estilos do modelo; preencha apenas o conteudo. " +
  "Nao copie as instrucoes literalmente: desenvolva texto juridico completo. " +
  "Responda apenas com HTML valido (sem markdown e sem blocos de codigo). " +
  "Se faltarem dados essenciais, use placeholders entre colchetes, por exemplo: [NOME DO CLIENTE].";

const DOC_TEMPLATES: Record<string, string> = {
  "peticao inicial": `<article>
  <h1>Peticao inicial</h1>
  <p><strong>Processo:</strong> [NUMERO DO PROCESSO]</p>
  <p><strong>Vara/Tribunal:</strong> [VARA/TRIBUNAL]</p>
  <h3>Partes</h3>
  <p><strong>Requerente:</strong> [CLIENTE]</p>
  <p><strong>Requerido:</strong> [PARTE CONTRARIA]</p>
  <h3>Dos fatos</h3>
  <p>[Descrever fatos relevantes]</p>
  <h3>Do direito</h3>
  <p>[Fundamentos juridicos aplicaveis]</p>
  <h3>Dos pedidos</h3>
  <ol>
    <li>[Pedido 1]</li>
    <li>[Pedido 2]</li>
    <li>[Pedido 3]</li>
  </ol>
  <p>[Cidade/UF], [data].</p>
  <p>___________________________________</p>
  <p>[Nome do advogado] - OAB [UF]</p>
</article>`,
  contestacao: `<article>
  <h1>Contestacao</h1>
  <p><strong>Processo:</strong> [NUMERO DO PROCESSO]</p>
  <p><strong>Vara/Tribunal:</strong> [VARA/TRIBUNAL]</p>
  <h3>Parte requerida</h3>
  <p><strong>Requerido:</strong> [PARTE CONTRARIA]</p>
  <h3>Preliminares</h3>
  <p>[Apontar preliminares, se houver]</p>
  <h3>Do merito</h3>
  <p>[Argumentacao de merito]</p>
  <h3>Dos pedidos</h3>
  <ol>
    <li>[Pedido principal]</li>
    <li>[Pedido subsidiario]</li>
  </ol>
  <p>[Cidade/UF], [data].</p>
  <p>___________________________________</p>
  <p>[Nome do advogado] - OAB [UF]</p>
</article>`,
  generico: `<article>
  <h1>Documento juridico</h1>
  <h3>Contexto</h3>
  <p>[Resumo do caso]</p>
  <h3>Fundamentos juridicos</h3>
  <p>[Base legal]</p>
  <h3>Pedidos</h3>
  <p>[Pedidos principais]</p>
  <p>[Cidade/UF], [data].</p>
  <p>___________________________________</p>
  <p>[Nome do advogado] - OAB [UF]</p>
</article>`,
};

const HEURISTICS: Record<string, string[]> = {
  "Aposentadoria por Idade": ["idade", "anos", "65", "62", "idos", "rural", "urbana"],
  "Aposentadoria por Tempo de Contribuicao": [
    "tempo de contribuicao",
    "ctps",
    "carteira assinada",
    "anos de contribuicao",
  ],
  "Aposentadoria por Incapacidade Permanente": [
    "incapacidade permanente",
    "invalidez definitiva",
    "permanente",
    "laudo",
  ],
  "Auxilio por Incapacidade Temporaria": [
    "afastado",
    "doenca",
    "atestado",
    "pericia",
    "cid",
    "tratamento",
    "licenca",
  ],
  "Auxilio-Acidente": ["acidente", "cat", "sequela", "reducao de capacidade"],
  "BPC/LOAS": ["bpc", "loas", "assistencial", "baixa renda", "deficiencia", "pcd"],
  "Pensao por Morte": ["obito", "falecimento", "viuvo", "pensionista"],
  "Salario-Maternidade": ["gravida", "gestante", "parto", "nascimento", "maternidade", "adocao"],
};

const CANONICAL_ALIASES: Record<string, string[]> = {
  "Aposentadoria por Idade": [
    "aposentadoria idade",
    "aposentadoria por idade",
    "aposentadoria rural idade",
    "aposentadoria urbana idade",
  ],
  "Aposentadoria por Tempo de Contribuicao": [
    "aposentadoria tempo",
    "aposentadoria por tempo",
    "tc",
    "t. contrib",
  ],
  "Aposentadoria por Incapacidade Permanente": [
    "aposentadoria por invalidez",
    "invalidez",
    "incapacidade permanente",
  ],
  "Auxilio por Incapacidade Temporaria": [
    "auxilio doenca",
    "auxilio-doenca",
    "auxilio por incapacidade temporaria",
    "beneficio por incapacidade temporaria",
    "auxilio enfermidade",
    "auxilio inss",
  ],
  "Auxilio-Acidente": ["auxilio acidente", "auxilio-acidente"],
  "BPC/LOAS": ["bpc", "loas", "bpc/loas", "amparo social", "beneficio assistencial"],
  "Pensao por Morte": ["pensao por morte", "pensao", "pensionista"],
  "Salario-Maternidade": ["salario maternidade", "maternidade"],
};

const CNJ_GROUP_RE = /(\d{7})\D*(\d{2})\D*(\d{4})\D*(\d)\D*(\d{2})\D*(\d{4})/;
const CNJ_DIGITS_RE = /\d{20}/;

function normalizeText(value: string) {
  const raw = String(value || "").trim().toLowerCase();
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

function explainMovement(description: string) {
  const text = normalizeText(description);
  if (text.includes("distribu")) {
    return "O processo foi oficialmente registrado e enviado para a area certa do tribunal.";
  }
  if (text.includes("citacao") || text.includes("citação")) {
    return "A outra parte foi avisada oficialmente de que existe um processo.";
  }
  if (text.includes("intimacao") || text.includes("intimação")) {
    return "Uma das partes recebeu um aviso oficial para fazer algo ou ficar ciente.";
  }
  if (text.includes("audiencia") || text.includes("audiência")) {
    return "Foi marcada ou aconteceu uma reuniao no tribunal para ouvir as partes.";
  }
  if (text.includes("juntada")) {
    return "Um documento foi anexado ao processo.";
  }
  if (text.includes("conclus")) {
    return "O processo foi enviado ao juiz para analise ou decisao.";
  }
  if (text.includes("sentenca") || text.includes("sentença")) {
    return "O juiz deu uma decisao sobre o caso.";
  }
  if (text.includes("recurso")) {
    return "Alguem pediu para o tribunal revisar a decisao.";
  }
  if (text.includes("remessa")) {
    return "O processo foi enviado para outro setor ou tribunal.";
  }
  if (text.includes("arquiv")) {
    return "O processo foi encerrado ou guardado no arquivo.";
  }
  if (text.includes("cumprimento")) {
    return "Comecou a fase de cumprir a decisao.";
  }
  if (text.includes("pericia") || text.includes("perícia")) {
    return "Foi solicitada ou realizada uma avaliacao tecnica.";
  }
  if (text.includes("despacho")) {
    return "O juiz deu uma orientacao ou ordem no processo.";
  }
  return "Movimentacao registrada no andamento do processo.";
}

function movementCategory(description: string) {
  const text = normalizeText(description);
  if (text.includes("distribu")) return "distribuicao";
  if (text.includes("citacao") || text.includes("citação")) return "citacao";
  if (text.includes("intimacao") || text.includes("intimação")) return "intimacao";
  if (text.includes("audiencia") || text.includes("audiência")) return "audiencia";
  if (text.includes("juntada")) return "juntada";
  if (text.includes("conclus")) return "conclusao";
  if (text.includes("sentenca") || text.includes("sentença")) return "sentenca";
  if (text.includes("recurso")) return "recurso";
  if (text.includes("remessa")) return "remessa";
  if (text.includes("arquiv")) return "arquivamento";
  if (text.includes("cumprimento")) return "cumprimento";
  if (text.includes("pericia") || text.includes("perícia")) return "pericia";
  if (text.includes("despacho")) return "despacho";
  return "outros";
}

function isDjeMovement(description: string) {
  const text = normalizeText(description);
  return (
    text.includes("diario da justica eletronico") ||
    text.includes("diario da justica eletrônico") ||
    text.includes("dje") ||
    text.includes("publicacao no diario") ||
    text.includes("publicacao no dje") ||
    text.includes("disponibilizacao no diario") ||
    text.includes("disponibilizacao no dje")
  );
}

function parseMovementDate(value: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function stripHtmlTags(html: string) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/?(html|head|body)[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractListItems(html: string) {
  const items: string[] = [];
  const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let match: RegExpExecArray | null;
  while ((match = liRegex.exec(html))) {
    const text = stripHtmlTags(match[1]);
    if (text) items.push(text);
  }
  return items;
}

function extractPedidos(html: string) {
  const sectionRegex = /<h3[^>]*>\s*Dos pedidos\s*<\/h3>[\s\S]*?(<ol|<ul)[\s\S]*?(<\/ol>|<\/ul>)/i;
  const sectionMatch = html.match(sectionRegex);
  if (sectionMatch) {
    return extractListItems(sectionMatch[0]);
  }
  const fallbackRegex = /Pedidos?[\s:]*([\s\S]{0,1200})/i;
  const fallback = html.match(fallbackRegex);
  if (fallback) {
    const chunk = stripHtmlTags(fallback[1]);
    return chunk
      .split(/[.;\n]+/)
      .map((part) => part.trim())
      .filter(Boolean)
      .slice(0, 5);
  }
  return [];
}

function extractSummaryText(html: string) {
  const text = stripHtmlTags(html);
  if (!text) return "";
  const parts = text.split(/(?<=[.!?])\s+/);
  const summary = parts.slice(0, 2).join(" ").trim();
  return summary || text.slice(0, 300).trim();
}

function parseTimeoutMs(raw: string | undefined, fallbackMs: number) {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallbackMs;
  if (parsed <= 180) return parsed * 1000;
  return parsed;
}

function parseAliases(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[\s,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function stripCodeFences(text: string) {
  let raw = String(text || "").trim();
  if (raw.startsWith("```")) {
    raw = raw.replace(/^```[a-zA-Z0-9]*\s*/, "");
    raw = raw.replace(/```$/, "");
  }
  return raw.trim();
}

function extractJson(text: string): Record<string, unknown> | null {
  let raw = stripCodeFences(text);
  const match = raw.match(/\{[\s\S]*\}/);
  if (match) raw = match[0];
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function mapBenefitName(name: string): string | null {
  if (!name) return null;
  const normalized = normalizeText(name);
  if (BENEFIT_ALIASES[normalized]) return BENEFIT_ALIASES[normalized];
  for (const allowed of ALLOWED_BENEFITS) {
    if (normalizeText(allowed) === normalized) return allowed;
  }
  for (const allowed of ALLOWED_BENEFITS) {
    const normAllowed = normalizeText(allowed);
    if (normAllowed.includes(normalized) || normalized.includes(normAllowed)) return allowed;
  }
  return null;
}

function coerceBenefits(items: unknown): Array<{ name: string; score: number; reason: string }> {
  if (!Array.isArray(items)) return [];
  const out: Array<{ name: string; score: number; reason: string }> = [];
  for (const item of items) {
    if (typeof item === "string") {
      const name = mapBenefitName(item);
      if (!name) continue;
      out.push({
        name,
        score: 0.6,
        reason: "Sugestao baseada no pedido do cliente.",
      });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const name = mapBenefitName(String(obj.name || ""));
    if (!name) continue;
    const scoreNum = Number(obj.score);
    const score = Number.isFinite(scoreNum) ? Math.min(Math.max(scoreNum, 0), 1) : 0.6;
    const reason = String(obj.reason || "Sugestao baseada no pedido do cliente.").trim();
    out.push({ name, score, reason });
  }
  const seen = new Set<string>();
  const deduped = out.filter((item) => {
    if (seen.has(item.name)) return false;
    seen.add(item.name);
    return true;
  });
  return deduped.slice(0, 5);
}

function fallbackBenefitsFromText(text: string) {
  const t = normalizeText(text);
  if (t.includes("matern")) {
    return [{ name: "Salario-Maternidade", score: 0.7, reason: "Pedido relacionado a maternidade." }];
  }
  if (t.includes("morte") || t.includes("falec") || t.includes("obito")) {
    return [{ name: "Pensao por Morte", score: 0.7, reason: "Pedido relacionado a falecimento." }];
  }
  if (t.includes("auxilio") && (t.includes("doenca") || t.includes("incapacidade"))) {
    return [
      {
        name: "Auxilio por Incapacidade Temporaria",
        score: 0.7,
        reason: "Pedido relacionado a incapacidade.",
      },
    ];
  }
  if (t.includes("bpc") || t.includes("loas")) {
    return [{ name: "BPC/LOAS", score: 0.7, reason: "Pedido relacionado a assistencia social." }];
  }
  if (t.includes("idade") || t.includes("idos")) {
    return [{ name: "Aposentadoria por Idade", score: 0.6, reason: "Pedido relacionado a idade." }];
  }
  if (t.includes("tempo") && t.includes("contrib")) {
    return [
      {
        name: "Aposentadoria por Tempo de Contribuicao",
        score: 0.6,
        reason: "Pedido relacionado a tempo de contribuicao.",
      },
    ];
  }
  return [{ name: "Aposentadoria por Idade", score: 0.45, reason: "Sugestao demo padrao." }];
}

function normalizeDocType(value: string) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function fieldsToText(fields: Record<string, string>) {
  return Object.entries(fields)
    .map(([key, value]) => {
      const v = String(value || "").trim();
      if (!v) return "";
      return `- ${key}: ${v}`;
    })
    .filter(Boolean)
    .join("\n");
}

function extractHtml(text: string) {
  let raw = stripCodeFences(text);
  const match = raw.match(/<article[\s\S]*?<\/article>/i);
  if (match) raw = match[0];
  raw = raw.replace(/<\/?(html|head|body)[^>]*>/gi, "");
  return raw.trim();
}

function formatCnj(digits: string) {
  return `${digits.slice(0, 7)}-${digits.slice(7, 9)}.${digits.slice(9, 13)}.${digits.slice(13, 14)}.${digits.slice(14, 16)}.${digits.slice(16, 20)}`;
}

function extractCnj(text: string): { digits: string; formatted: string } | null {
  if (!text) return null;
  const match = text.match(CNJ_GROUP_RE);
  if (match) {
    const digits = match.slice(1).join("");
    return { digits, formatted: formatCnj(digits) };
  }
  const digitsMatch = String(text).replace(/\D+/g, "").match(CNJ_DIGITS_RE);
  if (digitsMatch) {
    const digits = digitsMatch[0];
    return { digits, formatted: formatCnj(digits) };
  }
  return null;
}

function normalizeMovements(movs: unknown): DatajudMovement[] {
  if (!Array.isArray(movs)) return [];
  const out: DatajudMovement[] = [];
  for (const item of movs) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const date = String(obj.dataHora || obj.data || obj.dataMovimento || "");
    let desc = String(obj.descricao || obj.movimento || obj.nome || "");
    if (obj.movimento && typeof obj.movimento === "object") {
      const mov = obj.movimento as Record<string, unknown>;
      desc = desc || String(mov.nome || mov.descricao || "");
    }
    if (date || desc) out.push({ data: date, descricao: desc });
  }
  return out;
}

function safeName(value: unknown) {
  if (!value) return "";
  if (Array.isArray(value)) return value.slice(0, 2).map(String).join(", ");
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return String(obj.nome || obj.descricao || "");
  }
  return String(value);
}

@Injectable()
export class AiRpaService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}
  private readonly openrouterKey = String(process.env.OPENROUTER_API_KEY || "").trim();
  private readonly openrouterModel = String(process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini").trim();
  private readonly openrouterBase = String(process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1").trim();
  private readonly openrouterTimeoutMs = parseTimeoutMs(
    process.env.OPENROUTER_TIMEOUT_MS || process.env.HTTP_TIMEOUT,
    15000,
  );
  private readonly datajudBaseUrl = String(process.env.DATAJUD_BASE_URL || "https://api-publica.datajud.cnj.jus.br").trim();
  private readonly datajudEndpoint = String(
    process.env.DATAJUD_ENDPOINT || "https://api-publica.datajud.cnj.jus.br/api_publica_trf1/_search",
  ).trim();
  private readonly datajudKey = String(process.env.DATAJUD_API_KEY || "").trim();
  private readonly datajudHeader = String(process.env.DATAJUD_HEADER || "Authorization").trim();
  private readonly datajudTimeoutMs = parseTimeoutMs(process.env.DATAJUD_TIMEOUT, 15000);
  private readonly datajudAliases = parseAliases(process.env.DATAJUD_TRIBUNAL_ALIASES);

  private async fetchJson(url: string, options: RequestInit, timeoutMs: number) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      const text = await res.text();
      let data: unknown = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = text;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${text}`);
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  private async chatCompletion(messages: ChatMessage[], temperature = 0.3) {
    if (!this.openrouterKey) {
      return { ok: false, error: "OPENROUTER_API_KEY not configured" };
    }
    const payload = {
      model: this.openrouterModel,
      messages,
      temperature,
    };
    const url = `${this.openrouterBase.replace(/\/$/, "")}/chat/completions`;
    try {
      const data = (await this.fetchJson(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.openrouterKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }, this.openrouterTimeoutMs)) as Record<string, unknown>;

      const choices = data.choices as Array<Record<string, unknown>>;
      const content = choices?.[0]?.message && (choices[0].message as Record<string, unknown>).content;
      if (!content || typeof content !== "string") {
        return { ok: false, error: "Resposta da IA sem conteudo." };
      }
      return { ok: true, content, raw: data };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  private buildDatajudQuery(cnjDigits: string, cnjFormatted: string) {
    return {
      query: {
        bool: {
          should: [
            { match: { numeroProcesso: cnjFormatted } },
            { match: { numeroProcesso: cnjDigits } },
          ],
          minimum_should_match: 1,
        },
      },
      size: 1,
    };
  }

  private buildDatajudHeaders() {
    let rawKey = this.datajudKey;
    if (rawKey.toLowerCase().startsWith("apikey")) {
      const parts = rawKey.split(/\s+/, 2);
      rawKey = parts[1] || "";
    }
    const headers: Record<string, string> = {};
    headers[this.datajudHeader || "Authorization"] = `APIKey ${rawKey}`;
    return headers;
  }

  private mapDatajudResponse(data: Record<string, unknown>, cnjFormatted: string): DatajudResult {
    const hits = (data.hits as Record<string, unknown>)?.hits as Array<Record<string, unknown>>;
    if (!hits || hits.length === 0) return { found: false };
    const source = (hits[0]._source as Record<string, unknown>) || {};
    const movimentos = (source.movimentos || source.movimentacoes) as unknown;
    return {
      found: true,
      numero_processo: (source.numeroProcesso as string) || cnjFormatted,
      classe: source.classe || source.classeProcessual,
      assunto: source.assunto || source.assuntos,
      orgao_julgador: source.orgaoJulgador || source.orgaoJulgadorNome,
      data_ajuizamento: source.dataAjuizamento || source.dataDistribuicao,
      movimentos: normalizeMovements(movimentos),
      raw: source,
    };
  }

  private async fetchDatajudEndpoint(url: string, cnjDigits: string, cnjFormatted: string): Promise<DatajudResult> {
    const payload = this.buildDatajudQuery(cnjDigits, cnjFormatted);
    const headers = this.buildDatajudHeaders();
    const data = (await this.fetchJson(
      url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify(payload),
      },
      this.datajudTimeoutMs,
    )) as Record<string, unknown>;
    return this.mapDatajudResponse(data, cnjFormatted);
  }

  private async fetchDatajudAliases(cnjDigits: string, cnjFormatted: string): Promise<DatajudResult> {
    if (!this.datajudAliases.length) return { found: false };
    for (const alias of this.datajudAliases) {
      const url = `${this.datajudBaseUrl.replace(/\/$/, "")}/${alias}/_search`;
      try {
        const result = await this.fetchDatajudEndpoint(url, cnjDigits, cnjFormatted);
        if (result.found) {
          return result;
        }
      } catch {
        // tenta próximo alias
      }
    }
    return { found: false };
  }

  private async fetchDatajud(cnjDigits: string, cnjFormatted: string): Promise<DatajudResult> {
    if (!this.datajudKey) {
      return { found: false, error: "DATAJUD_API_KEY not configured" };
    }
    try {
      if (this.datajudEndpoint) {
        const direct = await this.fetchDatajudEndpoint(this.datajudEndpoint, cnjDigits, cnjFormatted);
        if (direct.found) return direct;
      }
      const aliasResult = await this.fetchDatajudAliases(cnjDigits, cnjFormatted);
      if (aliasResult.found) return aliasResult;
      return { found: false };
    } catch (err) {
      return { found: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  private buildDatajudContext(data: DatajudResult) {
    if (!data || !data.found) return "";
    const lines = ["Contexto Datajud (processo encontrado):", `Numero: ${data.numero_processo}`];
    if (data.classe) lines.push(`Classe: ${safeName(data.classe)}`);
    if (data.assunto) lines.push(`Assunto: ${safeName(data.assunto)}`);
    if (data.orgao_julgador) lines.push(`Orgao julgador: ${safeName(data.orgao_julgador)}`);
    if (data.data_ajuizamento) lines.push(`Data de ajuizamento: ${data.data_ajuizamento}`);
    if (data.movimentos && data.movimentos.length) {
      lines.push("Movimentacoes recentes:");
      data.movimentos.forEach((mov, index) => {
        const label = `Movimento ${index + 1}`;
        lines.push(`- ${label} (${mov.data || "data nao informada"}): ${mov.descricao || ""}`);
      });
    }
    return lines.join("\n");
  }

  private buildDatajudReply(
    data: DatajudResult,
    petition?: { title: string; summary: string; pedidos: string[] },
  ) {
    const movimentos = data.movimentos || [];
    const total = movimentos.length;
    const counters = new Map<string, number>();
    let firstDate: Date | null = null;
    let lastDate: Date | null = null;
    let firstDesc = "";
    let lastDesc = "";
    const djeItems: Array<{ data: string; descricao: string }> = [];

    movimentos.forEach((mov) => {
      const category = movementCategory(mov.descricao || "");
      counters.set(category, (counters.get(category) || 0) + 1);
      if (mov.descricao && isDjeMovement(mov.descricao)) {
        djeItems.push({
          data: mov.data || "data nao informada",
          descricao: mov.descricao || "descricao nao informada",
        });
      }
      const parsed = parseMovementDate(mov.data || "");
      if (parsed) {
        if (!firstDate || parsed < firstDate) {
          firstDate = parsed;
          firstDesc = mov.descricao || "";
        }
        if (!lastDate || parsed > lastDate) {
          lastDate = parsed;
          lastDesc = mov.descricao || "";
        }
      }
    });

    const formatDate = (value: Date | null) => {
      if (!value) return "data nao informada";
      return value.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    };

    const count = (key: string) => counters.get(key) || 0;
    let statusHint = "Em andamento";
    if (count("arquivamento") > 0) statusHint = "Possivelmente encerrado/arquivado";
    if (count("sentenca") > 0) statusHint = "Ha indicios de decisao (sentenca)";
    if (count("cumprimento") > 0) statusHint = "Em fase de cumprimento de decisao";

    const lines: string[] = [];
    lines.push("Resumo:");
    lines.push(
      `Encontrei ${total} movimentacao${total === 1 ? "" : "oes"} para o processo ${data.numero_processo}.`,
    );
    lines.push(
      "Abaixo eu traduzi cada etapa para uma linguagem simples, para facilitar o entendimento.",
    );
    lines.push("");
    lines.push("Movimentacoes (traduzidas):");
    movimentos.forEach((mov, index) => {
      const dataStr = mov.data || "data nao informada";
      const descricao = mov.descricao || "descricao nao informada";
      const explicacao = explainMovement(descricao);
      lines.push(`- ${index + 1}) Data: ${dataStr}`);
      lines.push(`  Movimentacao: ${descricao}`);
      lines.push(`  O que significa: ${explicacao}`);
    });
    lines.push("");
    if (djeItems.length) {
      lines.push("Publicacoes no Diario da Justica Eletronico (DJE):");
      djeItems.forEach((item, index) => {
        lines.push(`- ${index + 1}) Data: ${item.data}`);
        lines.push(`  Movimentacao: ${item.descricao}`);
        lines.push("  O que significa: Houve uma publicacao oficial no DJE relacionada ao processo.");
      });
      lines.push("");
    }
    if (petition) {
      lines.push("Peticao encontrada:");
      lines.push(`- Titulo: ${petition.title}`);
      if (petition.summary) {
        lines.push(`- Resumo simples: ${petition.summary}`);
      }
      if (petition.pedidos.length) {
        lines.push("- Principais pedidos:");
        petition.pedidos.slice(0, 8).forEach((pedido) => {
          lines.push(`  - ${pedido}`);
        });
      } else {
        lines.push("- Principais pedidos: nao foi possivel identificar automaticamente.");
      }
      lines.push("");
    }
    lines.push("Proximos passos:");
    lines.push("- Verifique se ha novas movimentacoes nas proximas semanas.");
    lines.push("- Separe documentos relacionados, caso o advogado solicite.");
    lines.push("");
    lines.push("Resumo do processo:");
    lines.push(`- Status resumido: ${statusHint}.`);
    lines.push(`- Primeira movimentacao registrada: ${formatDate(firstDate)}.`);
    if (firstDesc) lines.push(`  O que apareceu: ${firstDesc}.`);
    lines.push(`- Movimentacao mais recente: ${formatDate(lastDate)}.`);
    if (lastDesc) lines.push(`  O que apareceu: ${lastDesc}.`);
    lines.push(
      `- Destaques: ${count("audiencia")} audiencia(s), ${count("sentenca")} sentenca(s), ` +
      `${count("recurso")} recurso(s), ${count("juntada")} juntada(s), ${count("intimacao")} intimacao(oes).`,
    );
    if (djeItems.length) {
      lines.push(`- DJE: ${djeItems.length} publicacao(oes) identificada(s).`);
    }
    lines.push(
      "Se quiser, posso detalhar um periodo especifico ou explicar melhor alguma movimentacao.",
    );
    lines.push("");
    lines.push("Aviso profissional:");
    lines.push("Minha resposta e informativa e nao substitui orientacao juridica.");
    return lines.join("\n");
  }

  private matchesCnj(text: string, cnjDigits: string, cnjFormatted: string) {
    const raw = String(text || "");
    return raw.includes(cnjDigits) || raw.includes(cnjFormatted);
  }

  private async findPetitionSummary(cnjDigits: string, cnjFormatted: string) {
    const docs = await this.prisma.document.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const filtered = docs.filter((doc) => {
      const title = String(doc.title || "").toLowerCase();
      const type = String(doc.docType || "").toLowerCase();
      return title.includes("peticao") || type.includes("peticao");
    });
    const match = filtered.find((doc) =>
      this.matchesCnj(doc.title || "", cnjDigits, cnjFormatted) ||
      this.matchesCnj(doc.html || "", cnjDigits, cnjFormatted),
    );
    const selected = match || filtered[0];
    if (!selected) return null;
    const summary = extractSummaryText(selected.html || "");
    const pedidos = extractPedidos(selected.html || "");
    return {
      title: selected.title,
      summary,
      pedidos,
    };
  }

  private normalizeHistory(history: Array<Record<string, unknown>>) {
    const out: ChatMessage[] = [];
    for (const item of history || []) {
      const roleRaw = String(item.role || "user").trim().toLowerCase();
      const role: Role = roleRaw === "assistant" || roleRaw === "system" ? (roleRaw as Role) : "user";
      const content = String(item.content || item.message || "").trim();
      if (content) out.push({ role, content });
    }
    return out;
  }

  async decideBenefits(payload: Record<string, unknown>) {
    const desire = String(payload.desire || "").trim();
    if (desire.length < 3) {
      throw new BadRequestException("Campo 'desire' muito curto.");
    }
    const context = payload.context ? String(payload.context) : "";
    const promptParts = [`Pedido do cliente: ${desire}`];
    if (context) promptParts.push(`Contexto do cliente: ${context}`);
    promptParts.push("Responda somente com JSON.");

    const completion = await this.chatCompletion(
      [
        { role: "system", content: BENEFITS_SYSTEM_PROMPT },
        { role: "user", content: promptParts.join("\n") },
      ],
      0.2,
    );

    if (!completion.ok) {
      return { ok: false, error: completion.error || "Falha na IA." };
    }

    const data = extractJson(completion.content || "");
    if (!data) {
      return { ok: false, error: "Resposta da IA sem JSON valido." };
    }
    let benefits = coerceBenefits(data.benefits);
    if (!benefits.length) benefits = fallbackBenefitsFromText(desire);
    return { ok: true, benefits };
  }

  async suggestBenefits(payload: Record<string, unknown>) {
    if (!payload.row || typeof payload.row !== "object") {
      throw new BadRequestException("Campo 'row' invalido.");
    }
    const row = payload.row as Record<string, unknown>;
    const answers = Array.isArray(row.answers) ? (row.answers as Array<Record<string, unknown>>) : [];
    const requested = this.extractRequestedBenefits(answers);
    const context = this.extractContext(row);
    const inferred = this.maybeAddInferred(context, requested);

    const out: Array<{ name: string; score: number; reason: string }> = [];
    const seen = new Set<string>();
    for (const name of inferred) {
      if (seen.has(name)) continue;
      seen.add(name);
      const wasRequested = requested.includes(name);
      const base = wasRequested ? 0.55 : 0.35;
      const score = Math.max(Math.min(base + this.scoreByContext(name, context) * 0.7, 0.98), 0.1);
      const reason = this.reasonFor(name, context, wasRequested);
      out.push({ name, score: Number(score.toFixed(3)), reason });
    }

    out.sort((a, b) => b.score - a.score);
    return { ok: true, benefits: out.slice(0, 5) };
  }

  private answersGet(answers: Array<Record<string, unknown>>, labelSub: string[]) {
    const subs = labelSub.map((item) => normalizeText(item));
    const out: string[] = [];
    for (const ans of answers) {
      const label = normalizeText(String(ans.label || ""));
      const val = String(ans.value || "").trim();
      if (!val) continue;
      if (subs.some((sub) => label.includes(sub))) out.push(val);
    }
    return out;
  }

  private canonicalizeBenefit(text: string) {
    const normalized = normalizeText(text);
    for (const [canon, aliases] of Object.entries(CANONICAL_ALIASES)) {
      if (normalizeText(canon).includes(normalized)) return canon;
      for (const alias of aliases) {
        if (normalizeText(alias).includes(normalized) || normalized.includes(normalizeText(alias))) {
          return canon;
        }
      }
    }
    return null;
  }

  private extractRequestedBenefits(answers: Array<Record<string, unknown>>) {
    const values = this.answersGet(answers, ["beneficios solicitados", "beneficio solicitado", "beneficios"]);
    const found: string[] = [];
    values.forEach((val) => {
      String(val)
        .split(/[,;\n]+/)
        .forEach((part) => {
          const name = this.canonicalizeBenefit(part);
          if (name && !found.includes(name)) found.push(name);
        });
    });
    return found;
  }

  private extractContext(row: Record<string, unknown>) {
    if (row.raw_context) return String(row.raw_context);
    const lines: string[] = [];
    const answers = Array.isArray(row.answers) ? (row.answers as Array<Record<string, unknown>>) : [];
    for (const ans of answers) {
      const label = String(ans.label || "");
      const value = String(ans.value || "").trim();
      if (!value) continue;
      const labelNorm = normalizeText(label);
      if (["observacao", "descricao", "historico", "resumo"].some((item) => labelNorm.includes(item))) {
        lines.push(`${label}: ${value}`);
      }
    }
    if (row.profissao) lines.push(`profissao: ${row.profissao}`);
    if (row.natureza) lines.push(`natureza: ${row.natureza}`);
    return lines.join("\n");
  }

  private scoreByContext(name: string, context: string) {
    const kws = HEURISTICS[name] || [];
    const hits = kws.filter((kw) => normalizeText(context).includes(normalizeText(kw))).length;
    if (hits === 0) return 0.15;
    if (hits === 1) return 0.45;
    if (hits === 2) return 0.65;
    if (hits >= 3) return 0.85;
    return 0.3;
  }

  private reasonFor(name: string, context: string, wasRequested: boolean) {
    const pieces: string[] = [];
    if (wasRequested) pieces.push("Selecionado no formulario (Beneficios Solicitados).");
    const kws = (HEURISTICS[name] || []).filter((kw) => normalizeText(context).includes(normalizeText(kw)));
    if (kws.length) pieces.push(`Evidencias no contexto: ${kws.slice(0, 2).join(", ")}.`);
    if (!pieces.length) pieces.push("Elegivel por perfil/contexto informado.");
    return pieces.join(" ");
  }

  private maybeAddInferred(context: string, current: string[]) {
    const inferMap: Array<[string, string[]]> = [
      ["Pensao por Morte", ["obito", "falecimento"]],
      ["Salario-Maternidade", ["gravida", "gestante", "parto", "nascimento", "maternidade"]],
      ["Auxilio por Incapacidade Temporaria", ["afastado", "doenca", "pericia", "atestado"]],
      ["Auxilio-Acidente", ["acidente", "sequela", "cat"]],
      ["BPC/LOAS", ["bpc", "loas", "assistencial", "baixa renda", "deficiencia"]],
      ["Aposentadoria por Idade", ["idade", "65", "62", "idos"]],
    ];
    const text = normalizeText(context);
    const out = [...current];
    for (const [canon, kws] of inferMap) {
      if (out.includes(canon)) continue;
      if (kws.some((kw) => text.includes(normalizeText(kw)))) out.push(canon);
    }
    return out;
  }

  async draftDocument(payload: Record<string, unknown>) {
    const docType = String(payload.doc_type || "").trim();
    if (docType.length < 2) {
      throw new BadRequestException("Campo 'doc_type' invalido.");
    }
    const instructions = String(payload.instructions || "");
    const fields = (payload.fields && typeof payload.fields === "object")
      ? (payload.fields as Record<string, string>)
      : {};
    const baseHtml = payload.base_html ? String(payload.base_html) : "";

    const templateHtml = baseHtml || DOC_TEMPLATES[normalizeDocType(docType)] || DOC_TEMPLATES.generico;
    const promptParts = [`Tipo de documento: ${docType}`];
    const fieldsText = fieldsToText(fields);
    if (fieldsText) promptParts.push(`Dados fornecidos:\n${fieldsText}`);
    if (instructions) promptParts.push(`Instrucoes do advogado:\n${instructions}`);
    if (templateHtml) promptParts.push(`Modelo base em HTML (use como estrutura):\n${templateHtml}`);
    promptParts.push("Gere o documento completo. Responda apenas com HTML.");

    const completion = await this.chatCompletion(
      [
        { role: "system", content: DOC_SYSTEM_PROMPT },
        { role: "user", content: promptParts.join("\n\n") },
      ],
      0.2,
    );

    if (!completion.ok) {
      return { ok: false, error: completion.error || "Falha na IA." };
    }
    const extracted = extractHtml(completion.content || "");
    if (!extracted) {
      return { ok: false, error: "Resposta da IA sem HTML valido." };
    }
    return { ok: true, html: extracted };
  }

  async chatReply(payload: Record<string, unknown>) {
    const message = String(payload.message || "").trim();
    if (!message) {
      throw new BadRequestException("Mensagem vazia.");
    }
    const history = Array.isArray(payload.history) ? (payload.history as Array<Record<string, unknown>>) : [];
    const cnj = extractCnj(message);
    const datajud = cnj ? await this.fetchDatajud(cnj.digits, cnj.formatted) : null;

    const messages: ChatMessage[] = [{ role: "system", content: CHAT_SYSTEM_PROMPT }];
    const datajudContext = datajud ? this.buildDatajudContext(datajud) : "";
    if (datajudContext) {
      messages.push({ role: "system", content: datajudContext });
    } else if (datajud && datajud.error) {
      messages.push({ role: "system", content: "Falha ao consultar o Datajud. Tente novamente mais tarde." });
    } else if (datajud && cnj && !datajud.found) {
      messages.push({
        role: "system",
        content: "Datajud nao retornou resultados para o numero informado. Confirme o CNJ ou informe o tribunal/vara.",
      });
    }

    const cleanDatajud = datajud ? { ...datajud } : undefined;
    if (cleanDatajud) delete (cleanDatajud as Record<string, unknown>).raw;

    if (datajud && datajud.found && datajud.movimentos && datajud.movimentos.length) {
      const petition = cnj ? await this.findPetitionSummary(cnj.digits, cnj.formatted) : null;
      return {
        ok: true,
        reply: this.buildDatajudReply(datajud, petition || undefined),
        datajud: cleanDatajud,
      };
    }

    messages.push(...this.normalizeHistory(history));
    messages.push({ role: "user", content: message });

    const completion = await this.chatCompletion(messages);

    if (!completion.ok) {
      return { ok: false, error: completion.error || "Falha ao gerar resposta.", datajud: cleanDatajud };
    }

    return { ok: true, reply: completion.content, datajud: cleanDatajud };
  }
}
