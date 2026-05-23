# model-configuration Specification

## Purpose
TBD - created by archiving change add-ai-shell-command-cli. Update Purpose after archive.
## Requirements
### Requirement: 交互式配置模型
系统 SHALL 提供 `q --model` 进入类似 Codex / Claude Code 风格的终端模型配置界面，支持新增、查看、编辑、切换默认、删除和测试模型配置。

#### Scenario: 进入配置首页
- **WHEN** 用户执行 `q --model`
- **THEN** 系统展示配置首页，包含当前默认模型、已有模型列表、每个模型的完整性状态和快捷键帮助

#### Scenario: 新增模型配置
- **WHEN** 用户在配置首页按新增快捷键
- **THEN** 系统先要求选择 provider 类型，再进入该 provider 对应的模型配置表单

#### Scenario: 编辑模型配置
- **WHEN** 用户选中已有模型并按编辑快捷键
- **THEN** 系统进入带有当前值的模型配置表单，并允许修改后保存；CLI provider 与 HTTP provider 展示不同字段

#### Scenario: 切换默认模型
- **WHEN** 用户选中某个已有模型并按设为默认快捷键
- **THEN** 系统保存该模型为后续 AI 请求的默认模型，并在首页更新默认标记

#### Scenario: 删除模型配置
- **WHEN** 用户选中已有模型并按删除快捷键
- **THEN** 系统展示确认提示，用户确认后删除该模型配置

### Requirement: 支持 HTTP 与本机 CLI 两类 provider
系统 MUST 同时支持 OpenAI-compatible HTTP provider 和本机 CLI provider，并根据配置选择对应调用方式。

#### Scenario: 调用默认 HTTP 模型
- **WHEN** 用户执行 `q "列出当前目录文件"` 且默认模型 provider 为 HTTP 配置
- **THEN** 系统向默认模型的 Chat Completions 接口发送请求

#### Scenario: 调用默认 CLI 模型
- **WHEN** 用户执行 `q "列出当前目录文件"` 且默认模型 provider 为 `Claude Code CLI`、`Codex CLI` 或 `Gemini CLI`
- **THEN** 系统通过本机对应 CLI 的非交互子进程获取模型输出

### Requirement: 安全存储模型配置
系统 SHALL 将模型配置保存到用户级配置文件，并在 macOS/Linux 上将配置文件权限设置为 `0600`。

#### Scenario: 保存配置文件
- **WHEN** 用户新增或更新模型配置
- **THEN** 系统将配置写入 macOS/Linux 的 `~/.config/q/config.json` 或 Windows 的 `%APPDATA%/q/config.json`

### Requirement: 支持环境变量覆盖 API Key
系统 SHALL 支持通过环境变量覆盖配置文件中的 API Key，以便用户避免将密钥写入配置文件。

#### Scenario: 环境变量覆盖
- **WHEN** 默认模型配置存在且环境变量 `Q_API_KEY` 已设置
- **THEN** 系统使用 `Q_API_KEY` 作为本次请求的 API Key

### Requirement: 校验模型配置完整性
系统 MUST 在模型配置界面中实时或提交时按 provider 类型校验配置完整性，并以页面状态或错误提示反馈给用户。

#### Scenario: HTTP provider 配置不完整
- **WHEN** HTTP provider 配置缺少 Base URL 或模型名
- **THEN** 系统在配置首页将该模型标记为不完整，并在保存或测试时提示缺失字段

#### Scenario: CLI provider 配置完整
- **WHEN** CLI provider 配置包含配置名称、超时时间和默认候选数量
- **THEN** 系统在配置首页将该模型标记为可用或待测试状态

### Requirement: 测试模型连接
系统 SHALL 在模型配置界面提供连接测试能力，并根据 provider 类型执行对应的最小请求。

#### Scenario: HTTP 连接测试成功
- **WHEN** 用户选中完整 HTTP provider 配置并触发测试连接且模型服务返回有效响应
- **THEN** 系统展示测试成功状态

#### Scenario: CLI 连接测试成功
- **WHEN** 用户选中 CLI provider 并触发测试连接且本机 CLI 返回有效非交互结果
- **THEN** 系统展示测试成功状态

#### Scenario: 连接测试失败
- **WHEN** 用户触发测试连接且服务返回错误、CLI 返回错误、请求超时或本机命令不存在
- **THEN** 系统展示失败原因，并保持原配置不丢失

### Requirement: 保持配置文件兼容
系统 MUST 保持现有 `config.json` 字段结构兼容，不要求用户迁移已有模型配置。

#### Scenario: 读取旧配置
- **WHEN** 用户已有第一期生成的模型配置文件
- **THEN** 新模型配置界面可以正常读取、展示、编辑和保存该配置

