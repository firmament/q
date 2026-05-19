import test from "node:test";
import assert from "node:assert/strict";
import { endpoint } from "./ai.js";

test("OpenAI v1 base url 拼接 chat completions", () => {
  assert.equal(endpoint("https://api.openai.com/v1"), "https://api.openai.com/v1/chat/completions");
});

test("Ark v3 base url 拼接 chat completions", () => {
  assert.equal(
    endpoint("https://ark.cn-beijing.volces.com/api/coding/v3"),
    "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions"
  );
});

test("完整 chat completions endpoint 不重复拼接", () => {
  assert.equal(
    endpoint("https://example.com/custom/chat/completions"),
    "https://example.com/custom/chat/completions"
  );
});
