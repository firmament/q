import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { configPath } from "./config.js";
import type { HistoryEntry } from "./types.js";

export function historyPath(): string {
  return join(dirname(configPath()), "history.json");
}

export async function loadHistory(path = historyPath()): Promise<HistoryEntry[]> {
  if (!existsSync(path)) return [];
  try {
    const parsed = JSON.parse(await readFile(path, "utf8")) as HistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveHistory(entries: HistoryEntry[], path = historyPath()): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(entries.slice(0, 100), null, 2)}\n`, { mode: 0o600 });
}

export async function recordHistory(entry: HistoryEntry): Promise<void> {
  const entries = await loadHistory();
  await saveHistory([entry, ...entries].slice(0, 100));
}
