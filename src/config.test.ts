import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadConfig, saveConfig, validateModel } from "./config.js";

test("保存并读取模型配置", async () => {
  const dir = await mkdtemp(join(tmpdir(), "q-config-"));
  const path = join(dir, "config.json");
  await saveConfig({ defaultModel: "demo", models: [{ name: "demo", apiKey: "k", baseUrl: "http://localhost/v1", model: "m", timeoutMs: 1000, candidateCount: 3 }] }, path);
  const config = await loadConfig(path);
  assert.equal(config.defaultModel, "demo");
  assert.equal(config.models[0]?.model, "m");
});

test("校验模型配置完整性", () => {
  const errors = validateModel(undefined);
  assert.ok(errors[0]?.includes("q --model"));
});

test("API Key 不是必填项", () => {
  const errors = validateModel({
    name: "local",
    baseUrl: "http://localhost:11434/v1",
    model: "llama3",
    timeoutMs: 30000,
    candidateCount: 3
  });
  assert.deepEqual(errors, []);
});
