import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir, platform } from "node:os";
import type { AppConfig, ModelConfig } from "./types.js";

const DEFAULT_CONFIG: AppConfig = { models: [] };

export function configPath(): string {
  if (platform() === "win32") {
    return join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "q", "config.json");
  }
  return join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "q", "config.json");
}

export async function loadConfig(path = configPath()): Promise<AppConfig> {
  if (!existsSync(path)) {
    return { ...DEFAULT_CONFIG };
  }
  const raw = await readFile(path, "utf8");
  const parsed = JSON.parse(raw) as AppConfig;
  return {
    defaultModel: parsed.defaultModel,
    models: Array.isArray(parsed.models) ? parsed.models : []
  };
}

export async function saveConfig(config: AppConfig, path = configPath()): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  if (platform() !== "win32") {
    await chmod(path, 0o600);
  }
}

export function resolveDefaultModel(config: AppConfig): ModelConfig | undefined {
  if (!config.models.length) return undefined;
  const selected = config.defaultModel
    ? config.models.find((model) => model.name === config.defaultModel)
    : undefined;
  return selected ?? config.models[0];
}

export function resolveApiKey(model: ModelConfig): string | undefined {
  return process.env.Q_API_KEY || model.apiKey;
}

export function validateModel(model: ModelConfig | undefined): string[] {
  const errors: string[] = [];
  if (!model) {
    return ["未找到默认模型配置，请先执行 q --model。"];
  }
  if (!model.baseUrl) errors.push("模型配置缺少 Base URL。");
  if (!model.model) errors.push("模型配置缺少模型名。");
  return errors;
}

export function upsertModel(config: AppConfig, model: ModelConfig): AppConfig {
  const models = config.models.filter((item) => item.name !== model.name);
  models.push(model);
  return {
    ...config,
    models,
    defaultModel: config.defaultModel ?? model.name
  };
}
