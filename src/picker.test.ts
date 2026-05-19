import test from "node:test";
import assert from "node:assert/strict";
import { renderCandidateScreen } from "./picker.js";
import type { ReviewedCandidate } from "./types.js";

const candidates: ReviewedCandidate[] = [{
  command: "ls -la",
  description: "列出当前目录文件",
  riskLevel: "low",
  riskReason: "未发现明显破坏性操作。"
}];

test("渲染命令候选统一界面", () => {
  const output = renderCandidateScreen(candidates, { prompt: "列出文件", cwd: "/tmp/demo" });
  assert.match(output, /Command suggestions/);
  assert.match(output, /提示词：列出文件/);
  assert.match(output, /当前目录：\/tmp\/demo/);
  assert.match(output, /ls -la/);
  assert.match(output, /●/);
  assert.doesNotMatch(output, /列出当前目录文件 \[低风险\]/);
  assert.match(output, /e 详情/);
});
