## ADDED Requirements

### Requirement: 交互式配置模型
系统 SHALL 提供 `q --model` 进入交互式模型配置界面，支持新增、查看、切换和删除模型配置。

#### Scenario: 新增模型配置
- **WHEN** 用户执行 `q --model` 并选择新增配置
- **THEN** 系统先要求选择 provider 类型，再根据 provider 类型要求输入对应字段

#### Scenario: 新增 HTTP provider 配置
- **WHEN** 用户在 `q --model` 中选择 `OpenAI-compatible API`
- **THEN** 系统要求输入配置名称、API Key、Base URL、模型名、超时时间和默认候选数量

#### Scenario: 新增 CLI provider 配置
- **WHEN** 用户在 `q --model` 中选择 `Claude Code CLI`、`Codex CLI` 或 `Gemini CLI`
- **THEN** 系统要求输入配置名称、可选子模型名、超时时间和默认候选数量

#### Scenario: 切换默认模型
- **WHEN** 用户在 `q --model` 中选择某个已有模型作为默认模型
- **THEN** 系统保存该模型为后续 AI 请求的默认模型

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
系统 MUST 在发起 AI 请求前按 provider 类型校验默认模型配置。

#### Scenario: HTTP provider 配置不完整
- **WHEN** 默认 HTTP provider 缺少 Base URL 或模型名
- **THEN** 系统拒绝发起请求并提示用户补全模型配置

#### Scenario: CLI provider 缺少本机命令
- **WHEN** 默认 CLI provider 对应的本机命令不可执行
- **THEN** 系统拒绝发起请求并提示用户先安装或配置对应 CLI
