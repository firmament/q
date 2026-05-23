## Why

当前 `q --trace` 虽然能打印请求和响应报文，但在候选命令成功返回并确认选择后，终端界面会立即清屏，导致用户无法继续查看刚刚的 trace 内容，削弱了调试价值。同时，默认候选数量仍为 `5`，在部分模型链路较慢时会增加响应压力，因此需要将默认值调整为更保守的 `3`。

## What Changes

- 调整命令候选列表的成功确认行为：仅在 `--trace` 模式下，成功确认后不清屏，保留 trace 输出和候选列表。
- 将模型配置中新建/未填写时的默认候选数量从 `5` 调整为 `3`，并同步更新非 TTY 菜单提示。
- 更新 README、PRD 和本次 OpenSpec 工件，说明新的默认候选数与 trace 成功态显示行为。

## Capabilities

### New Capabilities
- `trace-output-and-candidate-defaults`: 定义 trace 成功态输出保留和默认候选数量行为。

### Modified Capabilities

- 无

## Impact

- 受影响代码主要包括 `src/ui.ts`、`src/picker.ts`、`src/cli.ts`、`src/model-menu.ts` 及相关测试。
- 文档会更新 `README.md` 和 `PRD.md` 中关于 trace 使用体验和默认候选数量的描述。
- 不修改已有用户配置文件中的 `candidateCount`，仅影响默认值和新增配置行为。
