import test from "node:test";
import assert from "node:assert/strict";
import { renderModelHome, __modelMenuTest } from "./model-menu.js";
import type { AppConfig } from "./types.js";

const config: AppConfig = {
  defaultModel: "demo",
  models: [{
    name: "demo",
    provider: "openai-http",
    apiKey: "sk-1234567890",
    baseUrl: "https://api.example.com/v1",
    model: "demo-model",
    timeoutMs: 15000,
    candidateCount: 3
  }]
};

test("渲染模型配置首页", () => {
  const output = renderModelHome(config);
  assert.match(output, /Model configuration/);
  assert.doesNotMatch(output, /默认  模型/);
  assert.doesNotMatch(output, /默认 demo/);
  assert.match(output, /\[x\] 1\. demo/);
  assert.match(output, /密钥 已配置/);
  assert.match(output, /Provider OpenAI-compatible API/);
  assert.match(output, /a 新增/);
});

test("模型状态校验", () => {
  assert.equal(__modelMenuTest.modelStatus(config.models[0]!), "可用");
  const original = process.env.Q_API_KEY;
  process.env.Q_API_KEY = "env-key";
  assert.equal(__modelMenuTest.modelStatus({ ...config.models[0]!, apiKey: undefined }), "可用");
  delete process.env.Q_API_KEY;
  assert.equal(__modelMenuTest.modelStatus({ ...config.models[0]!, apiKey: undefined }), "可用");
  if (original) process.env.Q_API_KEY = original;
});

test("模型项详情显示候选数量", () => {
  const items = __modelMenuTest.modelItems(config, new Map());
  assert.match(items[0]?.detail ?? "", /候选 3/);
});

test("CLI provider 条目显示命令来源", () => {
  const cliConfig: AppConfig = {
    defaultModel: "claude",
    models: [{
      name: "claude",
      provider: "claude-cli",
      model: "sonnet",
      timeoutMs: 15000,
      candidateCount: 3
    }]
  };
  const items = __modelMenuTest.modelItems(cliConfig, new Map());
  assert.match(items[0]?.description ?? "", /Claude Code CLI/);
  assert.match(items[0]?.description ?? "", /来源 claude/);
  assert.doesNotMatch(items[0]?.description ?? "", /api\.example/);
});
