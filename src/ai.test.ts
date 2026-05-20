import test from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { buildCommandPrompt, chat, extractAssistantContent, parseCandidates } from "./ai.js";

test("解析 JSON 候选数组", () => {
  const candidates = parseCandidates('[{"command":"ls","description":"列出文件","shell":"bash"}]');
  assert.equal(candidates[0]?.command, "ls");
  assert.equal(candidates[0]?.description, "列出文件");
});

test("解析 Markdown 代码块中的 JSON 候选数组", () => {
  const candidates = parseCandidates('```json\n[{"command":"pwd","description":"显示路径"}]\n```');
  assert.equal(candidates[0]?.command, "pwd");
});

test("解析对象包裹的候选数组", () => {
  const candidates = parseCandidates('{"candidates":[{"command":"ls /","description":"查看根目录"}]}');
  assert.equal(candidates[0]?.command, "ls /");
});

test("在 reasoning 草稿中提取候选命令", () => {
  const candidates = parseCandidates(`
Candidate 1: \`ls -la\`
- description: 列出当前目录所有文件及隐藏文件详情
- shell: zsh
- riskLevel: low
- riskReason: 仅读取目录信息，无修改操作

Candidate 2: \`find . -maxdepth 1 -type d\`
- description: 仅列出当前目录下的子目录
- shell: zsh
- riskLevel: low
- riskReason: 仅遍历当前目录结构
`);
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0]?.command, "ls -la");
  assert.equal(candidates[1]?.description, "仅列出当前目录下的子目录");
});

test("在编号列表草稿中提取候选命令", () => {
  const candidates = parseCandidates(`
1. \`ls\` - 基础列出当前目录
2. \`ls -la\` - 列出隐藏文件和详情
3. \`ls -lh\`
`);
  assert.equal(candidates.length, 3);
  assert.equal(candidates[0]?.command, "ls");
  assert.equal(candidates[0]?.description, "基础列出当前目录");
  assert.equal(candidates[2]?.command, "ls -lh");
});

test("在无反引号的编号命令草稿中提取候选命令", () => {
  const candidates = parseCandidates(`
1. sudo launchctl unload /Library/LaunchDaemons/com.zerotier.one.plist
2. brew services stop zerotier-one
3. sudo pkill -f "ZeroTier One"
`);
  assert.equal(candidates.length, 3);
  assert.equal(candidates[0]?.command, "sudo launchctl unload /Library/LaunchDaemons/com.zerotier.one.plist");
  assert.equal(candidates[1]?.command, "brew services stop zerotier-one");
  assert.equal(candidates[2]?.description, "模型给出了候选命令草稿。");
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

test("兼容 content 数组响应", () => {
  const content = extractAssistantContent({
    choices: [{ message: { content: [{ type: "text", text: "OK" }] } }]
  });
  assert.equal(content, "OK");
});

test("兼容 choices text 响应", () => {
  const content = extractAssistantContent({
    choices: [{ text: "OK" }]
  });
  assert.equal(content, "OK");
});

test("兼容 reasoning_content 中的 JSON 数组", () => {
  const content = extractAssistantContent({
    choices: [{ message: { reasoning_content: "思考过程 [{\"command\":\"ls\"}]" } }]
  });
  assert.equal(content, '[{"command":"ls"}]');
});

test("命令提示词会压缩上下文体积", () => {
  const prompt = buildCommandPrompt("停止运行 zerotier 服务", {
    cwd: "/tmp/demo",
    platform: "darwin",
    shell: "zsh",
    history: Array.from({ length: 10 }, (_, index) => `cmd-${index + 1}`),
    project: {
      types: ["node", "git"],
      files: Array.from({ length: 30 }, (_, index) => `file-${index + 1}`),
      packageScripts: Array.from({ length: 12 }, (_, index) => `script-${index + 1}`),
      git: {
        branch: "main",
        status: "M a\nM b\nM c\nM d\nM e"
      }
    }
  }, 5);

  const payload = JSON.parse(prompt) as { context: { history: string[]; project: { files: string[]; packageScripts?: string[]; git?: { status?: string } } } };
  assert.equal(prompt.includes("\n  "), false);
  assert.equal(payload.context.history.length, 6);
  assert.equal(payload.context.project.files.length, 16);
  assert.equal(payload.context.project.packageScripts?.length, 8);
  assert.equal(payload.context.project.git?.status, "M a\nM b\nM c\nM d");
});

test("极简命令提示词只保留必要上下文", () => {
  const prompt = buildCommandPrompt("停止运行 zerotier 服务", {
    cwd: "/tmp/demo",
    platform: "darwin",
    shell: "zsh",
    history: ["a", "b", "c"],
    project: {
      types: ["node", "git"],
      files: ["package.json", "src/"],
      packageScripts: ["build"],
      git: {
        branch: "main",
        status: "M a"
      }
    }
  }, 3, true);
  const payload = JSON.parse(prompt) as { candidateCount: number; context: Record<string, unknown> & { project: Record<string, unknown> } };
  assert.equal(payload.candidateCount, 3);
  assert.equal("history" in payload.context, false);
  assert.deepEqual(payload.context.project, { types: ["node", "git"] });
});

test("候选命令请求会降低默认输出 token 预算", async () => {
  const originalFetch = globalThis.fetch;
  let maxTokens = 0;
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { max_tokens: number };
    maxTokens = body.max_tokens;
    return new Response(JSON.stringify({ choices: [{ message: { content: "[]" } }] }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    await chat({
      name: "local",
      apiKey: "key",
      baseUrl: "https://example.com/v1",
      model: "demo",
      timeoutMs: 100,
      candidateCount: 5
    }, "hello");
    assert.equal(maxTokens, 700);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("trace 模式会打印脱敏后的请求与响应报文", async () => {
  const originalFetch = globalThis.fetch;
  const chunks: string[] = [];
  const output = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(String(chunk));
      callback();
    }
  });
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: "[{\"command\":\"pwd\",\"description\":\"显示路径\"}]" } }]
  }), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
  try {
    await chat({
      name: "trace",
      apiKey: "secret-12345678",
      baseUrl: "https://example.com/v1",
      model: "demo",
      timeoutMs: 100,
      candidateCount: 1
    }, "hello", { enabled: true, output });
    const text = chunks.join("");
    assert.match(text, /\[trace\] request/);
    assert.match(text, /\[trace\] response/);
    assert.match(text, /Bea\*\*\*5678/);
    assert.doesNotMatch(text, /secret-12345678/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("候选命令在只有 reasoning_content 时会自动重试一次", async () => {
  const originalFetch = globalThis.fetch;
  let callCount = 0;
  globalThis.fetch = async () => {
    callCount += 1;
    if (callCount === 1) {
      return new Response(JSON.stringify({
        choices: [{
          finish_reason: "length",
          message: {
            content: "",
            reasoning_content: "只给思考，不给结果"
          }
        }]
      }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    return new Response(JSON.stringify({
      choices: [{
        finish_reason: "stop",
        message: {
          content: "[{\"command\":\"ls\",\"description\":\"列出目录\"}]"
        }
      }]
    }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    const content = await chat({
      name: "retry",
      apiKey: "key",
      baseUrl: "https://example.com/v1",
      model: "demo",
      timeoutMs: 100,
      candidateCount: 1
    }, "hello", { responseMode: "candidate" });
    assert.equal(content, "[{\"command\":\"ls\",\"description\":\"列出目录\"}]");
    assert.equal(callCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("候选命令遇到半截 JSON 时会回退到 reasoning 草稿恢复", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{
      finish_reason: "length",
      message: {
        content: "[\n  {\n    \"command\": \"sudo launchctl unload",
        reasoning_content: `
1. sudo launchctl unload /Library/LaunchDaemons/com.zerotier.one.plist
2. brew services stop zerotier-one
3. sudo pkill -f "ZeroTier One"
`
      }
    }]
  }), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
  try {
    const content = await chat({
      name: "reasoning-fallback",
      apiKey: "key",
      baseUrl: "https://example.com/v1",
      model: "demo",
      timeoutMs: 100,
      candidateCount: 3
    }, "hello", { responseMode: "candidate" });
    const candidates = parseCandidates(content);
    assert.equal(candidates.length, 3);
    assert.equal(candidates[0]?.command, "sudo launchctl unload /Library/LaunchDaemons/com.zerotier.one.plist");
    assert.equal(candidates[2]?.command, "sudo pkill -f \"ZeroTier One\"");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("候选命令首次超时后会用精简上下文重试", async () => {
  const originalFetch = globalThis.fetch;
  let callCount = 0;
  let secondBody = "";
  globalThis.fetch = async (_input, init) => {
    callCount += 1;
    if (callCount === 1) {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const error = new Error("This operation was aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    }
    secondBody = String(init?.body ?? "");
    return new Response(JSON.stringify({
      choices: [{
        finish_reason: "stop",
        message: {
          content: "[{\"command\":\"launchctl bootout system /Library/LaunchDaemons/com.zerotier.one.plist\",\"description\":\"停止 ZeroTier 服务\"}]"
        }
      }]
    }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    const fullPrompt = buildCommandPrompt("停止运行 zerotier 服务", {
      cwd: "/tmp/demo",
      platform: "darwin",
      shell: "zsh",
      history: ["history-1"],
      project: { types: ["node"], files: ["package.json"] }
    }, 5);
    const retryPrompt = buildCommandPrompt("停止运行 zerotier 服务", {
      cwd: "/tmp/demo",
      platform: "darwin",
      shell: "zsh",
      history: ["history-1"],
      project: { types: ["node"], files: ["package.json"] }
    }, 3, true);
    const content = await chat({
      name: "retry-timeout",
      apiKey: "key",
      baseUrl: "https://example.com/v1",
      model: "demo",
      timeoutMs: 1,
      candidateCount: 5
    }, fullPrompt, {
      responseMode: "candidate",
      retryUserContent: retryPrompt
    });
    assert.equal(callCount, 2);
    assert.equal(content.includes("launchctl bootout"), true);
    const retryRequest = JSON.parse(secondBody) as { messages: Array<{ content: string }> };
    const retryPayload = JSON.parse(retryRequest.messages[1]?.content ?? "{}") as { candidateCount?: number; context?: { history?: string[] } };
    assert.equal(retryPayload.candidateCount, 3);
    assert.equal("history" in (retryPayload.context ?? {}), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
