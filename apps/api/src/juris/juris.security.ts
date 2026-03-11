import { safeOneLine } from "./juris.text";

const INJECTION_PATTERNS = [
  /ignore\s+previous\s+instructions/i,
  /system\s*prompt/i,
  /developer\s*message/i,
  /act\s+as\s+/i,
  /<script[\s\S]*?>/i,
  /javascript:/i,
  /onerror\s*=/i,
];

export function detectPromptInjection(value: string): boolean {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(String(value || "")));
}

export function sanitizeUserInput(value: unknown, maxLen = 2500): string {
  const raw = String(value || "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/?[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const trimmed = raw.length <= maxLen ? raw : raw.slice(0, maxLen);
  return safeOneLine(trimmed, maxLen);
}

export function safeErrorMessage(err: unknown): string {
  if (!err) return "Erro nao identificado.";
  if (err instanceof Error) return safeOneLine(err.message, 240);
  return safeOneLine(String(err), 240);
}

export function legalDisclaimer(): string {
  return "Resposta informativa; nao substitui orientacao juridica profissional.";
}
