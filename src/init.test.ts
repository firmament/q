import test from "node:test";
import assert from "node:assert/strict";
import { initScript } from "./init.js";

test("生成 zsh init 脚本", () => {
  const script = initScript("zsh");
  assert.match(script, /print -z/);
  assert.match(script, /--print-command/);
  assert.match(script, /--model/);
  assert.match(script, /command q "\$@"/);
});

test("生成 bash init 脚本", () => {
  const script = initScript("bash");
  assert.match(script, /bind -x/);
  assert.match(script, /READLINE_LINE/);
});

test("生成 fish init 脚本会放行管理命令", () => {
  const script = initScript("fish");
  assert.match(script, /case --model --help -h init explain history/);
});

test("生成 powershell init 脚本会放行管理命令", () => {
  const script = initScript("powershell");
  assert.match(script, /"--model"/);
  assert.match(script, /command q @args/);
});

test("拒绝不支持的 shell", () => {
  assert.throws(() => initScript("cmd"), /不支持/);
});
