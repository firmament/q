import test from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { chmod, mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { testModelConnection } from "./model-test.js";

test("连接测试成功", async () => {
  process.env.Q_MOCK_RESPONSE = "OK";
  const result = await testModelConnection({
    name: "mock",
    provider: "openai-http",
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
    provider: "openai-http",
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
      provider: "openai-http",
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

test("连接测试 trace 会打印请求和响应", async () => {
  const originalFetch = globalThis.fetch;
  const chunks: string[] = [];
  const output = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(String(chunk));
      callback();
    }
  });
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [] }), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
  try {
    const result = await testModelConnection({
      name: "trace",
      provider: "openai-http",
      baseUrl: "https://example.com/v1",
      model: "demo",
      apiKey: "ark-12345678",
      timeoutMs: 100,
      candidateCount: 1
    }, { enabled: true, output });
    assert.equal(result.ok, true);
    const text = chunks.join("");
    assert.match(text, /\[trace\] request/);
    assert.match(text, /\[trace\] response/);
    assert.doesNotMatch(text, /ark-12345678/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("CLI provider 连接测试成功", async () => {
  const dir = await mkdtemp(join(tmpdir(), "q-cli-test-"));
  const binDir = join(dir, "bin");
  await mkdir(binDir, { recursive: true });
  const script = join(binDir, "claude");
  await writeFile(script, "#!/bin/sh\nprintf '%s\n' '{\"type\":\"result\",\"text\":\"pong\"}'\n", "utf8");
  await chmod(script, 0o755);
  const originalPath = process.env.PATH;
  process.env.PATH = `${binDir}:${originalPath ?? ""}`;
  try {
    const result = await testModelConnection({
      name: "claude",
      provider: "claude-cli",
      timeoutMs: 1000,
      candidateCount: 1
    });
    assert.equal(result.ok, true);
  } finally {
    process.env.PATH = originalPath;
  }
});

test("CLI provider 连接测试失败时返回 stderr", async () => {
  const dir = await mkdtemp(join(tmpdir(), "q-cli-test-fail-"));
  const binDir = join(dir, "bin");
  await mkdir(binDir, { recursive: true });
  const script = join(binDir, "gemini");
  await writeFile(script, "#!/bin/sh\nprintf '%s\n' 'auth required' >&2\nexit 1\n", "utf8");
  await chmod(script, 0o755);
  const originalPath = process.env.PATH;
  process.env.PATH = `${binDir}:${originalPath ?? ""}`;
  try {
    const result = await testModelConnection({
      name: "gemini",
      provider: "gemini-cli",
      timeoutMs: 1000,
      candidateCount: 1
    });
    assert.equal(result.ok, false);
    assert.match(result.message, /auth required/);
  } finally {
    process.env.PATH = originalPath;
  }
});
