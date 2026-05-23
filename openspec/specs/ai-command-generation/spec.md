# ai-command-generation Specification

## Purpose
TBD - created by archiving change add-ai-shell-command-cli. Update Purpose after archive.
## Requirements
### Requirement: 根据自然语言生成候选命令
系统 SHALL 提供 `q "提示词"` 命令，根据用户提示词和可用上下文生成 3 到 5 条 Shell 命令候选。

#### Scenario: 成功生成候选命令
- **WHEN** 用户执行 `q "查找当前目录下最大的 10 个文件"` 且默认模型已配置
- **THEN** 系统展示包含命令、中文说明和风险等级的候选列表

#### Scenario: 模型未配置
- **WHEN** 用户执行 `q "查看当前目录"` 且不存在默认模型配置
- **THEN** 系统提示用户先执行 `q --model` 配置模型

### Requirement: 支持键盘选择候选命令
系统 SHALL 使用与模型配置界面一致的终端 UI 格式展示候选命令，并支持用户使用上下方向键在候选命令之间移动，使用回车确认选择，使用 Esc 取消选择。

#### Scenario: 展示统一格式候选页
- **WHEN** 用户执行 `q "查找当前目录下最大的 10 个文件"` 且模型返回多个候选命令
- **THEN** 系统展示包含标题区、上下文摘要、候选列表、风险标记和快捷键帮助区的统一终端界面

#### Scenario: 用户选择候选命令
- **WHEN** 候选列表已展示且用户移动到第二条候选后按回车
- **THEN** 系统返回第二条候选命令作为选择结果

#### Scenario: 用户取消选择
- **WHEN** 候选列表已展示且用户按 Esc
- **THEN** 系统取消本次选择且不返回命令

#### Scenario: 展开候选详情
- **WHEN** 候选列表已展示且用户按详情快捷键
- **THEN** 系统展示或收起当前候选的完整中文说明和风险原因

### Requirement: 默认不执行生成命令
系统 MUST NOT 自动执行 AI 生成的任何 Shell 命令，只能输出或回填用户确认选择的命令文本。

#### Scenario: 用户确认候选命令
- **WHEN** 用户在候选列表中按回车确认某条命令
- **THEN** 系统只输出或回填该命令文本

### Requirement: 本地审查命令风险
系统 MUST 在展示和回填候选命令前基于命令文本执行本地风险审查，并标记低风险、中风险或高风险。

#### Scenario: 高风险命令被标记
- **WHEN** 候选命令包含 `rm -rf /`
- **THEN** 系统将该候选标记为高风险并展示风险原因

#### Scenario: 高风险命令需要二次确认
- **WHEN** 用户选择高风险候选命令
- **THEN** 系统要求用户二次确认后才返回该命令

### Requirement: 解释 Shell 命令
系统 SHALL 提供 `q explain "命令"`，解释命令作用、关键参数和潜在风险。

#### Scenario: 解释命令
- **WHEN** 用户执行 `q explain "find . -type f -size +100M"`
- **THEN** 系统输出该命令的中文解释、参数含义和风险提示

### Requirement: 记录和复用历史候选
系统 SHALL 记录最近用户确认选择过的 AI 候选命令，并提供 `q history` 使用与命令候选页一致的终端 UI 格式查看和再次选择。

#### Scenario: 查看历史候选
- **WHEN** 用户执行 `q history`
- **THEN** 系统展示包含标题区、历史命令列表、风险标记和快捷键帮助区的统一终端界面

#### Scenario: 复用历史候选
- **WHEN** 用户在 `q history` 列表中选择一条历史命令
- **THEN** 系统返回该历史命令作为选择结果

