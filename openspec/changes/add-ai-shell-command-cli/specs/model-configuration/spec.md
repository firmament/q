## ADDED Requirements

### Requirement: 交互式配置模型
系统 SHALL 提供 `q --model` 进入交互式模型配置界面，支持新增、查看、切换和删除模型配置。

#### Scenario: 新增模型配置
- **WHEN** 用户执行 `q --model` 并选择新增配置
- **THEN** 系统依次要求输入配置名称、API Key、Base URL、模型名、超时时间和默认候选数量

#### Scenario: 切换默认模型
- **WHEN** 用户在 `q --model` 中选择某个已有模型作为默认模型
- **THEN** 系统保存该模型为后续 AI 请求的默认模型

### Requirement: 使用 OpenAI-compatible API
系统 MUST 使用 OpenAI-compatible Chat Completions API 调用模型，并根据配置中的 Base URL、API Key 和模型名构造请求。

#### Scenario: 调用默认模型
- **WHEN** 用户执行 `q "列出当前目录文件"` 且默认模型配置完整
- **THEN** 系统向默认模型的 Chat Completions 接口发送请求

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
系统 MUST 在发起 AI 请求前校验默认模型配置是否包含 Base URL、模型名和可用 API Key。

#### Scenario: 配置不完整
- **WHEN** 默认模型缺少 API Key 且环境变量也未提供 API Key
- **THEN** 系统拒绝发起请求并提示用户补全模型配置
