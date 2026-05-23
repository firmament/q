import type { ModelConfig, ModelProvider } from "./types.js";

export interface ProviderMeta {
  provider: ModelProvider;
  label: string;
  summary: string;
  command?: string;
}

export const PROVIDER_OPTIONS: ProviderMeta[] = [
  {
    provider: "openai-http",
    label: "OpenAI-compatible API",
    summary: "通过 Base URL + API Key 调用兼容 Chat Completions 的 HTTP 服务。"
  },
  {
    provider: "claude-cli",
    label: "Claude Code CLI",
    summary: "通过本机 claude 子进程进行非交互调用。",
    command: "claude"
  },
  {
    provider: "codex-cli",
    label: "Codex CLI",
    summary: "通过本机 codex 子进程进行非交互调用。",
    command: "codex"
  },
  {
    provider: "gemini-cli",
    label: "Gemini CLI",
    summary: "通过本机 gemini 子进程进行非交互调用。",
    command: "gemini"
  }
];

export function isCliProvider(provider: ModelProvider): boolean {
  return provider !== "openai-http";
}

export function providerMeta(provider: ModelProvider): ProviderMeta {
  return PROVIDER_OPTIONS.find((item) => item.provider === provider) ?? PROVIDER_OPTIONS[0]!;
}

export function providerLabel(provider: ModelProvider): string {
  return providerMeta(provider).label;
}

export function providerCommand(provider: ModelProvider): string | undefined {
  return providerMeta(provider).command;
}

export function providerLocationLabel(model: ModelConfig): string {
  if (isCliProvider(model.provider)) {
    return providerCommand(model.provider) ?? "未知命令";
  }
  return model.baseUrl || "未配置";
}
