import test from "node:test";
import assert from "node:assert/strict";
import { chat, parseCandidates } from "./ai.js";

test("解析 JSON 候选数组", () => {
  const candidates = parseCandidates('[{"command":"ls","description":"列出文件","shell":"bash"}]');
  assert.equal(candidates[0]?.command, "ls");
  assert.equal(candidates[0]?.description, "列出文件");
});

test("解析 Markdown 代码块中的 JSON 候选数组", () => {
  const candidates = parseCandidates('```json\n[{"command":"pwd","description":"显示路径"}]\n```');
  assert.equal(candidates[0]?.command, "pwd");
});

test("模型请求超时时返回中文提示", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => {
      const error = new Error("This operation was aborted");
      error.name = "AbortError";
      reject(error);
    });
  });
  try {
    await assert.rejects(
      () => chat({
        name: "timeout",
        apiKey: "key",
        baseUrl: "https://example.com/v1",
        model: "demo",
        timeoutMs: 1,
        candidateCount: 1
      }, "hello"),
      /模型请求超时/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("缺少 API Key 时不发送 Authorization 请求头", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.Q_API_KEY;
  delete process.env.Q_API_KEY;
  let authorization: string | undefined;
  globalThis.fetch = async (_input, init) => {
    const headers = init?.headers as Record<string, string>;
    authorization = headers.authorization;
    return new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    const content = await chat({
      name: "local",
      baseUrl: "http://localhost:11434/v1",
      model: "llama3",
      timeoutMs: 100,
      candidateCount: 1
    }, "hello");
    assert.equal(content, "OK");
    assert.equal(authorization, undefined);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey) process.env.Q_API_KEY = originalKey;
  }
});
