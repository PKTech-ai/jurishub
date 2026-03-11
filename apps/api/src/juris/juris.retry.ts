export class RetryableHttpError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly source: string,
  ) {
    super(message);
    this.name = "RetryableHttpError";
  }
}

interface RetryOptions {
  retries?: number;
  minDelayMs?: number;
  maxDelayMs?: number;
  factor?: number;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryable(err: unknown): boolean {
  if (err instanceof RetryableHttpError) return true;
  if (!(err instanceof Error)) return false;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("429") || msg.includes("503") || msg.includes("504") || msg.includes("timeout");
}

export async function retryWithBackoff<T>(
  operation: () => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const retries = opts.retries ?? 3;
  const minDelayMs = opts.minDelayMs ?? 200;
  const maxDelayMs = opts.maxDelayMs ?? 3000;
  const factor = opts.factor ?? 2;

  let attempt = 0;
  let delay = minDelayMs;
  let lastError: unknown = null;
  while (attempt <= retries) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (!isRetryable(err) || attempt >= retries) break;
      const jitter = Math.floor(Math.random() * 50);
      await wait(Math.min(maxDelayMs, delay) + jitter);
      delay = Math.min(maxDelayMs, Math.floor(delay * factor));
      attempt += 1;
    }
  }
  throw lastError;
}
