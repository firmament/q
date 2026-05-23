#!/usr/bin/env node
import { stderr, stdout } from "node:process";
import { chat, buildCommandPrompt, buildExplainPrompt, limitCandidates, parseCandidates } from "./ai.js";
import { loadConfig, resolveDefaultModel, validateModel } from "./config.js";
import { collectShellContext } from "./context.js";
import { loadHistory, recordHistory } from "./history.js";
import { initScript, supportedShells } from "./init.js";
import { modelMenu } from "./model-menu.js";
import { confirmHighRisk, pickCandidate } from "./picker.js";
import { reviewCandidate } from "./risk.js";
import type { ReviewedCandidate } from "./types.js";
import type { ChatOptions } from "./ai.js";

function usage(): string {
  return `q AI Shell 命令助手

用法：
  q                         打印帮助
  q "提示词"                 生成候选命令
  q --trace "提示词"         生成候选命令并打印请求/响应报文
  q --print-command "提示词"  只输出最终选择命令，供 shell 集成使用
  q init <shell>              输出 shell 集成脚本：${supportedShells().join(", ")}
  q --model                   交互式配置 HTTP / CLI provider
  q --trace --model           交互式配置 HTTP / CLI provider，并在测试连接时打印报文
  q explain "命令"            解释命令
  q --trace explain "命令"    解释命令并打印请求/响应报文
  q history                   查看并复用历史命令
`;
}

function fail(message: string, code = 1): never {
  stderr.write(`${message}\n`);
  process.exit(code);
}

async function requireModel() {
  const config = await loadConfig();
  const model = resolveDefaultModel(config);
  const errors = validateModel(model);
  if (errors.length || !model) {
    fail(errors.join("\n"));
  }
  return model;
}

function parseGlobalFlags(args: string[]): { args: string[]; trace: ChatOptions } {
  const traceEnabled = args.includes("--trace");
  return {
    args: args.filter((arg) => arg !== "--trace"),
    trace: { enabled: traceEnabled }
  };
}

async function generate(prompt: string, trace?: ChatOptions): Promise<{ candidates: ReviewedCandidate[]; cwd: string }> {
  const model = await requireModel();
  const context = await collectShellContext();
  const content = await chat(model, buildCommandPrompt(prompt, context, model.candidateCount || 5), {
    ...trace,
    responseMode: "candidate",
    retryUserContent: buildCommandPrompt(prompt, context, Math.min(model.candidateCount || 5, 3), true)
  });
  try {
    return { candidates: limitCandidates(parseCandidates(content), model.candidateCount || 5).map(reviewCandidate), cwd: context.cwd };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${message}\n当前默认模型：${model.name}（${model.model}）\n可以执行 q --model 把默认模型切到更稳定遵守 JSON 输出的配置后重试。`);
  }
}

async function chooseAndOutput(prompt: string, trace?: ChatOptions): Promise<void> {
  const { candidates, cwd } = await generate(prompt, trace);
  const selected = await pickCandidate(candidates, {
    title: "命令候选",
    prompt,
    cwd,
    clearOnSuccess: !trace?.enabled
  });
  if (!selected) process.exit(130);
  if (!(await confirmHighRisk(selected))) process.exit(130);
  await recordHistory({
    prompt,
    command: selected.command,
    description: selected.description,
    riskLevel: selected.riskLevel,
    createdAt: new Date().toISOString()
  });
  stdout.write(`${selected.command}\n`);
}

async function explain(command: string, trace?: ChatOptions): Promise<void> {
  const model = await requireModel();
  const context = await collectShellContext();
  const content = await chat(model, buildExplainPrompt(command, context), {
    ...trace,
    responseMode: "text"
  });
  stdout.write(`${content.trim()}\n`);
}

async function showHistory(): Promise<void> {
  const entries = await loadHistory();
  if (!entries.length) {
    stderr.write("暂无历史命令。\n");
    return;
  }
  const candidates: ReviewedCandidate[] = entries.slice(0, 30).map((entry) => ({
    command: entry.command,
    description: `${entry.description}（${entry.createdAt}）`,
    riskLevel: entry.riskLevel,
    riskReason: "来自本地历史记录。"
  }));
  const selected = await pickCandidate(candidates, { title: "历史命令" });
  if (!selected) process.exit(130);
  if (!(await confirmHighRisk(selected))) process.exit(130);
  stdout.write(`${selected.command}\n`);
}

async function main(): Promise<void> {
  const parsed = parseGlobalFlags(process.argv.slice(2));
  const args = parsed.args;
  const trace = parsed.trace;
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    stdout.write(usage());
    return;
  }

  const [command, ...rest] = args;
  if (command === "--model") {
    await modelMenu(trace);
    return;
  }
  if (command === "init") {
    const shell = rest[0];
    if (!shell) fail(`请指定 Shell：${supportedShells().join(", ")}`);
    stdout.write(initScript(shell));
    return;
  }
  if (command === "explain") {
    const target = rest.join(" ").trim();
    if (!target) fail("请提供要解释的命令。");
    await explain(target, trace);
    return;
  }
  if (command === "history") {
    await showHistory();
    return;
  }
  if (command === "--print-command") {
    const prompt = rest.join(" ").trim();
    if (!prompt) fail("请提供提示词。");
    await chooseAndOutput(prompt, trace);
    return;
  }

  const prompt = args.join(" ").trim();
  if (!prompt) fail("请提供提示词。");
  await chooseAndOutput(prompt, trace);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  fail(message);
});
