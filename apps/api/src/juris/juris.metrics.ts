import { safeOneLine } from "./juris.text";

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const pos = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length) - 1));
  return sorted[pos] || 0;
}

function labelsToProm(labels: Record<string, string>): string {
  const pairs = Object.entries(labels)
    .map(([key, value]) => `${key}="${safeOneLine(value, 60)}"`)
    .join(",");
  return `{${pairs}}`;
}

export class JurisMetrics {
  private readonly counters = new Map<string, number>();
  private readonly series = new Map<string, number[]>();

  increment(name: string, value = 1): void {
    this.counters.set(name, (this.counters.get(name) || 0) + value);
  }

  incrementLabeled(name: string, labels: Record<string, string>, value = 1): void {
    this.increment(`${name}${labelsToProm(labels)}`, value);
  }

  observe(name: string, valueMs: number): void {
    const safe = Number.isFinite(valueMs) && valueMs >= 0 ? valueMs : 0;
    const current = this.series.get(name) || [];
    current.push(safe);
    if (current.length > 5000) current.splice(0, current.length - 5000);
    this.series.set(name, current);
  }

  getPercentiles(name: string): { p95: number; p99: number } {
    const values = this.series.get(name) || [];
    return {
      p95: percentile(values, 95),
      p99: percentile(values, 99),
    };
  }

  snapshot(): {
    counters: Record<string, number>;
    p95: Record<string, number>;
    p99: Record<string, number>;
  } {
    const counters: Record<string, number> = {};
    for (const [k, v] of this.counters.entries()) counters[k] = v;

    const p95: Record<string, number> = {};
    const p99: Record<string, number> = {};
    for (const key of this.series.keys()) {
      const perc = this.getPercentiles(key);
      p95[key] = perc.p95;
      p99[key] = perc.p99;
    }

    return { counters, p95, p99 };
  }

  toPrometheus(): string {
    const lines: string[] = [];
    lines.push("# HELP juris_counter_total Generic Juris counters");
    lines.push("# TYPE juris_counter_total counter");
    for (const [key, value] of this.counters.entries()) {
      if (key.includes("{")) {
        lines.push(`juris_counter_total${key.slice(key.indexOf("{"))} ${value}`);
      } else {
        lines.push(`juris_counter_total{name="${key}"} ${value}`);
      }
    }

    lines.push("# HELP juris_stage_latency_ms_p95 Stage p95 latency in ms");
    lines.push("# TYPE juris_stage_latency_ms_p95 gauge");
    lines.push("# HELP juris_stage_latency_ms_p99 Stage p99 latency in ms");
    lines.push("# TYPE juris_stage_latency_ms_p99 gauge");
    for (const key of this.series.keys()) {
      const { p95, p99 } = this.getPercentiles(key);
      lines.push(`juris_stage_latency_ms_p95{stage="${safeOneLine(key, 60)}"} ${p95.toFixed(2)}`);
      lines.push(`juris_stage_latency_ms_p99{stage="${safeOneLine(key, 60)}"} ${p99.toFixed(2)}`);
    }

    return `${lines.join("\n")}\n`;
  }
}
