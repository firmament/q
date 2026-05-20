import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { homedir, platform } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ProjectInfo, ShellContext } from "./types.js";

const execFileAsync = promisify(execFile);
const SENSITIVE_PATTERN = /(password|passwd|token|secret|api[_-]?key|apikey|authorization)/i;
const CONTEXT_CACHE_TTL_MS = 5000;
const GIT_COMMAND_TIMEOUT_MS = 300;

const shellContextCache = new Map<string, { expiresAt: number; value: ShellContext }>();

export function detectShell(): string {
  if (platform() === "win32") return "powershell";
  const shell = process.env.SHELL ? basename(process.env.SHELL) : "";
  return shell || "unknown";
}

export function filterSensitiveHistory(lines: string[]): string[] {
  return lines
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !SENSITIVE_PATTERN.test(line));
}

function zshCommand(line: string): string {
  const match = line.match(/^:\s+\d+:\d+;(.*)$/);
  return match?.[1] ?? line;
}

function fishCommands(raw: string): string[] {
  return raw
    .split("\n")
    .filter((line) => line.startsWith("- cmd:"))
    .map((line) => line.replace(/^- cmd:\s*/, "").replace(/\\n/g, "\n"));
}

function powershellHistoryPath(): string {
  if (platform() === "win32") {
    const appData = process.env.APPDATA ?? join(homedir(), "AppData", "Roaming");
    return join(appData, "Microsoft", "Windows", "PowerShell", "PSReadLine", "ConsoleHost_history.txt");
  }
  return join(homedir(), ".local", "share", "powershell", "PSReadLine", "ConsoleHost_history.txt");
}

export async function readShellHistory(shell = detectShell(), limit = 50): Promise<string[]> {
  const home = homedir();
  const candidates: Array<{ name: string; path: string; parser?: (raw: string) => string[] }> = [
    { name: "zsh", path: join(home, ".zsh_history"), parser: (raw) => raw.split("\n").map(zshCommand) },
    { name: "bash", path: join(home, ".bash_history") },
    { name: "fish", path: join(home, ".local", "share", "fish", "fish_history"), parser: fishCommands },
    { name: "powershell", path: powershellHistoryPath() }
  ];
  const preferred = candidates.find((item) => shell.toLowerCase().includes(item.name));
  const ordered = preferred ? [preferred, ...candidates.filter((item) => item !== preferred)] : candidates;

  for (const item of ordered) {
    if (!existsSync(item.path)) continue;
    try {
      const raw = await readFile(item.path, "utf8");
      const lines = item.parser ? item.parser(raw) : raw.split(/\r?\n/);
      return filterSensitiveHistory(lines).slice(-limit);
    } catch {
      continue;
    }
  }
  return [];
}

async function listFiles(cwd: string): Promise<string[]> {
  try {
    const entries = await readdir(cwd, { withFileTypes: true });
    return entries.slice(0, 80).map((entry) => `${entry.name}${entry.isDirectory() ? "/" : ""}`);
  } catch {
    return [];
  }
}

async function readPackageScripts(cwd: string): Promise<string[] | undefined> {
  const path = join(cwd, "package.json");
  if (!existsSync(path)) return undefined;
  try {
    const pkg = JSON.parse(await readFile(path, "utf8")) as { scripts?: Record<string, string> };
    return pkg.scripts ? Object.keys(pkg.scripts) : undefined;
  } catch {
    return undefined;
  }
}

async function gitInfo(cwd: string): Promise<ProjectInfo["git"] | undefined> {
  try {
    const [{ stdout: branch }, { stdout: status }] = await Promise.all([
      execFileAsync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd, timeout: GIT_COMMAND_TIMEOUT_MS }),
      execFileAsync("git", ["status", "--short", "--untracked-files=no"], { cwd, timeout: GIT_COMMAND_TIMEOUT_MS })
    ]);
    return {
      branch: branch.trim(),
      status: status.trim().split("\n").filter(Boolean).slice(0, 20).join("\n")
    };
  } catch {
    return undefined;
  }
}

export async function collectProjectInfo(cwd = process.cwd()): Promise<ProjectInfo> {
  const [files, packageScripts, git] = await Promise.all([
    listFiles(cwd),
    readPackageScripts(cwd),
    gitInfo(cwd)
  ]);
  const fileSet = new Set(files.map((file) => file.replace(/\/$/, "")));
  const types: string[] = [];
  if (fileSet.has("package.json")) types.push("node");
  if (fileSet.has("pom.xml")) types.push("maven");
  if (fileSet.has("build.gradle") || fileSet.has("settings.gradle")) types.push("gradle");
  if (fileSet.has("pyproject.toml") || fileSet.has("requirements.txt")) types.push("python");
  if (fileSet.has("go.mod")) types.push("go");
  if (fileSet.has("Cargo.toml")) types.push("rust");
  if (fileSet.has("Dockerfile") || fileSet.has("docker-compose.yml") || fileSet.has("compose.yml")) types.push("docker");
  if (git) types.push("git");

  return {
    types,
    files,
    packageScripts,
    git
  };
}

export async function collectShellContext(cwd = process.cwd()): Promise<ShellContext> {
  const cached = shellContextCache.get(cwd);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }
  const shell = detectShell();
  const [history, project] = await Promise.all([
    readShellHistory(shell),
    collectProjectInfo(cwd)
  ]);
  const context = {
    cwd,
    platform: platform(),
    shell,
    history,
    project
  };
  shellContextCache.set(cwd, {
    value: context,
    expiresAt: Date.now() + CONTEXT_CACHE_TTL_MS
  });
  return context;
}
