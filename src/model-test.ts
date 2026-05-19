import { endpoint } from "./ai.js";
import { resolveApiKey, validateModel } from "./config.js";
import type { ModelConfig } from "./types.js";

export interface ModelTestResult {
  ok: boolean;
  message: string;
}

export async function testModelConnection(model: ModelConfig): Promise<ModelTestResult> {
  if (process.env.Q_MOCK_RESPONSE) {
    return { ok: true, message: "连接测试成功。" };
  }

  const errors = validateModel(model);
  if (errors.length) {
    return { ok: false, message: errors.join(" ") };
  }

  const requestUrl = endpoint(model.baseUrl);
  const apiKey = resolveApiKey(model);
  const headers: Record<string, string> = {
    "content-type": "application/json"
  };
  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }

  try {
    const res = await fetch(requestUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: model.model,
        messages: [{ role: "user", content: "ping" }],
        temperature: 0,
        max_tokens: 1
      }),
      signal: AbortSignal.timeout(model.timeoutMs || 30000)
    });
    const text = await res.text();
    if (!res.ok) {
      return { ok: false, message: `HTTP ${res.status} ${text.slice(0, 160)}` };
    }
    if (!text.trim()) {
      return { ok: true, message: "连接测试成功。" };
    }
    try {
      const data = JSON.parse(text) as { choices?: unknown };
      if (Array.isArray(data.choices)) {
        return { ok: true, message: "连接测试成功。" };
      }
      return { ok: true, message: "连接成功，但响应不是标准 choices 格式。" };
    } catch {
      return { ok: true, message: "连接成功，但响应不是 JSON。" };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, message };
  }
}
