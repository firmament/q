import test from "node:test";
import assert from "node:assert/strict";
import { chmod, mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

async function writeConfig(mockResponse: string): Promise<NodeJS.ProcessEnv> {
  const xdg = await mkdtemp(join(tmpdir(), "q-cli-"));
  const configDir = join(xdg, "q");
  await mkdir(configDir, { recursive: true });
  await writeFile(join(configDir, "config.json"), JSON.stringify({
    defaultModel: "mock",
    models: [{ name: "mock", provider: "openai-http", apiKey: "test", baseUrl: "http://example.test/v1", model: "mock-model", timeoutMs: 2000, candidateCount: 2 }]
  }));
  return { ...process.env, XDG_CONFIG_HOME: xdg, Q_API_KEY: "test", Q_MOCK_RESPONSE: mockResponse };
}

async function writeCliConfig(provider: "claude-cli" | "codex-cli" | "gemini-cli", scriptName: "claude" | "codex" | "gemini", scriptContent: string): Promise<NodeJS.ProcessEnv> {
  const root = await mkdtemp(join(tmpdir(), "q-cli-provider-"));
  const xdg = join(root, "xdg");
  const configDir = join(xdg, "q");
  const binDir = join(root, "bin");
  await mkdir(configDir, { recursive: true });
  await mkdir(binDir, { recursive: true });
  await writeFile(join(configDir, "config.json"), JSON.stringify({
    defaultModel: provider,
    models: [{ name: provider, provider, timeoutMs: 2000, candidateCount: 2 }]
  }));
  const scriptPath = join(binDir, scriptName);
  await writeFile(scriptPath, scriptContent, "utf8");
  await chmod(scriptPath, 0o755);
  return { ...process.env, XDG_CONFIG_HOME: xdg, PATH: `${binDir}:${process.env.PATH ?? ""}` };
}

test("CLI 生成候选命令并输出首条结果", async () => {
  const env = await writeConfig('[{"command":"pwd","description":"显示当前目录"}]');
  const result = spawnSync(process.execPath, ["dist/cli.js", "--print-command", "显示当前目录"], { env, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "pwd");
});

test("CLI 无参数时输出帮助并成功退出", () => {
  const result = spawnSync(process.execPath, ["dist/cli.js"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /q AI Shell 命令助手/);
  assert.match(result.stdout, /q --trace "提示词"/);
});

test("CLI --trace 会打印请求追踪", async () => {
  const env = await writeConfig('[{"command":"pwd","description":"显示当前目录"}]');
  const result = spawnSync(process.execPath, ["dist/cli.js", "--trace", "--print-command", "显示当前目录"], { env, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "pwd");
  assert.match(result.stderr, /\[trace\] request/);
  assert.match(result.stderr, /\[trace\] response/);
});

test("CLI explain 输出模型解释", async () => {
  const env = await writeConfig("这是一个查看目录的命令。");
  const result = spawnSync(process.execPath, ["dist/cli.js", "explain", "ls"], { env, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /查看目录/);
});

test("CLI history 输出历史命令", async () => {
  const env = await writeConfig('[{"command":"ls","description":"列出文件"}]');
  const first = spawnSync(process.execPath, ["dist/cli.js", "--print-command", "列出文件"], { env, encoding: "utf8" });
  assert.equal(first.status, 0, first.stderr);
  const second = spawnSync(process.execPath, ["dist/cli.js", "history"], { env, encoding: "utf8" });
  assert.equal(second.status, 0, second.stderr);
  assert.equal(second.stdout.trim(), "ls");
});

test("CLI provider 可以通过 claude 子进程生成候选命令", async () => {
  const env = await writeCliConfig("claude-cli", "claude", "#!/bin/sh\nprintf '%s\n' '{\"type\":\"result\",\"text\":\"[{\\\"command\\\":\\\"pwd\\\",\\\"description\\\":\\\"显示当前目录\\\"}]\"}'\n");
  const result = spawnSync(process.execPath, ["dist/cli.js", "--print-command", "显示当前目录"], { env, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "pwd");
});

test("CLI provider 可以通过 codex 子进程解释命令", async () => {
  const env = await writeCliConfig("codex-cli", "codex", "#!/bin/sh\nout=''\nwhile [ $# -gt 0 ]; do\n  if [ \"$1\" = '-o' ]; then\n    shift\n    out=\"$1\"\n  fi\n  shift\ndone\nprintf '%s' '这是查看目录的命令。' > \"$out\"\nprintf '%s\n' '{\"event\":\"completed\"}'\n");
  const result = spawnSync(process.execPath, ["dist/cli.js", "explain", "ls"], { env, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /查看目录/);
});
