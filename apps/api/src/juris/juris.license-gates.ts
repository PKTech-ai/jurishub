export interface SourcePolicy {
  source: string;
  terms: string;
  allowCommercial: boolean;
  auth: string;
  format: string;
  pagination: string;
  rate: string;
  notes?: string;
}

export const SOURCE_POLICIES: SourcePolicy[] = [
  {
    source: "datajud",
    terms: "Vedacao comercial sem autorizacao previa por escrito (TODO juridico interno).",
    allowCommercial: false,
    auth: "APIKey",
    format: "JSON",
    pagination: "search_after",
    rate: "120/min",
  },
  {
    source: "camara",
    terms: "Nao especificado no escopo atual (TODO confirmar por endpoint).",
    allowCommercial: true,
    auth: "none",
    format: "JSON/XML",
    pagination: "links.next",
    rate: "nao especificado",
  },
  {
    source: "domicilio-judicial",
    terms: "On-behalf-Of + OAuth2; validar termo por convenio CNJ.",
    allowCommercial: false,
    auth: "OAuth2 client_credentials",
    format: "JSON",
    pagination: "page/size/sort",
    rate: "nao especificado",
  },
  {
    source: "stj-ckan",
    terms: "Nao especificado (TODO consultar termos no portal).",
    allowCommercial: false,
    auth: "nao especificado",
    format: "CKAN API",
    pagination: "nao especificado",
    rate: "nao especificado",
  },
  {
    source: "trf5-transparencia",
    terms: "Sem autenticacao conforme documentacao publica.",
    allowCommercial: true,
    auth: "none",
    format: "JSON REST",
    pagination: "nao especificado",
    rate: "nao especificado",
  },
  {
    source: "tjrs-swagger",
    terms: "URL OpenAPI nao especificada (TODO).",
    allowCommercial: false,
    auth: "nao especificado",
    format: "JSON",
    pagination: "nao especificado",
    rate: "nao especificado",
  },
  {
    source: "lexml-sru",
    terms: "Consulta SRU via URL/XML; confirmar restricoes no endpoint final.",
    allowCommercial: false,
    auth: "none",
    format: "XML",
    pagination: "nao especificado",
    rate: "nao especificado",
  },
  {
    source: "senado",
    terms: "API publica via Swagger; confirmar termos por endpoint (TODO).",
    allowCommercial: true,
    auth: "nao especificado",
    format: "JSON",
    pagination: "nao especificado",
    rate: "nao especificado",
  },
  {
    source: "inlabs-dou",
    terms: "XML/PDF com condicoes proprias; XML nao substitui versao certificada.",
    allowCommercial: false,
    auth: "nao especificado",
    format: "XML/PDF",
    pagination: "arquivo diario",
    rate: "nao especificado",
  },
  {
    source: "djen",
    terms: "Swagger existente; detalhes de acesso/credenciais pendentes (TODO).",
    allowCommercial: false,
    auth: "nao especificado",
    format: "JSON/YAML",
    pagination: "nao especificado",
    rate: "nao especificado",
  },
  {
    source: "courtlistener",
    terms: "API publica com limites; usar conforme termos da plataforma.",
    allowCommercial: true,
    auth: "token/opcional por endpoint",
    format: "JSON",
    pagination: "limit/offset",
    rate: "throttling por minuto",
  },
  {
    source: "eur-lex",
    terms: "Uso sujeito aos termos da fonte e da API/distribuicao.",
    allowCommercial: true,
    auth: "nao especificado",
    format: "XML/JSON",
    pagination: "nao especificado",
    rate: "nao especificado",
  },
  {
    source: "ecli",
    terms: "Uso sujeito a politica dos provedores ECLI.",
    allowCommercial: true,
    auth: "nao especificado",
    format: "varia",
    pagination: "varia",
    rate: "nao especificado",
  },
  {
    source: "canlii",
    terms: "Uso permitido conforme licenca autorizada da fonte.",
    allowCommercial: false,
    auth: "nao especificado",
    format: "varia",
    pagination: "varia",
    rate: "nao especificado",
  },
  {
    source: "vlex",
    terms: "Uso contratual; bloquear sem contrato/licenca ativa.",
    allowCommercial: false,
    auth: "contratual",
    format: "contratual",
    pagination: "contratual",
    rate: "contratual",
  },
  {
    source: "lexis",
    terms: "Uso contratual; bloquear sem contrato/licenca ativa.",
    allowCommercial: false,
    auth: "contratual",
    format: "contratual",
    pagination: "contratual",
    rate: "contratual",
  },
  {
    source: "westlaw",
    terms: "Uso contratual; bloquear sem contrato/licenca ativa.",
    allowCommercial: false,
    auth: "contratual",
    format: "contratual",
    pagination: "contratual",
    rate: "contratual",
  },
  {
    source: "jstor-tas",
    terms: "Nao treinar IA / nao transformar em produto.",
    allowCommercial: false,
    auth: "contratual",
    format: "nao especificado",
    pagination: "nao especificado",
    rate: "nao especificado",
  },
];

export function checkLicenseGate(source: string, usageModeRaw?: string): { allowed: boolean; reason?: string } {
  const usageMode = String(usageModeRaw || process.env.JURIS_USAGE_MODE || "research").toLowerCase();
  const policy = SOURCE_POLICIES.find((item) => item.source === source);
  if (!policy) {
    return { allowed: false, reason: `Fonte '${source}' nao mapeada em license gate.` };
  }
  if (usageMode === "commercial" && !policy.allowCommercial) {
    return {
      allowed: false,
      reason: `Fonte '${source}' bloqueada para uso comercial. Termos: ${policy.terms}`,
    };
  }
  return { allowed: true };
}
