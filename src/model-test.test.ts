import test from "node:test";
import assert from "node:assert/strict";
import { testModelConnection } from "./model-test.js";

test("连接测试成功", async () => {
  process.env.Q_MOCK_RESPONSE = "OK";
  const result = await testModelConnection({
    name: "mock",
    apiKey: "key",
    baseUrl: "https://api.example.com/v1",
    model: "mock",
    timeoutMs: 100,
    candidateCount: 1
  });
  delete process.env.Q_MOCK_RESPONSE;
  assert.equal(result.ok, true);
});

test("连接测试允许缺少 API Key", async () => {
  process.env.Q_MOCK_RESPONSE = "OK";
  const original = process.env.Q_API_KEY;
  delete process.env.Q_API_KEY;
  const result = await testModelConnection({
    name: "mock",
    baseUrl: "https://api.example.com/v1",
    model: "mock",
    timeoutMs: 100,
    candidateCount: 1
  });
  if (original) process.env.Q_API_KEY = original;
  delete process.env.Q_MOCK_RESPONSE;
  assert.equal(result.ok, true);
});

test("连接测试允许 choices 中缺少 message.content", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { role: "assistant" } }]
  }), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
  try {
    const result = await testModelConnection({
      name: "lm-studio",
      baseUrl: "http://192.168.8.248:1234/v1",
      model: "qwen/qwen3.6-35b-a3b",
      timeoutMs: 100,
      candidateCount: 1
    });
    assert.equal(result.ok, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
