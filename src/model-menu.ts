import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output, stderr } from "node:process";
import { loadConfig, resolveApiKey, saveConfig, upsertModel, validateModel } from "./config.js";
import { PROVIDER_OPTIONS, isCliProvider, providerLabel, providerLocationLabel } from "./model-provider.js";
import { testModelConnection } from "./model-test.js";
import { confirmPrompt, isInteractiveTerminal, maskSecret, readForm, renderListScreen, selectList } from "./ui.js";
import type { AppConfig, ModelConfig } from "./types.js";
import type { HelpItem, ListItem } from "./ui.js";
import type { TraceOptions } from "./trace.js";

const MODEL_HELP: HelpItem[] = [
  { key: "↑↓", label: "选择" },
  { key: "Enter", label: "设为默认" },
  { key: "a", label: "新增" },
  { key: "e", label: "编辑" },
  { key: "d", label: "删除" },
  { key: "t", label: "测试" },
  { key: "Esc/q", label: "退出" }
];

function numberOrDefault(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function modelStatus(model: ModelConfig): string {
  const errors = validateModel(model);
  return errors.length ? "不完整" : "可用";
}

function apiKeyStatus(model: ModelConfig): string {
  if (isCliProvider(model.provider)) return "由本机 CLI 登录态管理";
  if (process.env.Q_API_KEY) return "来自环境变量 Q_API_KEY";
  return model.apiKey ? `已配置 ${maskSecret(model.apiKey)}` : "未配置（可选）";
}

function shortUrl(value: string): string {
  return value.replace(/^https?:\/\//, "");
}

function modelLocation(model: ModelConfig): string {
  return isCliProvider(model.provider)
    ? providerLocationLabel(model)
    : shortUrl(providerLocationLabel(model));
}

function modelItems(config: AppConfig, testMessages: Map<string, string>): ListItem<ModelConfig>[] {
  return config.models.map((model) => {
    const isDefault = model.name === config.defaultModel;
    const status = testMessages.get(model.name) ?? modelStatus(model);
    return {
      prefix: isDefault ? "[x]" : "[ ]",
      label: model.name,
      description: `Provider ${providerLabel(model.provider)}\n  模型 ${model.model || "使用 CLI 默认模型"}\n  状态 ${status}\n  来源 ${modelLocation(model)}\n  密钥 ${apiKeyStatus(model)}`,
      detail: `超时 ${model.timeoutMs}ms  候选 ${model.candidateCount}`,
      value: model
    };
  });
}

export function renderModelHome(config: AppConfig, testMessages = new Map<string, string>()): string {
  return renderListScreen({
    title: "Model configuration",
    subtitle: "管理 HTTP 与本机 CLI 模型 provider",
    bodyLines: [
      "在这里新增、编辑、切换和测试 q 使用的模型配置。",
      "HTTP provider 支持 API Key / Base URL；CLI provider 依赖本机已安装并登录。"
    ],
    sectionTitle: "",
    statusLines: [
      `数量 ${config.models.length}`
    ],
    items: modelItems(config, testMessages),
    help: MODEL_HELP
  });
}

async function modelForm(existing?: ModelConfig): Promise<ModelConfig | undefined> {
  const provider = await selectProvider(existing?.provider);
  if (!provider) return undefined;
  const fields = await readForm(isCliProvider(provider)
    ? [
        { name: "name", label: "配置名称", required: true, defaultValue: existing?.name },
        { name: "model", label: "子模型名（可留空，使用 CLI 默认模型）", defaultValue: existing?.model },
        { name: "timeoutMs", label: "超时时间毫秒", defaultValue: String(existing?.timeoutMs ?? 30000), validate: positiveNumber("超时时间必须是正数。") },
        { name: "candidateCount", label: "默认候选数量", defaultValue: String(existing?.candidateCount ?? 3), validate: positiveNumber("候选数量必须是正数。") }
      ]
    : [
        { name: "name", label: "配置名称", required: true, defaultValue: existing?.name },
        { name: "apiKey", label: "API Key（可留空，使用 Q_API_KEY）", secret: true, defaultValue: existing?.apiKey },
        { name: "baseUrl", label: "Base URL（例如 https://api.openai.com/v1）", required: true, defaultValue: existing?.baseUrl },
        { name: "model", label: "模型名", required: true, defaultValue: existing?.model },
        { name: "timeoutMs", label: "超时时间毫秒", defaultValue: String(existing?.timeoutMs ?? 30000), validate: positiveNumber("超时时间必须是正数。") },
        { name: "candidateCount", label: "默认候选数量", defaultValue: String(existing?.candidateCount ?? 3), validate: positiveNumber("候选数量必须是正数。") }
      ]);
  if (!fields) return undefined;
  return {
    name: fields.name,
    provider,
    apiKey: fields.apiKey || undefined,
    baseUrl: fields.baseUrl || undefined,
    model: fields.model || undefined,
    timeoutMs: numberOrDefault(fields.timeoutMs, 30000),
    candidateCount: numberOrDefault(fields.candidateCount, 3)
  };
}

async function selectProvider(existing?: ModelConfig["provider"]): Promise<ModelConfig["provider"] | undefined> {
  if (!isInteractiveTerminal(input, output)) {
    const rl = createInterface({ input, output });
    try {
      output.write(`可选 provider：${PROVIDER_OPTIONS.map((item) => item.provider).join(", ")}\n`);
      const answer = (await rl.question(`provider${existing ? ` [${existing}]` : ""}：`)).trim();
      const selected = PROVIDER_OPTIONS.find((item) => item.provider === answer || item.label === answer)?.provider;
      return selected ?? existing ?? "openai-http";
    } finally {
      rl.close();
    }
  }
  const selected = await selectList({
    title: "Select provider",
    subtitle: "选择模型调用方式",
    bodyLines: [
      "HTTP provider 适合兼容 OpenAI API 的服务。",
      "CLI provider 会调用本机已安装的 claude / codex / gemini。"
    ],
    items: PROVIDER_OPTIONS.map((item) => ({
      label: item.label,
      description: item.summary,
      prefix: item.provider === existing ? "[x]" : "[ ]",
      value: item.provider
    })),
    help: [
      { key: "↑↓", label: "选择" },
      { key: "Enter", label: "确认" },
      { key: "Esc/q", label: "取消" }
    ]
  });
  return selected.cancelled ? undefined : selected.value;
}

function positiveNumber(message: string): (value: string) => string | undefined {
  return (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? undefined : message;
  };
}

async function legacyTextMenu(): Promise<void> {
  let config = await loadConfig();
  const rl = createInterface({ input, output });
  try {
    while (true) {
      output.write("\n模型配置：1 新增/更新  2 查看  3 切换默认  4 删除  0 退出\n");
      const choice = (await rl.question("请选择：")).trim();
      if (choice === "0") break;
      if (choice === "1") {
        output.write(`可选 provider：${PROVIDER_OPTIONS.map((item) => item.provider).join(", ")}\n`);
        const providerInput = (await rl.question("provider（默认 openai-http）：")).trim();
        const provider = PROVIDER_OPTIONS.find((item) => item.provider === providerInput || item.label === providerInput)?.provider ?? "openai-http";
        const name = (await rl.question("配置名称：")).trim();
        const timeout = await rl.question("超时时间毫秒（默认 30000）：");
        const count = await rl.question("默认候选数量（默认 3）：");
        let apiKey = "";
        let baseUrl = "";
        let model = "";
        if (isCliProvider(provider)) {
          model = (await rl.question("子模型名（可留空，使用 CLI 默认模型）：")).trim();
        } else {
          apiKey = (await rl.question("API Key（可留空，使用 Q_API_KEY）：")).trim();
          baseUrl = (await rl.question("Base URL：")).trim();
          model = (await rl.question("模型名：")).trim();
        }
        if (!name || (!isCliProvider(provider) && (!baseUrl || !model))) throw new Error("配置名称、Base URL 和模型名不能为空。");
        config = upsertModel(config, {
          name,
          provider,
          apiKey: apiKey || undefined,
          baseUrl: baseUrl || undefined,
          model: model || undefined,
          timeoutMs: numberOrDefault(timeout, 30000),
          candidateCount: numberOrDefault(count, 3)
        });
        config.defaultModel = name;
      } else if (choice === "2") {
        output.write(renderModelHome(config));
      } else if (choice === "3") {
        const name = (await rl.question("输入要设为默认的配置名称：")).trim();
        if (!config.models.some((model) => model.name === name)) throw new Error(`未找到模型配置：${name}`);
        config.defaultModel = name;
      } else if (choice === "4") {
        const name = (await rl.question("输入要删除的配置名称：")).trim();
        const models = config.models.filter((model) => model.name !== name);
        config = { models, defaultModel: config.defaultModel === name ? models[0]?.name : config.defaultModel };
      } else {
        output.write("未知选项。\n");
      }
      await saveConfig(config);
      output.write("已保存。\n");
    }
  } finally {
    rl.close();
  }
}

export async function modelMenu(trace?: TraceOptions): Promise<void> {
  if (!isInteractiveTerminal(input, output)) {
    await legacyTextMenu();
    return;
  }

  let config = await loadConfig();
  const testMessages = new Map<string, string>();
  while (true) {
    const selected = await selectList<ModelConfig>({
      title: "Model configuration",
      subtitle: "管理 HTTP 与本机 CLI 模型 provider",
      bodyLines: [
        "在这里新增、编辑、切换和测试 q 使用的模型配置。",
        "HTTP provider 支持 API Key / Base URL；CLI provider 依赖本机已安装并登录。"
      ],
      sectionTitle: "",
      statusLines: [
        `数量 ${config.models.length}`
      ],
      items: modelItems(config, testMessages),
      help: MODEL_HELP
    });

    if (selected.cancelled || selected.shortcut === "q") {
      output.write("\n");
      break;
    }
    const shortcut = selected.shortcut ?? "enter";
    const current = selected.value;

    if (shortcut === "a") {
      const model = await modelForm();
      if (model) {
        config = upsertModel(config, model);
        config.defaultModel = model.name;
        await saveConfig(config);
      }
    } else if (shortcut === "e" && current) {
      const model = await modelForm(current);
      if (model) {
        config = upsertModel({ ...config, models: config.models.filter((item) => item.name !== current.name) }, model);
        if (config.defaultModel === current.name) config.defaultModel = model.name;
        await saveConfig(config);
      }
    } else if ((shortcut === "d") && current) {
      if (await confirmPrompt(`确认删除模型配置 ${current.name}？`, false)) {
        const models = config.models.filter((model) => model.name !== current.name);
        config = { models, defaultModel: config.defaultModel === current.name ? models[0]?.name : config.defaultModel };
        await saveConfig(config);
      }
    } else if ((shortcut === "u" || shortcut === "enter") && current) {
      config.defaultModel = current.name;
      await saveConfig(config);
    } else if (shortcut === "t" && current) {
      testMessages.set(current.name, "测试中...");
      const result = await testModelConnection(current, trace);
      testMessages.set(current.name, result.ok ? "测试成功" : `测试失败：${result.message}`);
    } else if (!current && shortcut !== "a") {
      stderr.write("暂无模型配置，请按 a 新增。\n");
    }
  }
}

export const __modelMenuTest = {
  modelStatus,
  apiKeyStatus,
  modelItems
};
