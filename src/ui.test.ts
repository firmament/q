import test from "node:test";
import assert from "node:assert/strict";
import { PassThrough, Writable } from "node:stream";
import { maskSecret, parseKey, renderListScreen, selectList } from "./ui.js";

test("解析基础按键", () => {
  assert.equal(parseKey(Buffer.from("\u001b[A")).name, "up");
  assert.equal(parseKey(Buffer.from("\u001b[B")).name, "down");
  assert.equal(parseKey(Buffer.from("\r")).name, "enter");
  assert.equal(parseKey(Buffer.from("\u001b")).name, "escape");
  assert.deepEqual(parseKey(Buffer.from("a")), { name: "other", value: "a" });
});

test("遮蔽敏感字段", () => {
  assert.equal(maskSecret("sk-1234567890"), "sk-***7890");
  assert.equal(maskSecret("short"), "已配置");
  assert.equal(maskSecret(""), "未配置");
});

test("渲染统一列表界面", () => {
  const output = renderListScreen({
    title: "测试页面",
    subtitle: "副标题",
    statusLines: ["状态：正常"],
    items: [{ label: "选项一", description: "说明", detail: "详情", value: "a" }],
    help: [{ key: "Enter", label: "确认" }]
  }, 0, true);
  assert.match(output, /测试页面/);
  assert.match(output, /› 1\. 选项一/);
  assert.match(output, /详情/);
  assert.match(output, /Enter 确认/);
});

test("详情多行保持相同缩进", () => {
  const output = renderListScreen({
    title: "测试页面",
    items: [{ label: "选项一", detail: "说明：abc\n风险：low", value: "a" }],
    help: []
  }, 0, true);
  assert.match(output, /\n  说明：abc\n  风险：low\n/);
});

test("列表界面按 q 退出并恢复输入", async () => {
  const input = new PassThrough() as PassThrough & {
    isTTY: boolean;
    setRawMode: (mode: boolean) => void;
    pause: () => void;
    resume: () => void;
  };
  let rawMode = false;
  let paused = false;
  input.isTTY = true;
  input.setRawMode = (mode) => {
    rawMode = mode;
  };
  const originalPause = input.pause.bind(input);
  const originalResume = input.resume.bind(input);
  input.pause = () => {
    paused = true;
    return originalPause();
  };
  input.resume = () => originalResume();

  const output = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    }
  }) as Writable & { isTTY: boolean };
  output.isTTY = true;

  const pending = selectList({
    title: "测试",
    items: [{ label: "选项", value: "value" }],
    help: [],
    input,
    output
  });
  input.write("q");
  const result = await pending;

  assert.equal(result.cancelled, true);
  assert.equal(result.shortcut, "q");
  assert.equal(rawMode, false);
  assert.equal(paused, true);
});

test("未配置详情快捷键时 e 作为普通快捷键返回", async () => {
  const input = new PassThrough() as PassThrough & {
    isTTY: boolean;
    setRawMode: (mode: boolean) => void;
    pause: () => PassThrough;
    resume: () => PassThrough;
  };
  input.isTTY = true;
  input.setRawMode = () => {};

  const output = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    }
  }) as Writable & { isTTY: boolean };
  output.isTTY = true;

  const pending = selectList({
    title: "测试",
    items: [{ label: "选项", value: "value" }],
    help: [],
    input,
    output
  });
  input.write("e");
  const result = await pending;

  assert.equal(result.shortcut, "e");
  assert.equal(result.value, "value");
});

test("成功确认时可关闭清屏", async () => {
  const input = new PassThrough() as PassThrough & {
    isTTY: boolean;
    setRawMode: (mode: boolean) => void;
    pause: () => PassThrough;
    resume: () => PassThrough;
  };
  input.isTTY = true;
  input.setRawMode = () => {};

  const chunks: string[] = [];
  const output = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(String(chunk));
      callback();
    }
  }) as Writable & { isTTY: boolean };
  output.isTTY = true;

  const pending = selectList({
    title: "测试",
    items: [{ label: "选项", value: "value" }],
    help: [],
    input,
    output,
    clearOnSuccess: false
  });
  input.write("\r");
  const result = await pending;

  assert.equal(result.value, "value");
  const clearOps = chunks.filter((chunk) => chunk.includes("\x1b[2J\x1b[H"));
  assert.equal(clearOps.length, 1);
});

test("选中长候选时不会让下一行串色", () => {
  const output = renderListScreen({
    title: "测试页面",
    items: [
      { label: "sudo zerotier-cli stop", badge: "●", badgeTone: "medium", value: "a" },
      { label: "sudo launchctl unload /Library/LaunchDaemons/com.zerotier.one.plist", badge: "●", badgeTone: "medium", value: "b" },
      { label: "sudo killall zerotier-one", badge: "●", badgeTone: "medium", value: "c" }
    ],
    help: [],
    color: true
  }, 1, false);

  const lines = output.split("\n");
  const thirdRow = lines.find((line) => line.includes("3. sudo killall zerotier-one"));
  assert.ok(thirdRow);
  assert.doesNotMatch(thirdRow ?? "", /^\x1b\[33m/);
  assert.doesNotMatch(thirdRow ?? "", /^\x1b\[94m/);
});
