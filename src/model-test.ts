import { endpoint } from "./ai.js";
import { runCliProvider } from "./cli-provider.js";
import { resolveApiKey, validateModel } from "./config.js";
import { isCliProvider } from "./model-provider.js";
import type { ModelConfig } from "./types.js";
import type { TraceOptions } from "./trace.js";
import { traceLog } from "./trace.js";

export interface ModelTestResult {
  ok: boolean;
  message: string;
}

export async function testModelConnection(model: ModelConfig, trace?: TraceOptions): Promise<ModelTestResult> {
  if (process.env.Q_MOCK_RESPONSE) {
    traceLog(trace, "request", {
      url: isCliProvider(model.provider) ? model.provider : endpoint(model.baseUrl!),
      timeoutMs: model.timeoutMs || 30000,
      model: model.model,
      mocked: true,
      body: {
        messages: [{ role: "user", content: "ping" }]
      }
    });
    traceLog(trace, "response", {
      status: 200,
      ok: true,
      mocked: true,
      body: process.env.Q_MOCK_RESPONSE
    });
    return { ok: true, message: "连接测试成功。" };
  }

  const errors = validateModel(model);
  if (errors.length) {
    return { ok: false, message: errors.join(" ") };
  }

  if (isCliProvider(model.provider)) {
    try {
      const content = await runCliProvider(model, "请只返回 pong。", "test", trace);
      return { ok: true, message: content.trim() ? "连接测试成功。" : "连接成功，但输出为空。" };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, message };
    }
  }

  const requestUrl = endpoint(model.baseUrl!);
  const apiKey = resolveApiKey(model);
  const headers: Record<string, string> = {
    "content-type": "application/json"
  };
  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }

  try {
    const requestBody = {
      model: model.model,
      messages: [{ role: "user", content: "ping" }],
      temperature: 0,
      max_tokens: 1
    };
    traceLog(trace, "request", {
      url: requestUrl,
      timeoutMs: model.timeoutMs || 30000,
      model: model.model,
      headers,
      body: requestBody
    });
    const res = await fetch(requestUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(model.timeoutMs || 30000)
    });
    const text = await res.text();
    traceLog(trace, "response", {
      status: res.status,
      ok: res.ok,
      body: text
    });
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
