import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { JurisIndexSnapshot } from "./juris.index";

export interface JurisPersistedState {
  version: number;
  saved_at: string;
  last_datajud_sync_at?: string;
  index: JurisIndexSnapshot;
}

function defaultSnapshotPath(): string {
  const cwd = process.cwd().replace(/\\/g, "/");
  const inApiWorkspace = cwd.endsWith("/apps/api");
  return inApiWorkspace
    ? path.resolve(process.cwd(), "data", "juris-index.snapshot.json")
    : path.resolve(process.cwd(), "apps", "api", "data", "juris-index.snapshot.json");
}

function normalizeLoadedState(raw: unknown): JurisPersistedState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const index = row.index;
  if (!index || typeof index !== "object" || Array.isArray(index)) return null;
  const indexRow = index as Record<string, unknown>;
  return {
    version: Number(row.version || 1) || 1,
    saved_at: String(row.saved_at || new Date().toISOString()),
    last_datajud_sync_at: row.last_datajud_sync_at ? String(row.last_datajud_sync_at) : undefined,
    index: {
      version: Number(indexRow.version || 1) || 1,
      created_at: String(indexRow.created_at || new Date().toISOString()),
      chunks: Array.isArray(indexRow.chunks) ? (indexRow.chunks as JurisIndexSnapshot["chunks"]) : [],
      meta: indexRow.meta && typeof indexRow.meta === "object" && !Array.isArray(indexRow.meta)
        ? (indexRow.meta as Record<string, unknown>)
        : undefined,
    },
  };
}

export class JurisStorage {
  readonly filePath: string;

  constructor(filePath = String(process.env.JURIS_INDEX_SNAPSHOT_PATH || "").trim()) {
    this.filePath = filePath ? path.resolve(filePath) : defaultSnapshotPath();
  }

  async load(): Promise<JurisPersistedState | null> {
    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as unknown;
      return normalizeLoadedState(parsed);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "ENOENT") return null;
      return null;
    }
  }

  async save(state: JurisPersistedState): Promise<void> {
    const body = `${JSON.stringify(state)}\n`;
    await mkdir(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    await writeFile(tmp, body, "utf8");
    await rename(tmp, this.filePath);
  }
}
