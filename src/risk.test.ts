import test from "node:test";
import assert from "node:assert/strict";
import { reviewCommand } from "./risk.js";

test("识别高风险删除命令", () => {
  const result = reviewCommand("rm -rf /tmp/demo");
  assert.equal(result.riskLevel, "high");
});

test("识别低风险查看命令", () => {
  const result = reviewCommand("ls -la");
  assert.equal(result.riskLevel, "low");
});
