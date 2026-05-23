# terminal-ui Specification

## Purpose
TBD - created by archiving change improve-model-config-tui. Update Purpose after archive.
## Requirements
### Requirement: 提供轻量终端列表界面
系统 SHALL 提供可复用的轻量终端列表界面，支持选中态渲染、上下方向键移动、回车确认和 Esc 取消。

#### Scenario: 方向键移动选中项
- **WHEN** 列表界面展示三个选项且用户按下向下方向键
- **THEN** 系统将选中态移动到下一项并重新渲染列表

#### Scenario: 回车确认选中项
- **WHEN** 列表界面有选中项且用户按回车
- **THEN** 系统返回当前选中的选项

#### Scenario: Esc 取消列表
- **WHEN** 列表界面展示中且用户按 Esc
- **THEN** 系统取消当前列表操作并返回上一级流程

### Requirement: 提供快捷键帮助区
系统 SHALL 在交互式终端界面底部展示当前页面可用快捷键和对应动作。

#### Scenario: 展示模型配置快捷键
- **WHEN** 用户进入模型配置首页
- **THEN** 系统展示新增、编辑、删除、设为默认、测试连接、退出等快捷键说明

### Requirement: 提供表单输入界面
系统 SHALL 提供可复用的表单输入能力，支持字段标签、默认值、必填校验、错误反馈和取消操作。

#### Scenario: 必填字段为空
- **WHEN** 用户提交表单且必填字段为空
- **THEN** 系统停留在表单并展示该字段的错误提示

#### Scenario: 用户取消表单
- **WHEN** 用户在表单输入过程中按 Esc 或触发取消
- **THEN** 系统放弃本次表单修改并返回上一级流程

### Requirement: 支持敏感输入遮蔽
系统 MUST 对 API Key 等敏感字段提供遮蔽输入和脱敏展示能力。

#### Scenario: 输入 API Key
- **WHEN** 用户在 API Key 字段输入内容
- **THEN** 系统不会在终端明文回显完整 API Key

#### Scenario: 展示 API Key 状态
- **WHEN** 模型配置列表展示已有配置
- **THEN** 系统只展示 API Key 是否已配置或是否来自环境变量，不展示完整密钥

### Requirement: 支持非 TTY 降级
系统 SHALL 在 stdin 或 stdout 不是 TTY 时使用简单文本问答流程或明确错误，不进入 raw mode 交互界面。

#### Scenario: 非 TTY 环境执行模型配置
- **WHEN** 用户在非 TTY 环境执行 `q --model`
- **THEN** 系统不会进入 raw mode，并使用可读的文本降级流程或提示需要 TTY

