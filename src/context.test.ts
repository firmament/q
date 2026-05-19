import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { collectProjectInfo, filterSensitiveHistory } from "./context.js";

test("过滤敏感历史命令", () => {
  const lines = filterSensitiveHistory(["ls", "export TOKEN=abc", "pwd", "echo password=1"]);
  assert.deepEqual(lines, ["ls", "pwd"]);
});

test("识别 Node 项目和 scripts", async () => {
  const dir = await mkdtemp(join(tmpdir(), "q-context-"));
  await writeFile(join(dir, "package.json"), JSON.stringify({ scripts: { test: "node --test" } }));
  const info = await collectProjectInfo(dir);
  assert.ok(info.types.includes("node"));
  assert.deepEqual(info.packageScripts, ["test"]);
});
