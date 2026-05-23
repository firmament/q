# trace-output-and-candidate-defaults Specification

## Purpose
TBD - created by archiving change preserve-trace-output-and-default-three-candidates. Update Purpose after archive.
## Requirements
### Requirement: Trace 模式下成功确认后保留输出
系统 SHALL 在用户使用 `--trace` 生成命令候选并成功确认后保留当前终端内容，以便继续查看 trace 报文和候选列表。

#### Scenario: Trace 候选成功确认
- **WHEN** 用户执行 `q --trace "提示词"` 并在候选列表中按 `Enter` 确认
- **THEN** 系统不清空当前终端中的 trace 输出与候选列表
- **THEN** 系统仍将最终命令输出到 stdout

#### Scenario: 非 Trace 候选成功确认
- **WHEN** 用户执行不带 `--trace` 的 `q "提示词"` 并在候选列表中按 `Enter` 确认
- **THEN** 系统保持当前成功确认后的清屏行为不变

### Requirement: 默认候选数量为 3
系统 SHALL 将新建模型配置和未填写候选数时的默认候选数量设置为 `3`。

#### Scenario: 交互式新增模型
- **WHEN** 用户在 `q --model` 中新增模型配置
- **THEN** 默认候选数量字段初始值为 `3`

#### Scenario: Legacy 文本菜单新增模型
- **WHEN** 用户在非 TTY 环境使用文本菜单新增模型且未填写候选数量
- **THEN** 系统使用 `3` 作为默认候选数量
- **THEN** 提示文案显示“默认 3”

#### Scenario: 已有配置不迁移
- **WHEN** 用户本地已有模型配置文件中保存了 `candidateCount`
- **THEN** 系统继续使用该已保存值
- **THEN** 系统不自动把旧值迁移为 `3`

