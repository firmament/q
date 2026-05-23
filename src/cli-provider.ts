import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ModelConfig } from "./types.js";
import { providerCommand } from "./model-provider.js";
import type { TraceOptions } from "./trace.js";
import { traceLog } from "./trace.js";

export type CliResponseMode = "candidate" | "text" | "test";

interface CliInvocation {
  command: string;
  args: string[];
  lastMessagePath?: string;
  cleanup?: () => Promise<void>;
}

interface SpawnResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  signal?: NodeJS.Signals;
}

function wrapCliPrompt(provider: ModelConfig["provider"], prompt: string, responseMode: CliResponseMode): string {
  const target = responseMode === "candidate"
    ? "只输出 JSON 数组，每个元素包含 command、description、shell、riskLevel、riskReason。"
    : responseMode === "text"
      ? "只输出最终中文解释，不要 Markdown，不要额外寒暄。"
      : "只输出一个极短的纯文本 pong，用来检查 CLI 是否可用。";
  return [
    "你是 q 的底层命令生成后端。",
    `当前调用来源：${provider}。`,
    target,
    "不要执行命令，不要调用工具，不要输出思考过程或推理步骤。",
    "如果你是代理型 CLI，也只返回最终结果。",
    "",
    prompt
  ].join("\n");
}

function summarizeOutput(value: string): string {
  return value.length > 1000 ? `${value.slice(0, 1000)}...` : value;
}

function extractStrings(value: unknown, preferredKeys = new Set(["text", "content", "message", "result", "output", "delta", "final"])): string[] {
  if (typeof value === "string") return [value];
  if (!value || typeof value !== "object") return [];
  if (Array.isArray(value)) {
    return value.flatMap((item) => extractStrings(item, preferredKeys));
  }
  const object = value as Record<string, unknown>;
  const preferred: string[] = [];
  const fallback: string[] = [];
  for (const [key, item] of Object.entries(object)) {
    const target = preferredKeys.has(key) ? preferred : fallback;
    target.push(...extractStrings(item, preferredKeys));
  }
  return preferred.length ? preferred : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function stringField(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function eventLabel(record: Record<string, unknown>): string {
  return [
    stringField(record.type),
    stringField(record.event),
    stringField(record.kind),
    stringField(record.subtype),
    stringField(record.status)
  ].filter(Boolean).join(":").toLowerCase();
}

function pickBest(values: string[]): string | undefined {
  if (!values.length) return undefined;
  return values.sort((left, right) => right.length - left.length)[0]?.trim() || undefined;
}

function extractFinalCandidate(record: Record<string, unknown>): string[] {
  return [
    ...extractStrings(record.result, new Set(["text", "content", "message", "output", "final"])),
    ...extractStrings(record.final, new Set(["text", "content", "message", "output", "result"])),
    ...extractStrings(record.message, new Set(["content", "text", "output", "result", "final"])),
    ...extractStrings(record.content, new Set(["text", "message", "output", "result", "final"])),
    ...extractStrings(record.output, new Set(["text", "content", "message", "result", "final"])),
    ...extractStrings(record.text, new Set(["text"]))
  ].map((item) => item.trim()).filter(Boolean);
}

function extractDeltaCandidate(record: Record<string, unknown>): string[] {
  return [
    ...extractStrings(record.delta, new Set(["text", "content", "message", "delta"])),
    ...extractStrings(record.text, new Set(["text"])),
    ...extractStrings(record.content, new Set(["text", "delta"]))
  ].map((item) => item.trim()).filter(Boolean);
}

function parseJsonLines(stdout: string): string | undefined {
  const lines = stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const finals: string[] = [];
  const normals: string[] = [];
  const deltas: string[] = [];
  for (const line of lines) {
    try {
      const parsed = JSON.parse(line) as unknown;
      if (!isRecord(parsed)) {
        normals.push(...extractStrings(parsed).map((item) => item.trim()).filter(Boolean));
        continue;
      }
      const label = eventLabel(parsed);
      if (/(^|:)(result|final|completed|complete|done|message_stop|response.completed)(:|$)/i.test(label)) {
        finals.push(...extractFinalCandidate(parsed));
        continue;
      }
      if (/(^|:)(delta|partial|chunk|stream)(:|$)/i.test(label)) {
        deltas.push(...extractDeltaCandidate(parsed));
        continue;
      }
      if ("result" in parsed || "final" in parsed) {
        finals.push(...extractFinalCandidate(parsed));
        continue;
      }
      normals.push(...extractFinalCandidate(parsed));
    } catch {
      continue;
    }
  }
  return pickBest(finals) ?? pickBest(normals) ?? pickBest(deltas);
}

async function buildCodexSchema(): Promise<{ schemaPath: string; cleanup: () => Promise<void> }> {
  const dir = await mkdtemp(join(tmpdir(), "q-codex-schema-"));
  const schemaPath = join(dir, "schema.json");
  const schema = {
    type: "array",
    items: {
      type: "object",
      properties: {
        command: { type: "string" },
        description: { type: "string" },
        shell: { type: "string" },
        riskLevel: { type: "string" },
        riskReason: { type: "string" }
      },
      required: ["command", "description"]
    }
  };
  await writeFile(schemaPath, `${JSON.stringify(schema, null, 2)}\n`, "utf8");
  return {
    schemaPath,
    cleanup: async () => {
      await rm(dir, { recursive: true, force: true });
    }
  };
}

async function buildInvocation(model: ModelConfig, prompt: string, responseMode: CliResponseMode): Promise<CliInvocation> {
  const wrappedPrompt = wrapCliPrompt(model.provider, prompt, responseMode);
  if (model.provider === "claude-cli") {
    const args = ["-p", wrappedPrompt, "--output-format", "stream-json", "--verbose"];
    if (model.model) args.push("--model", model.model);
    return { command: "claude", args };
  }
  if (model.provider === "gemini-cli") {
    const args = ["-p", wrappedPrompt, "--output-format", "stream-json"];
    if (model.model) args.push("-m", model.model);
    return { command: "gemini", args };
  }
  const workDir = await mkdtemp(join(tmpdir(), "q-codex-output-"));
  const lastMessagePath = join(workDir, "last-message.txt");
  const schema = responseMode === "candidate" ? await buildCodexSchema() : undefined;
  const args = ["exec", "--json", "-o", lastMessagePath];
  if (schema) args.push("--output-schema", schema.schemaPath);
  if (model.model) args.push("-m", model.model);
  args.push(wrappedPrompt);
  return {
    command: "codex",
    args,
    lastMessagePath,
    cleanup: async () => {
      await schema?.cleanup();
      await rm(workDir, { recursive: true, force: true });
    }
  };
}

function spawnCommand(command: string, args: string[], timeoutMs: number): Promise<SpawnResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGTERM");
      reject(new Error(`timeout:${timeoutMs}`));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timeout);
      if (settled) return;
      settled = true;
      reject(error);
    });
    child.on("close", (exitCode, signal) => {
      clearTimeout(timeout);
      if (settled) return;
      settled = true;
      resolve({ stdout, stderr, exitCode: exitCode ?? 0, signal: signal ?? undefined });
    });
  });
}

function parseCliResult(model: ModelConfig, stdout: string, lastMessage?: string): string {
  const last = lastMessage?.trim();
  if (last) return last;
  const jsonLineText = parseJsonLines(stdout);
  if (jsonLineText) return jsonLineText;
  return stdout.trim();
}

function commandNotFoundMessage(model: ModelConfig): string {
  const command = providerCommand(model.provider) ?? model.provider;
  return `未找到本机 CLI：${command}\n请先确认 ${command} 已安装并可在终端中直接执行。`;
}

function timeoutMessage(model: ModelConfig): string {
  return `模型请求超时：${model.timeoutMs}ms 内没有收到响应。\n当前 provider：${providerCommand(model.provider) ?? model.provider}\n可以执行 q --model 编辑该模型，把超时时间调大，例如 30000 或 60000。`;
}

export async function runCliProvider(model: ModelConfig, prompt: string, responseMode: CliResponseMode, trace?: TraceOptions): Promise<string> {
  const invocation = await buildInvocation(model, prompt, responseMode);
  traceLog(trace, "request", {
    provider: model.provider,
    command: invocation.command,
    args: invocation.args,
    timeoutMs: model.timeoutMs || 30000
  });
  try {
    const result = await spawnCommand(invocation.command, invocation.args, model.timeoutMs || 30000);
    const lastMessage = invocation.lastMessagePath ? await readFile(invocation.lastMessagePath, "utf8").catch(() => "") : "";
    traceLog(trace, "response", {
      provider: model.provider,
      exitCode: result.exitCode,
      signal: result.signal,
      stdout: summarizeOutput(result.stdout),
      stderr: summarizeOutput(result.stderr),
      lastMessage: summarizeOutput(lastMessage)
    });
    const content = parseCliResult(model, result.stdout, lastMessage);
    if (result.exitCode !== 0) {
      const errorText = result.stderr.trim() || content || `exit ${result.exitCode}`;
      throw new Error(`CLI 调用失败：${providerCommand(model.provider) ?? model.provider}\n${errorText}`);
    }
    if (!content) {
      const stderrText = result.stderr.trim();
      if (stderrText) {
        throw new Error(`CLI 调用未返回可用内容：${stderrText}`);
      }
      throw new Error("CLI 调用未返回可用内容。");
    }
    return content;
  } catch (error) {
    traceLog(trace, "error", {
      provider: model.provider,
      message: error instanceof Error ? error.message : String(error)
    });
    if (error instanceof Error) {
      if ("code" in error && (error as NodeJS.ErrnoException).code === "ENOENT") {
        throw new Error(commandNotFoundMessage(model));
      }
      if (error.message === `timeout:${model.timeoutMs || 30000}`) {
        throw new Error(timeoutMessage(model));
      }
    }
    throw error;
  } finally {
    await invocation.cleanup?.();
  }
}

export const __cliProviderTest = {
  parseJsonLines
};
