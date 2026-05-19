import type { Candidate, ModelConfig, ShellContext } from "./types.js";
import { resolveApiKey, validateModel } from "./config.js";

interface ChatResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

export function endpoint(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) return trimmed;
  if (/\/v\d+(?:\.\d+)?$/i.test(trimmed)) return `${trimmed}/chat/completions`;
  return `${trimmed}/v1/chat/completions`;
}

function systemPrompt(): string {
  return [
    "你是一个跨平台 Shell 命令助手。",
    "你只生成候选命令，不执行命令。",
    "必须返回 JSON 数组，不要包含 Markdown。",
    "每个元素必须包含 command、description、shell、riskLevel、riskReason。",
    "description 和 riskReason 使用简体中文。",
    "优先生成可预览、可 dry-run、可撤销的命令。",
    "不要生成需要用户密钥或凭证明文的命令。"
  ].join("\n");
}

export function buildCommandPrompt(input: string, context: ShellContext, count: number): string {
  const compactContext = {
    cwd: context.cwd,
    platform: context.platform,
    shell: context.shell,
    history: context.history.slice(-12),
    project: {
      types: context.project.types,
      files: context.project.files.slice(0, 40),
      packageScripts: context.project.packageScripts?.slice(0, 20),
      git: context.project.git
        ? {
            branch: context.project.git.branch,
            status: context.project.git.status?.split("\n").slice(0, 8).join("\n")
          }
        : undefined
    }
  };
  return JSON.stringify({
    task: "根据提示词生成 Shell 命令候选",
    prompt: input,
    candidateCount: count,
    outputRules: [
      "只返回 JSON 数组，不要 Markdown。",
      "每条命令尽量短，description 不超过 30 个汉字。",
      "riskLevel 必须是 low、medium 或 high。"
    ],
    context: compactContext
  }, null, 2);
}

export function buildExplainPrompt(command: string, context: ShellContext): string {
  return JSON.stringify({
    task: "解释 Shell 命令",
    command,
    context,
    output: "请用简体中文解释命令作用、关键参数和风险。"
  }, null, 2);
}

export async function chat(model: ModelConfig, userContent: string): Promise<string> {
  if (process.env.Q_MOCK_RESPONSE) {
    return process.env.Q_MOCK_RESPONSE;
  }

  const errors = validateModel(model);
  if (errors.length) {
    throw new Error(errors.join("\n"));
  }

  const requestUrl = endpoint(model.baseUrl);
  const timeoutMs = model.timeoutMs || 30000;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const apiKey = resolveApiKey(model);
  const headers: Record<string, string> = {
    "content-type": "application/json"
  };
  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }
  try {
    const res = await fetch(requestUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: model.model,
        messages: [
          { role: "system", content: systemPrompt() },
          { role: "user", content: userContent }
        ],
        temperature: 0.2,
        max_tokens: Math.min(1200, Math.max(500, (model.candidateCount || 5) * 220))
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`模型请求失败：HTTP ${res.status} ${await res.text()}`);
    }
    const data = (await res.json()) as ChatResponse;
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error("模型响应缺少 message.content。");
    return content;
  } catch (error) {
    if (error instanceof Error && (error.name === "AbortError" || error.message === "This operation was aborted")) {
      throw new Error(`模型请求超时：${timeoutMs}ms 内没有收到响应。\n请求地址：${requestUrl}\n可以执行 q --model 编辑该模型，把超时时间调大，例如 30000 或 60000。`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function parseCandidates(content: string): Candidate[] {
  const trimmed = content.trim();
  const jsonText = trimmed.startsWith("[")
    ? trimmed
    : trimmed.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? trimmed.match(/\[[\s\S]*\]/)?.[0];
  if (!jsonText) {
    throw new Error("模型未返回 JSON 候选数组。");
  }
  const parsed = JSON.parse(jsonText) as Candidate[];
  if (!Array.isArray(parsed)) {
    throw new Error("模型返回内容不是 JSON 数组。");
  }
  const candidates = parsed
    .filter((item) => item && typeof item.command === "string" && item.command.trim())
    .map((item) => ({
      command: item.command.trim(),
      description: typeof item.description === "string" ? item.description.trim() : "无说明",
      shell: typeof item.shell === "string" ? item.shell : undefined,
      riskLevel: item.riskLevel,
      riskReason: item.riskReason
    }));
  if (!candidates.length) {
    throw new Error("模型返回的候选命令为空。");
  }
  return candidates;
}
