import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadConfig, saveConfig, validateModel } from "./config.js";

test("保存并读取模型配置", async () => {
  const dir = await mkdtemp(join(tmpdir(), "q-config-"));
  const path = join(dir, "config.json");
  await saveConfig({ defaultModel: "demo", models: [{ name: "demo", provider: "openai-http", apiKey: "k", baseUrl: "http://localhost/v1", model: "m", timeoutMs: 1000, candidateCount: 3 }] }, path);
  const config = await loadConfig(path);
  assert.equal(config.defaultModel, "demo");
  assert.equal(config.models[0]?.model, "m");
});

test("读取旧版配置时默认按 openai-http 兼容", async () => {
  const dir = await mkdtemp(join(tmpdir(), "q-config-legacy-"));
  const path = join(dir, "config.json");
  await saveConfig({ defaultModel: "legacy", models: [{ name: "legacy", apiKey: "k", baseUrl: "http://localhost/v1", model: "m", timeoutMs: 1000, candidateCount: 3 } as never] }, path);
  const config = await loadConfig(path);
  assert.equal(config.models[0]?.provider, "openai-http");
});

test("CLI provider 保存后能正确回读", async () => {
  const dir = await mkdtemp(join(tmpdir(), "q-config-cli-"));
  const path = join(dir, "config.json");
  await saveConfig({ defaultModel: "claude", models: [{ name: "claude", provider: "claude-cli", model: "sonnet", timeoutMs: 5000, candidateCount: 2 }] }, path);
  const config = await loadConfig(path);
  assert.equal(config.models[0]?.provider, "claude-cli");
  assert.equal(config.models[0]?.model, "sonnet");
});

test("校验模型配置完整性", () => {
  const errors = validateModel(undefined);
  assert.ok(errors[0]?.includes("q --model"));
});

test("API Key 不是必填项", () => {
  const errors = validateModel({
    name: "local",
    provider: "openai-http",
    baseUrl: "http://localhost:11434/v1",
    model: "llama3",
    timeoutMs: 30000,
    candidateCount: 3
  });
  assert.deepEqual(errors, []);
});

test("CLI provider 不要求 Base URL 和 API Key", () => {
  const errors = validateModel({
    name: "codex",
    provider: "codex-cli",
    timeoutMs: 30000,
    candidateCount: 3
  });
  assert.deepEqual(errors, []);
});
