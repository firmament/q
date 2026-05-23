import type { Candidate, ModelConfig, ShellContext } from "./types.js";
import { resolveApiKey, validateModel } from "./config.js";
import { runCliProvider } from "./cli-provider.js";
import { isCliProvider } from "./model-provider.js";
import type { TraceOptions } from "./trace.js";
import { traceLog } from "./trace.js";

const PROMPT_HISTORY_LIMIT = 6;
const PROMPT_FILE_LIMIT = 16;
const PROMPT_SCRIPT_LIMIT = 8;
const PROMPT_GIT_STATUS_LIMIT = 4;

interface ChatResponse {
  choices?: Array<{
    finish_reason?: string | null;
    text?: string;
    message?: {
      content?: string | Array<{ type?: string; text?: string }> | null;
      reasoning_content?: string;
    };
  }>;
}

export interface ChatOptions extends TraceOptions {
  responseMode?: "candidate" | "text";
  retryUserContent?: string;
}

interface CandidateEnvelope {
  candidates?: Candidate[];
  commands?: Candidate[];
  items?: Candidate[];
  data?: Candidate[];
  result?: Candidate[];
}

function looksLikeShellCommand(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || /\*\*/.test(trimmed) || /[:：]\s*$/.test(trimmed)) return false;
  return /^(?:sudo\s+)?(?:[./~]|[a-z])[^\s]*(?:\s+.+)?$/.test(trimmed);
}

function parseReasoningCandidates(content: string): Candidate[] {
  const lines = content.split(/\r?\n/);
  const candidates: Candidate[] = [];
  let current: Candidate | undefined;

  const flush = () => {
    if (!current?.command) return;
    candidates.push({
      command: current.command.trim(),
      description: (current.description || "模型给出了候选命令草稿。").trim(),
      shell: current.shell?.trim(),
      riskLevel: current.riskLevel,
      riskReason: (current.riskReason || "模型未显式说明风险，已交由本地规则复核。").trim()
    });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const candidateMatch = line.match(/^(?:[-*]\s*)?(?:Candidate|候选)\s*\d+\s*:\s*`([^`]+)`/i);
    if (candidateMatch) {
      flush();
      current = { command: candidateMatch[1] ?? "", description: "", riskReason: "" };
      continue;
    }

    const numberedCandidateMatch = line.match(/^\d+\.\s*`([^`]+)`(?:\s*-\s*(.+))?$/);
    if (numberedCandidateMatch) {
      flush();
      current = {
        command: numberedCandidateMatch[1] ?? "",
        description: numberedCandidateMatch[2] ?? "",
        riskReason: ""
      };
      continue;
    }

    const numberedPlainCommandMatch = line.match(/^\d+\.\s*((?:sudo\s+)?(?:[./~]|[a-z])[^\s]*(?:\s+.+)?)$/);
    if (numberedPlainCommandMatch && looksLikeShellCommand(numberedPlainCommandMatch[1] ?? "")) {
      flush();
      current = {
        command: numberedPlainCommandMatch[1] ?? "",
        description: "",
        riskReason: ""
      };
      continue;
    }

    if (!current) continue;

    const commandOnly = line.match(/^(?:command|命令)\s*:\s*`?(.+?)`?$/i);
    if (commandOnly) {
      current.command = commandOnly[1] ?? current.command;
      continue;
    }

    const descriptionMatch = line.match(/^(?:[-*]\s*)?(?:description|描述)\s*:\s*(.+)$/i);
    if (descriptionMatch) {
      current.description = descriptionMatch[1];
      continue;
    }

    const shellMatch = line.match(/^(?:[-*]\s*)?shell\s*:\s*(.+)$/i);
    if (shellMatch) {
      current.shell = shellMatch[1];
      continue;
    }

    const riskLevelMatch = line.match(/^(?:[-*]\s*)?(?:riskLevel|风险等级|风险)\s*:\s*(low|medium|high|低风险|中风险|高风险)\b/i);
    if (riskLevelMatch) {
      const raw = riskLevelMatch[1]?.toLowerCase();
      current.riskLevel = raw === "低风险" ? "low" : raw === "中风险" ? "medium" : raw === "高风险" ? "high" : raw as Candidate["riskLevel"];
      continue;
    }

    const riskReasonMatch = line.match(/^(?:[-*]\s*)?(?:riskReason|风险原因|原因)\s*:\s*(.+)$/i);
    if (riskReasonMatch) {
      current.riskReason = riskReasonMatch[1];
      continue;
    }

    if (!current.description) {
      const proseDescription = line.match(/^(?:description|描述)\s*[:：]?\s*(.+)$/i);
      if (proseDescription) {
        current.description = proseDescription[1];
      }
    }
  }

  flush();
  return candidates;
}

export function endpoint(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) return trimmed;
  if (/\/v\d+(?:\.\d+)?$/i.test(trimmed)) return `${trimmed}/chat/completions`;
  return `${trimmed}/v1/chat/completions`;
}

function providerSystemPrompt(provider: ModelConfig["provider"], finalOnly = false): string {
  if (isCliProvider(provider)) {
    const lines = [
      "你是一个跨平台 Shell 命令助手。",
      "不要执行命令，不要调用工具。",
      "必须只输出最终结果，不要包含思考过程或推理步骤。"
    ];
    if (finalOnly) {
      lines.push("这一次只允许输出最终答案。");
    }
    return lines.join("\n");
  }
  return systemPrompt(finalOnly);
}

function systemPrompt(finalOnly = false): string {
  const lines = [
    "你是一个跨平台 Shell 命令助手。",
    "你只生成候选命令，不执行命令。",
    "必须返回 JSON 数组，不要包含 Markdown。",
    "每个元素必须包含 command、description、shell、riskLevel、riskReason。",
    "description 和 riskReason 使用简体中文。",
    "优先生成可预览、可 dry-run、可撤销的命令。",
    "不要生成需要用户密钥或凭证明文的命令。",
    "不要输出思考过程、分析过程、reasoning_content 或额外解释。"
  ];
  if (finalOnly) {
    lines.push("你之前已经输出过思考过程了，这一次只允许输出最终答案。");
  }
  return lines.join("\n");
}

export function buildCommandPrompt(input: string, context: ShellContext, count: number, minimal = false): string {
  const compactContext = minimal
    ? {
        cwd: context.cwd,
        platform: context.platform,
        shell: context.shell,
        project: {
          types: context.project.types
        }
      }
    : {
        cwd: context.cwd,
        platform: context.platform,
        shell: context.shell,
        history: context.history.slice(-PROMPT_HISTORY_LIMIT),
        project: {
          types: context.project.types,
          files: context.project.files.slice(0, PROMPT_FILE_LIMIT),
          packageScripts: context.project.packageScripts?.slice(0, PROMPT_SCRIPT_LIMIT),
          git: context.project.git
            ? {
                branch: context.project.git.branch,
                status: context.project.git.status?.split("\n").slice(0, PROMPT_GIT_STATUS_LIMIT).join("\n")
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
  });
}

export function buildExplainPrompt(command: string, context: ShellContext): string {
  return JSON.stringify({
    task: "解释 Shell 命令",
    command,
    context,
    output: "请用简体中文解释命令作用、关键参数和风险。"
  }, null, 2);
}

export function extractAssistantContent(data: ChatResponse): string {
  const choice = data.choices?.[0];
  const message = choice?.message;
  const content = message?.content;
  if (typeof content === "string" && content.trim()) {
    return content;
  }
  if (Array.isArray(content)) {
    const text = content
      .map((part) => typeof part.text === "string" ? part.text : "")
      .filter(Boolean)
      .join("");
    if (text.trim()) return text;
  }
  if (typeof choice?.text === "string" && choice.text.trim()) {
    return choice.text;
  }
  if (typeof message?.reasoning_content === "string" && message.reasoning_content.trim()) {
    const jsonArray = message.reasoning_content.match(/\[[\s\S]*\]/)?.[0];
    return jsonArray ?? message.reasoning_content;
  }
  const choiceKeys = choice ? Object.keys(choice).join(", ") : "无 choices[0]";
  const messageKeys = message ? Object.keys(message).join(", ") : "无 message";
  throw new Error(`模型响应缺少可用文本内容。choice keys: ${choiceKeys}; message keys: ${messageKeys}`);
}

function extractCandidateContent(data: ChatResponse): string {
  const choice = data.choices?.[0];
  const message = choice?.message;
  const content = message?.content;
  const contentText = typeof content === "string"
    ? content
    : Array.isArray(content)
      ? content
        .map((part) => typeof part.text === "string" ? part.text : "")
        .filter(Boolean)
        .join("")
      : "";
  const reasoningText = typeof message?.reasoning_content === "string" ? message.reasoning_content : "";
  const textChoice = typeof choice?.text === "string" ? choice.text : "";
  const attempts = [contentText, textChoice, reasoningText].filter((value) => value.trim());

  for (const attempt of attempts) {
    try {
      parseCandidates(attempt);
      return attempt;
    } catch {
      continue;
    }
  }

  return extractAssistantContent(data);
}

function needsFinalOnlyRetry(data: ChatResponse, responseMode: ChatOptions["responseMode"]): boolean {
  if (responseMode !== "candidate") return false;
  const choice = data.choices?.[0];
  const content = choice?.message?.content;
  const hasTextContent = typeof content === "string"
    ? Boolean(content.trim())
    : Array.isArray(content) && content.some((part) => typeof part.text === "string" && part.text.trim());
  const hasReasoning = Boolean(choice?.message?.reasoning_content?.trim());
  return !hasTextContent && hasReasoning && choice?.finish_reason === "length";
}

function buildMessages(model: ModelConfig, userContent: string, finalOnly = false) {
  const messages: Array<{ role: "system" | "user"; content: string }> = [
    { role: "system", content: providerSystemPrompt(model.provider, finalOnly) },
    { role: "user", content: userContent }
  ];
  if (finalOnly) {
    messages.push({
      role: "user",
      content: "不要输出思考过程、推理步骤或解释。请直接输出最终结果；如果当前任务是生成命令候选，只返回 JSON 数组。"
    });
  }
  return messages;
}

async function performChatRequest(
  model: ModelConfig,
  requestUrl: string,
  headers: Record<string, string>,
  timeoutMs: number,
  userContent: string,
  trace: ChatOptions | undefined,
  finalOnly = false
): Promise<ChatResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const candidateCount = model.candidateCount || 5;
    const requestBody = {
      model: model.model,
      messages: buildMessages(model, userContent, finalOnly),
      enable_thinking: false,
      temperature: finalOnly ? 0 : 0.2,
      max_tokens: Math.min(700, Math.max(260, candidateCount * 140))
    };
    traceLog(trace, finalOnly ? "request(retry)" : "request", {
      url: requestUrl,
      timeoutMs,
      model: model.model,
      headers,
      body: requestBody
    });
    const res = await fetch(requestUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
      signal: controller.signal
    });
    const rawText = await res.text();
    traceLog(trace, finalOnly ? "response(retry)" : "response", {
      status: res.status,
      ok: res.ok,
      body: rawText
    });
    if (!res.ok) {
      throw new Error(`模型请求失败：HTTP ${res.status} ${rawText}`);
    }
    return JSON.parse(rawText) as ChatResponse;
  } finally {
    clearTimeout(timeout);
  }
}

export async function chat(model: ModelConfig, userContent: string, options?: ChatOptions): Promise<string> {
  if (process.env.Q_MOCK_RESPONSE) {
    traceLog(options, "request", {
      url: isCliProvider(model.provider) ? model.provider : endpoint(model.baseUrl!),
      timeoutMs: model.timeoutMs || 30000,
      model: model.model,
      mocked: true,
      body: {
        messages: buildMessages(model, userContent)
      }
    });
    traceLog(options, "response", {
      status: 200,
      ok: true,
      mocked: true,
      body: process.env.Q_MOCK_RESPONSE
    });
    return process.env.Q_MOCK_RESPONSE;
  }

  const errors = validateModel(model);
  if (errors.length) {
    throw new Error(errors.join("\n"));
  }

  if (isCliProvider(model.provider)) {
    return runCliProvider(model, userContent, options?.responseMode ?? "text", options);
  }

  const requestUrl = endpoint(model.baseUrl!);
  const timeoutMs = model.timeoutMs || 30000;
  const apiKey = resolveApiKey(model);
  const headers: Record<string, string> = {
    "content-type": "application/json"
  };
  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }
  const retryUserContent = options?.retryUserContent;
  try {
    let data = await performChatRequest(model, requestUrl, headers, timeoutMs, userContent, options, false);
    if (needsFinalOnlyRetry(data, options?.responseMode)) {
      traceLog(options, "retry", {
        reason: "模型只返回 reasoning_content 且未产出最终结果，自动重试一次。"
      });
      data = await performChatRequest(model, requestUrl, headers, timeoutMs, userContent, options, true);
    }
    return options?.responseMode === "candidate" ? extractCandidateContent(data) : extractAssistantContent(data);
  } catch (error) {
    if (error instanceof Error && (error.name === "AbortError" || error.message === "This operation was aborted")) {
      if (options?.responseMode === "candidate" && retryUserContent && retryUserContent !== userContent) {
        traceLog(options, "retry", {
          reason: "首次请求超时，自动切换为精简上下文重试一次。"
        });
        const data = await performChatRequest(model, requestUrl, headers, timeoutMs, retryUserContent, options, false);
        return extractCandidateContent(data);
      }
      throw new Error(`模型请求超时：${timeoutMs}ms 内没有收到响应。\n请求地址：${requestUrl}\n可以执行 q --model 编辑该模型，把超时时间调大，例如 30000 或 60000。`);
    }
    throw error;
  }
}

export function parseCandidates(content: string): Candidate[] {
  const trimmed = content.trim();
  const jsonText = trimmed.startsWith("[")
    ? trimmed
    : trimmed.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1]
      ?? trimmed.match(/\[[\s\S]*\]/)?.[0]
      ?? trimmed.match(/\{[\s\S]*\}/)?.[0];
  if (!jsonText) {
    const reasoningCandidates = parseReasoningCandidates(trimmed);
    if (reasoningCandidates.length) {
      return reasoningCandidates;
    }
    throw new Error("模型未返回可解析的 JSON 候选结果。");
  }
  let parsed: Candidate[] | CandidateEnvelope;
  try {
    parsed = JSON.parse(jsonText) as Candidate[] | CandidateEnvelope;
  } catch (error) {
    const reasoningCandidates = parseReasoningCandidates(trimmed);
    if (reasoningCandidates.length) {
      return reasoningCandidates;
    }
    throw error;
  }
  const source = Array.isArray(parsed)
    ? parsed
    : parsed.candidates
      ?? parsed.commands
      ?? parsed.items
      ?? parsed.data
      ?? parsed.result;
  if (!Array.isArray(source)) {
    throw new Error("模型返回内容不是候选数组。");
  }
  const candidates = source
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

export function limitCandidates(candidates: Candidate[], limit: number): Candidate[] {
  if (!Number.isFinite(limit) || limit <= 0) return candidates;
  const result: Candidate[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const key = candidate.command.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(candidate);
    if (result.length >= limit) break;
  }
  return result;
}
