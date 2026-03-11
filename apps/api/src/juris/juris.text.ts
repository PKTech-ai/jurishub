import { createHash } from "node:crypto";

const STOPWORDS = new Set([
  "a",
  "ao",
  "aos",
  "as",
  "com",
  "como",
  "da",
  "das",
  "de",
  "do",
  "dos",
  "e",
  "em",
  "entre",
  "na",
  "nas",
  "no",
  "nos",
  "o",
  "os",
  "ou",
  "para",
  "por",
  "que",
  "se",
  "sem",
  "sob",
  "uma",
  "um",
  "uns",
  "umas",
]);

const CNJ_GROUP_RE = /(\d{7})\D*(\d{2})\D*(\d{4})\D*(\d)\D*(\d{2})\D*(\d{4})/;
const CNJ_DIGITS_RE = /\d{20}/;

export function normalizeText(value: string): string {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function safeOneLine(value: unknown, maxLen = 400): string {
  const cleaned = String(value || "")
    .replace(/\s+/g, " ")
    .replace(/[<>]/g, "")
    .trim();
  return cleaned.length <= maxLen ? cleaned : `${cleaned.slice(0, maxLen - 3)}...`;
}

export function tokenize(value: string): string[] {
  const normalized = normalizeText(value);
  if (!normalized) return [];
  return normalized
    .split(/[^a-z0-9]+/g)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

export function frequency(tokens: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  tokens.forEach((token) => {
    out[token] = (out[token] || 0) + 1;
  });
  return out;
}

export function sha256(value: string): string {
  return createHash("sha256").update(String(value || ""), "utf8").digest("hex");
}

export function shortHash(value: string, length = 16): string {
  return sha256(value).slice(0, length);
}

export function parseDateToIso(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
}

export function parseDateEpoch(value: unknown): number | null {
  if (!value) return null;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date.getTime();
}

export function splitParagraphs(value: string): string[] {
  return String(value || "")
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function splitByLength(value: string, maxLen = 900, overlap = 120): string[] {
  const text = String(value || "").trim();
  if (!text) return [];
  if (text.length <= maxLen) return [text];

  const parts: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + maxLen, text.length);
    const chunk = text.slice(start, end).trim();
    if (chunk) parts.push(chunk);
    if (end >= text.length) break;
    start = Math.max(0, end - overlap);
  }
  return parts;
}

export function hashEmbedding(text: string, dims = 64): number[] {
  const vector = new Array<number>(dims).fill(0);
  const tokens = tokenize(text);
  if (!tokens.length) return vector;
  tokens.forEach((token, tokenIndex) => {
    const h = sha256(`${token}:${tokenIndex}`);
    for (let i = 0; i < dims; i += 1) {
      const hex = h.slice((i * 2) % (h.length - 2), ((i * 2) % (h.length - 2)) + 2);
      const value = parseInt(hex, 16);
      const signed = (value / 255) * 2 - 1;
      vector[i] += signed;
    }
  });
  return normalizeVector(vector);
}

export function dot(a: number[], b: number[]): number {
  const size = Math.min(a.length, b.length);
  let out = 0;
  for (let i = 0; i < size; i += 1) out += a[i] * b[i];
  return out;
}

export function magnitude(vector: number[]): number {
  return Math.sqrt(vector.reduce((acc, curr) => acc + curr * curr, 0));
}

export function normalizeVector(vector: number[]): number[] {
  const mag = magnitude(vector);
  if (!mag) return vector.slice();
  return vector.map((v) => v / mag);
}

export function cosine(a: number[], b: number[]): number {
  const ma = magnitude(a);
  const mb = magnitude(b);
  if (!ma || !mb) return 0;
  return dot(a, b) / (ma * mb);
}

export function formatCnj(digits: string): string {
  return `${digits.slice(0, 7)}-${digits.slice(7, 9)}.${digits.slice(9, 13)}.${digits.slice(13, 14)}.${digits.slice(14, 16)}.${digits.slice(16, 20)}`;
}

export function normalizeCnj(value: string): { digits: string; formatted: string } | null {
  const text = String(value || "").trim();
  if (!text) return null;

  const grouped = text.match(CNJ_GROUP_RE);
  if (grouped) {
    const digits = grouped.slice(1).join("");
    return { digits, formatted: formatCnj(digits) };
  }

  const digits = text.replace(/\D+/g, "").match(CNJ_DIGITS_RE);
  if (!digits) return null;
  return { digits: digits[0], formatted: formatCnj(digits[0]) };
}
