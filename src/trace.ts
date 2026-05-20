import { stderr } from "node:process";
import type { Writable } from "node:stream";

export interface TraceOptions {
  enabled?: boolean;
  output?: Writable;
}

function isSensitiveKey(key: string): boolean {
  return /^(authorization|api[_-]?key|secret)$/i.test(key)
    || /(?:^|[_-])(token|secret|api[_-]?key)$/i.test(key);
}

function maskString(value: string): string {
  if (value.length <= 8) return "***";
  return `${value.slice(0, 3)}***${value.slice(-4)}`;
}

function redactSensitive(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redactSensitive);
  }
  if (!value || typeof value !== "object") {
    return typeof value === "string" ? value.replace(/Bearer\s+[A-Za-z0-9._-]+/g, (token) => {
      const raw = token.replace(/^Bearer\s+/i, "");
      return `Bearer ${maskString(raw)}`;
    }) : value;
  }
  const entries = Object.entries(value as Record<string, unknown>).map(([key, item]) => {
    if (isSensitiveKey(key)) {
      if (typeof item === "string") return [key, maskString(item)];
      return [key, "***"];
    }
    return [key, redactSensitive(item)];
  });
  return Object.fromEntries(entries);
}

function stringifyPayload(payload: unknown): string {
  if (typeof payload === "string") return payload;
  return JSON.stringify(redactSensitive(payload), null, 2);
}

export function traceLog(trace: TraceOptions | undefined, label: string, payload?: unknown): void {
  if (!trace?.enabled) return;
  const output = trace.output ?? stderr;
  output.write(`[trace] ${label}\n`);
  if (payload !== undefined) {
    output.write(`${stringifyPayload(payload)}\n`);
  }
}
