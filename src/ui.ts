import { createInterface } from "node:readline/promises";
import { stdin, stdout, stderr } from "node:process";
import type { Readable, Writable } from "node:stream";

export interface KeyPress {
  name: "up" | "down" | "enter" | "escape" | "ctrl-c" | "backspace" | "other";
  value?: string;
}

export interface HelpItem {
  key: string;
  label: string;
}

export interface ListItem<T> {
  label: string;
  prefix?: string;
  description?: string;
  detail?: string;
  badge?: string;
  badgeTone?: "low" | "medium" | "high";
  value: T;
}

export interface ListScreen<T> {
  title: string;
  subtitle?: string;
  bodyLines?: string[];
  sectionTitle?: string;
  statusLines?: string[];
  items: ListItem<T>[];
  help: HelpItem[];
  output?: Writable;
  input?: Readable & { isTTY?: boolean; setRawMode?: (mode: boolean) => void; pause?: () => void };
  width?: number;
  color?: boolean;
  detailShortcut?: string;
  clearOnSuccess?: boolean;
}

export interface SelectResult<T> {
  value?: T;
  shortcut?: string;
  cancelled?: boolean;
}

export interface FormField {
  name: string;
  label: string;
  required?: boolean;
  defaultValue?: string;
  secret?: boolean;
  validate?: (value: string) => string | undefined;
}

export type FormResult = Record<string, string> | undefined;

export function isInteractiveTerminal(
  input = stdin as Readable & { isTTY?: boolean },
  output = stdout as Writable & { isTTY?: boolean }
): boolean {
  return Boolean(input.isTTY && output.isTTY);
}

export function parseKey(buffer: Buffer): KeyPress {
  const key = buffer.toString("utf8");
  if (key === "\u001b[A") return { name: "up" };
  if (key === "\u001b[B") return { name: "down" };
  if (key === "\r" || key === "\n") return { name: "enter" };
  if (key === "\u001b") return { name: "escape" };
  if (key === "\u0003") return { name: "ctrl-c" };
  if (key === "\u007f") return { name: "backspace" };
  return { name: "other", value: key };
}

export function clearScreen(output: Writable = stdout): void {
  output.write("\x1b[2J\x1b[H");
}

export function maskSecret(value?: string): string {
  if (!value) return "未配置";
  if (value.length <= 8) return "已配置";
  return `${value.slice(0, 3)}***${value.slice(-4)}`;
}

export function renderHelp(items: HelpItem[]): string {
  return items.map((item) => `${item.key} ${item.label}`).join("  ");
}

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  amber: "\x1b[33m",
  blue: "\x1b[94m",
  green: "\x1b[32m",
  gray: "\x1b[90m"
};

function paint(value: string, color: string, enabled: boolean): string {
  return enabled ? `${color}${value}${ANSI.reset}` : value;
}

function toneColor(tone?: "low" | "medium" | "high"): string {
  if (tone === "high") return "\x1b[31m";
  if (tone === "medium") return "\x1b[33m";
  if (tone === "low") return ANSI.green;
  return "";
}

export function displayWidth(value: string): number {
  let width = 0;
  for (const char of value) {
    width += /[\u1100-\u115f\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(char) ? 2 : 1;
  }
  return width;
}

export function truncateText(value: string, maxWidth: number): string {
  if (maxWidth <= 1 || displayWidth(value) <= maxWidth) return value;
  let output = "";
  let width = 0;
  for (const char of value) {
    const charWidth = /[\u1100-\u115f\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(char) ? 2 : 1;
    if (width + charWidth > maxWidth - 1) break;
    output += char;
    width += charWidth;
  }
  return `${output}…`;
}

function terminalWidth(screenWidth?: number): number {
  const columns = screenWidth ?? (stdout as Writable & { columns?: number }).columns;
  return Math.max(48, Math.min(columns ?? 88, 100));
}

function pushWrapped(lines: string[], value: string, width: number): void {
  for (const rawLine of value.split("\n")) {
    lines.push(truncateText(rawLine, width));
  }
}

export function renderListScreen<T>(screen: ListScreen<T>, selectedIndex = 0, expanded = false): string {
  const width = terminalWidth(screen.width);
  const color = Boolean(screen.color);
  const rule = "─".repeat(Math.min(width, 72));
  const lines: string[] = [];
  lines.push(paint(rule, ANSI.amber, color));
  lines.push("");
  lines.push(paint(screen.title, `${ANSI.bold}${ANSI.amber}`, color));
  lines.push("");
  if (screen.subtitle) {
    pushWrapped(lines, paint(screen.subtitle, ANSI.bold, color), width);
    lines.push("");
  }
  if (screen.bodyLines?.length) {
    for (const bodyLine of screen.bodyLines) pushWrapped(lines, bodyLine, width);
    lines.push("");
  }
  if (screen.statusLines?.length) {
    for (const statusLine of screen.statusLines) pushWrapped(lines, statusLine, width);
    lines.push("");
  }
  const sectionTitle = screen.sectionTitle === undefined ? "选项" : screen.sectionTitle;
  if (sectionTitle) {
    lines.push(paint(sectionTitle, ANSI.gray, color));
    lines.push("");
  }
  if (!screen.items.length) {
    lines.push(paint("  暂无内容", ANSI.gray, color));
  }
  screen.items.forEach((item, index) => {
    const selected = index === selectedIndex;
    const pointer = selected ? "›" : " ";
    const leftPrefix = item.prefix ? `${item.prefix} ` : "";
    const prefix = `${pointer} ${leftPrefix}${index + 1}. `;
    const badge = item.badge ? ` ${item.badge}` : "";
    const labelWidth = Math.max(10, width - displayWidth(prefix) - displayWidth(badge) - 1);
    const row = `${prefix}${truncateText(item.label, labelWidth)}${badge}`;
    const coloredRow = item.badge && color
      ? `${paint(`${prefix}${truncateText(item.label, labelWidth)}`, selected ? ANSI.blue : "", selected)}${paint(badge, toneColor(item.badgeTone), true)}`
      : paint(row, selected ? ANSI.blue : "", color && selected);
    pushWrapped(lines, coloredRow, width);
    if (item.description) pushWrapped(lines, `  ${item.description}`, width);
    if (expanded && index === selectedIndex && item.detail) {
      for (const detailLine of item.detail.split("\n")) {
        pushWrapped(lines, `  ${detailLine}`, width);
      }
    }
  });
  lines.push("");
  pushWrapped(lines, paint(renderHelp(screen.help), ANSI.gray, color), width);
  return `${lines.join("\n")}\n`;
}

export async function selectList<T>(screen: ListScreen<T>): Promise<SelectResult<T>> {
  const input = screen.input ?? (stdin as Readable & { isTTY?: boolean; setRawMode?: (mode: boolean) => void; pause?: () => void });
  const output = screen.output ?? stderr;
  if (!isInteractiveTerminal(input, output as Writable & { isTTY?: boolean })) {
    return { value: screen.items[0]?.value };
  }

  let selectedIndex = 0;
  let expanded = false;
  const detailShortcut = screen.detailShortcut;
  const clearOnSuccess = screen.clearOnSuccess ?? true;
  const render = () => {
    clearScreen(output);
    output.write(renderListScreen({ ...screen, color: true }, selectedIndex, expanded));
  };
  render();
  input.setRawMode?.(true);
  input.resume();

  return new Promise((resolve) => {
    const cleanup = (clear = true) => {
      input.setRawMode?.(false);
      input.off("data", onData);
      input.pause?.();
      if (clear) clearScreen(output);
    };
    const onData = (buffer: Buffer) => {
      const key = parseKey(buffer);
      if (key.name === "up") {
        selectedIndex = (selectedIndex - 1 + screen.items.length) % screen.items.length;
        render();
      } else if (key.name === "down") {
        selectedIndex = (selectedIndex + 1) % screen.items.length;
        render();
      } else if (key.name === "enter") {
        cleanup(clearOnSuccess);
        resolve({ value: screen.items[selectedIndex]?.value });
      } else if (key.name === "escape" || key.name === "ctrl-c") {
        cleanup(false);
        resolve({ cancelled: true });
      } else if (key.name === "other" && detailShortcut && key.value?.toLowerCase() === detailShortcut) {
        expanded = !expanded;
        render();
      } else if (key.name === "other" && key.value?.toLowerCase() === "q") {
        cleanup(false);
        resolve({ cancelled: true, shortcut: "q" });
      } else if (key.name === "other" && key.value) {
        cleanup(false);
        resolve({ shortcut: key.value.toLowerCase(), value: screen.items[selectedIndex]?.value });
      }
    };
    input.on("data", onData);
  });
}

export async function confirmPrompt(message: string, defaultValue = false): Promise<boolean> {
  if (!isInteractiveTerminal(stdin, stdout)) {
    return defaultValue;
  }
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const suffix = defaultValue ? "Y/n" : "y/N";
    const answer = (await rl.question(`${message} (${suffix}) `)).trim().toLowerCase();
    if (!answer) return defaultValue;
    return answer === "y" || answer === "yes";
  } finally {
    rl.close();
  }
}

export async function readForm(fields: FormField[]): Promise<FormResult> {
  const rl = createInterface({ input: stdin, output: stdout });
  const result: Record<string, string> = {};
  try {
    for (const field of fields) {
      while (true) {
        const suffix = field.defaultValue ? ` [${field.secret ? maskSecret(field.defaultValue) : field.defaultValue}]` : "";
        const value = field.secret
          ? await readSecret(`${field.label}${suffix}：`)
          : await rl.question(`${field.label}${suffix}：`);
        const finalValue = value.trim() || field.defaultValue || "";
        if (field.required && !finalValue) {
          stdout.write(`${field.label}不能为空。\n`);
          continue;
        }
        const error = field.validate?.(finalValue);
        if (error) {
          stdout.write(`${error}\n`);
          continue;
        }
        result[field.name] = finalValue;
        break;
      }
    }
    return result;
  } finally {
    rl.close();
  }
}

async function readSecret(prompt: string): Promise<string> {
  if (!isInteractiveTerminal(stdin, stdout)) {
    const rl = createInterface({ input: stdin, output: stdout });
    try {
      return await rl.question(prompt);
    } finally {
      rl.close();
    }
  }

  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  let value = "";
  return new Promise((resolve) => {
    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.off("data", onData);
      stdout.write("\n");
    };
    const onData = (buffer: Buffer) => {
      const key = parseKey(buffer);
      if (key.name === "enter") {
        cleanup();
        resolve(value);
      } else if (key.name === "ctrl-c" || key.name === "escape") {
        cleanup();
        resolve("");
      } else if (key.name === "backspace") {
        value = value.slice(0, -1);
      } else if (key.name === "other" && key.value) {
        value += key.value;
      }
    };
    stdin.on("data", onData);
  });
}
